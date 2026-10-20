import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { serializeSessionCsv } from '../domain/csv';
import type { LocationSample, Session } from '../domain/types';
import { getSession, listSamples } from '../storage/sessionRepository';

type ExportDependencies = {
  getSession(sessionId: string): Promise<Session | null>;
  listSamples(sessionId: string): Promise<LocationSample[]>;
  writeCacheFile(filename: string, content: string): Promise<string>;
  isSharingAvailable(): Promise<boolean>;
  shareFile(uri: string): Promise<void>;
};

const nativeDependencies: ExportDependencies = {
  getSession,
  listSamples,
  writeCacheFile: async (filename, content) => {
    const file = new File(Paths.cache, filename);
    file.create({ overwrite: true });
    await file.write(content);
    return file.uri;
  },
  isSharingAvailable: Sharing.isAvailableAsync,
  shareFile: async (uri) => {
    await Sharing.shareAsync(uri, {
      dialogTitle: 'Exportar dados da sessão',
      mimeType: 'text/csv',
      UTI: 'public.comma-separated-values-text',
    });
  },
};

const safeFilenamePart = (value: string) =>
  value.replace(/[^a-zA-Z0-9_-]/g, '_');

export function createExportSessionService(dependencies: ExportDependencies) {
  const exportSession = async (sessionId: string): Promise<string> => {
    const session = await dependencies.getSession(sessionId);
    if (!session) throw new Error(`Sessão não encontrada: ${sessionId}`);

    const samples = await dependencies.listSamples(sessionId);
    const filename = `location-session-${safeFilenamePart(session.id)}.csv`;
    const content = `\uFEFF${serializeSessionCsv(session, samples)}`;
    const uri = await dependencies.writeCacheFile(filename, content);

    if (await dependencies.isSharingAvailable()) {
      await dependencies.shareFile(uri);
    }
    return uri;
  };

  return { exportSession };
}

export const { exportSession } = createExportSessionService(nativeDependencies);

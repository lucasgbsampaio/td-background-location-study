import type { LocationSample, Session } from '../domain/types';
import { createExportSessionService } from './exportSession';

const session: Session = {
  id: 'session-1',
  profileId: 'frequent',
  startedAtMs: Date.UTC(2026, 9, 20, 18, 0, 0),
  endedAtMs: null,
};

describe('exportSession', () => {
  it('writes UTF-8 CSV with BOM and opens sharing on explicit export', async () => {
    const writes: { name: string; content: string }[] = [];
    const shares: string[] = [];
    const service = createExportSessionService({
      getSession: async () => session,
      listSamples: async () => [] as LocationSample[],
      writeCacheFile: async (name, content) => {
        writes.push({ name, content });
        return `file:///cache/${name}`;
      },
      isSharingAvailable: async () => true,
      shareFile: async (uri) => {
        shares.push(uri);
      },
    });

    const uri = await service.exportSession(session.id);

    expect(uri).toBe('file:///cache/location-session-session-1.csv');
    expect(writes).toEqual([
      {
        name: 'location-session-session-1.csv',
        content: expect.stringMatching(/^\uFEFFsession_id;/),
      },
    ]);
    expect(shares).toEqual([uri]);
  });

  it('still returns the saved URI when system sharing is unavailable', async () => {
    const service = createExportSessionService({
      getSession: async () => session,
      listSamples: async () => [],
      writeCacheFile: async (name) => `file:///cache/${name}`,
      isSharingAvailable: async () => false,
      shareFile: async () => {
        throw new Error('must not share');
      },
    });

    await expect(service.exportSession(session.id)).resolves.toBe(
      'file:///cache/location-session-session-1.csv',
    );
  });

  it('rejects an unknown session without creating a file', async () => {
    let writes = 0;
    const service = createExportSessionService({
      getSession: async () => null,
      listSamples: async () => [],
      writeCacheFile: async () => {
        writes += 1;
        return 'unused';
      },
      isSharingAvailable: async () => true,
      shareFile: async () => undefined,
    });

    await expect(service.exportSession('missing')).rejects.toThrow(
      'Sessão não encontrada',
    );
    expect(writes).toBe(0);
  });
});

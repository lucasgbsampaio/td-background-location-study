import { useCallback, useEffect, useState } from 'react';

import type {
  LocationSample,
  Session,
  TrackingProfileId,
} from '../domain/types';
import { exportSession } from '../export/exportSession';
import {
  getTrackingReadiness,
  requestTrackingPermissions,
  startTracking,
  stopTracking,
  type TrackingReadiness,
} from '../location/trackingService';
import {
  createSession,
  deleteSession,
  getActiveSession,
  getLatestSession,
  getSession,
  listSamples,
} from '../storage/sessionRepository';

export type ExperimentDependencies = {
  getReadiness(): Promise<TrackingReadiness>;
  requestPermissions(): Promise<TrackingReadiness>;
  getActiveSession(): Promise<Session | null>;
  getLatestSession(): Promise<Session | null>;
  getSession(sessionId: string): Promise<Session | null>;
  createSession(profileId: TrackingProfileId): Promise<Session>;
  listSamples(sessionId: string): Promise<LocationSample[]>;
  startTracking(session: Session): Promise<void>;
  stopTracking(sessionId: string): Promise<void>;
  exportSession(sessionId: string): Promise<string>;
  deleteSession(sessionId: string): Promise<void>;
};

const nativeDependencies: ExperimentDependencies = {
  getReadiness: getTrackingReadiness,
  requestPermissions: requestTrackingPermissions,
  getActiveSession,
  getLatestSession,
  getSession,
  createSession,
  listSamples,
  startTracking,
  stopTracking,
  exportSession,
  deleteSession,
};

const unavailableReadiness: TrackingReadiness = {
  servicesEnabled: false,
  foregroundGranted: false,
  foregroundPrecise: false,
  backgroundGranted: false,
  notificationGranted: false,
  taskManagerAvailable: false,
  ready: false,
};

const describeError = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

export function createUseExperiment(dependencies: ExperimentDependencies) {
  return function useExperimentState() {
    const [readiness, setReadiness] = useState(unavailableReadiness);
    const [activeSession, setActiveSession] = useState<Session | null>(null);
    const [latestSessionId, setLatestSessionId] = useState<string | null>(null);
    const [selectedProfileId, setSelectedProfileId] =
      useState<TrackingProfileId>('balanced');
    const [sampleCount, setSampleCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [errorDetails, setErrorDetails] = useState<string | null>(null);

    const captureError = useCallback((message: string, cause?: unknown) => {
      setError(message);
      setErrorDetails(cause === undefined ? message : describeError(cause));
    }, []);

    const refresh = useCallback(async () => {
      setLoading(true);
      setError(null);
      try {
        const [nextReadiness, session, latestSession] = await Promise.all([
          dependencies.getReadiness(),
          dependencies.getActiveSession(),
          dependencies.getLatestSession(),
        ]);
        setReadiness(nextReadiness);
        setActiveSession(session);
        if (session) {
          setSelectedProfileId(session.profileId);
          setLatestSessionId(session.id);
          setSampleCount((await dependencies.listSamples(session.id)).length);
          if (nextReadiness.ready) await dependencies.startTracking(session);
        } else if (latestSession) {
          setLatestSessionId(latestSession.id);
          setSampleCount(
            (await dependencies.listSamples(latestSession.id)).length,
          );
        } else {
          setLatestSessionId(null);
          setSampleCount(0);
        }
      } catch (cause) {
        captureError('Não foi possível carregar o estado do experimento.', cause);
      } finally {
        setLoading(false);
      }
    }, [captureError]);

    useEffect(() => {
      void refresh();
    }, [refresh]);

    useEffect(() => {
      if (!activeSession) return;
      const sessionId = activeSession.id;
      const timer = setInterval(() => {
        void dependencies
          .listSamples(sessionId)
          .then((samples) => setSampleCount(samples.length))
          .catch((cause) =>
            captureError('Não foi possível atualizar as amostras.', cause),
          );
      }, 3_000);
      return () => clearInterval(timer);
    }, [activeSession, captureError]);

    const requestPermissions = useCallback(async () => {
      setError(null);
      try {
        const next = await dependencies.requestPermissions();
        setReadiness(next);
        if (next.ready && activeSession) {
          await dependencies.startTracking(activeSession);
        } else if (!next.ready) {
          captureError(
            "Conceda localização precisa, selecione 'Permitir o tempo todo' nas Configurações e autorize a notificação da coleta.",
          );
        }
      } catch (cause) {
        captureError('Não foi possível solicitar as permissões.', cause);
      }
    }, [activeSession, captureError]);

    const selectProfile = useCallback(
      (profileId: TrackingProfileId) => {
        if (!activeSession) setSelectedProfileId(profileId);
      },
      [activeSession],
    );

    const start = useCallback(async () => {
      setError(null);
      if (!readiness.ready) {
        captureError(
          "Ative a localização precisa, o acesso 'o tempo todo' e a notificação da coleta antes de iniciar.",
        );
        return;
      }
      if (activeSession) return;

      let session: Session | null = null;
      try {
        session = await dependencies.createSession(selectedProfileId);
        await dependencies.startTracking(session);
        setActiveSession(session);
        setLatestSessionId(session.id);
        setSampleCount(0);
      } catch (cause) {
        if (session) await dependencies.stopTracking(session.id).catch(() => {});
        captureError('Não foi possível iniciar a coleta.', cause);
      }
    }, [activeSession, captureError, readiness.ready, selectedProfileId]);

    const stop = useCallback(async () => {
      if (!activeSession) return;
      setError(null);
      try {
        const sessionId = activeSession.id;
        await dependencies.stopTracking(sessionId);
        const [finished, samples] = await Promise.all([
          dependencies.getSession(sessionId),
          dependencies.listSamples(sessionId),
        ]);
        setActiveSession(null);
        setLatestSessionId(finished?.id ?? sessionId);
        setSampleCount(samples.length);
      } catch (cause) {
        captureError('Não foi possível encerrar a coleta.', cause);
      }
    }, [activeSession, captureError]);

    const exportLatest = useCallback(async () => {
      const sessionId = activeSession?.id ?? latestSessionId;
      if (!sessionId) return null;
      setError(null);
      try {
        return await dependencies.exportSession(sessionId);
      } catch (cause) {
        captureError('Não foi possível exportar a sessão.', cause);
        return null;
      }
    }, [activeSession?.id, captureError, latestSessionId]);

    const deleteLatest = useCallback(
      async (confirm: () => boolean | Promise<boolean>) => {
        if (activeSession || !latestSessionId) return;
        if (!(await confirm())) return;
        setError(null);
        try {
          await dependencies.deleteSession(latestSessionId);
          setLatestSessionId(null);
          setSampleCount(0);
        } catch (cause) {
          captureError('Não foi possível excluir os dados da sessão.', cause);
        }
      },
      [activeSession, captureError, latestSessionId],
    );

    return {
      readiness,
      activeSession,
      latestSessionId,
      selectedProfileId,
      sampleCount,
      loading,
      error,
      errorDetails,
      refresh,
      requestPermissions,
      selectProfile,
      start,
      stop,
      exportLatest,
      deleteLatest,
    };
  };
}

export const useExperiment = createUseExperiment(nativeDependencies);

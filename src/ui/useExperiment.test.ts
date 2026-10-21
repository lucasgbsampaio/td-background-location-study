import { act, renderHook, waitFor } from '@testing-library/react-native';

import type { LocationSample, Session } from '../domain/types';
import {
  createUseExperiment,
  type ExperimentDependencies,
} from './useExperiment';

const activeSession: Session = {
  id: 'session-1',
  profileId: 'balanced',
  startedAtMs: 1_792_521_000_000,
  endedAtMs: null,
};

const makeDependencies = (initialSession: Session | null = activeSession) => {
  let storedSession = initialSession;
  let samples = [{ id: 'sample-1' } as LocationSample];
  const events: string[] = [];
  const dependencies: ExperimentDependencies = {
    getReadiness: async () => ({
      servicesEnabled: true,
      foregroundGranted: true,
      foregroundPrecise: true,
      backgroundGranted: true,
      notificationGranted: true,
      taskManagerAvailable: true,
      ready: true,
    }),
    requestPermissions: async () => ({
      servicesEnabled: true,
      foregroundGranted: true,
      foregroundPrecise: true,
      backgroundGranted: true,
      notificationGranted: true,
      taskManagerAvailable: true,
      ready: true,
    }),
    getActiveSession: async () => storedSession,
    getLatestSession: async () => storedSession,
    getSession: async () => storedSession,
    createSession: async (profileId) => {
      events.push('create-session');
      storedSession = { ...activeSession, profileId };
      return storedSession;
    },
    listSamples: async () => samples,
    startTracking: async () => {
      events.push('start-tracking');
    },
    stopTracking: async () => {
      events.push('stop-tracking');
      storedSession = storedSession
        ? { ...storedSession, endedAtMs: 1_792_521_060_000 }
        : null;
    },
    exportSession: async () => 'file:///session.csv',
    deleteSession: async () => {
      events.push('delete-session');
      storedSession = null;
    },
  };
  return {
    dependencies,
    events,
    setSamples: (next: LocationSample[]) => (samples = next),
    setReadiness: (ready: boolean) => {
      dependencies.getReadiness = async () => ({
        servicesEnabled: ready,
        foregroundGranted: ready,
        foregroundPrecise: ready,
        backgroundGranted: ready,
        notificationGranted: ready,
        taskManagerAvailable: ready,
        ready,
      });
    },
  };
};

describe('useExperiment', () => {
  it('recovers an active session and its sample count after launch', async () => {
    const fixture = makeDependencies();
    const useExperiment = createUseExperiment(fixture.dependencies);

    const { result } = await renderHook(() => useExperiment());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.activeSession).toEqual(activeSession);
    expect(result.current.selectedProfileId).toBe('balanced');
    expect(result.current.sampleCount).toBe(1);
    expect(fixture.events).toContain('start-tracking');
  });

  it('restores the latest finished session for export after relaunch', async () => {
    const finished = { ...activeSession, endedAtMs: 1_792_521_060_000 };
    const fixture = makeDependencies(null);
    fixture.dependencies.getLatestSession = async () => finished;
    const useExperiment = createUseExperiment(fixture.dependencies);

    const { result } = await renderHook(() => useExperiment());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.activeSession).toBeNull();
    expect(result.current.latestSessionId).toBe(finished.id);
    expect(result.current.sampleCount).toBe(1);
  });

  it('restarts a recovered session after missing permissions are granted', async () => {
    const fixture = makeDependencies();
    fixture.setReadiness(false);
    const useExperiment = createUseExperiment(fixture.dependencies);
    const { result } = await renderHook(() => useExperiment());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.requestPermissions();
    });

    expect(fixture.events).toContain('start-tracking');
  });

  it('locks profile selection while tracking', async () => {
    const fixture = makeDependencies();
    const useExperiment = createUseExperiment(fixture.dependencies);
    const { result } = await renderHook(() => useExperiment());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(() => result.current.selectProfile('economical'));

    expect(result.current.selectedProfileId).toBe('balanced');
  });

  it('blocks starting a session until readiness requirements are met', async () => {
    const fixture = makeDependencies(null);
    fixture.setReadiness(false);
    const useExperiment = createUseExperiment(fixture.dependencies);
    const { result } = await renderHook(() => useExperiment());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.start();
    });

    expect(fixture.events).toEqual([]);
    expect(result.current.error).toContain('localização');
  });

  it('stops tracking and refreshes the final sample count', async () => {
    const fixture = makeDependencies();
    fixture.setSamples([
      { id: 'one' } as LocationSample,
      { id: 'two' } as LocationSample,
    ]);
    const useExperiment = createUseExperiment(fixture.dependencies);
    const { result } = await renderHook(() => useExperiment());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.stop();
    });

    expect(fixture.events).toEqual(['start-tracking', 'stop-tracking']);
    expect(result.current.activeSession).toBeNull();
    expect(result.current.latestSessionId).toBe('session-1');
    expect(result.current.sampleCount).toBe(2);
  });

  it('deletes data only after an explicit confirmation callback', async () => {
    const fixture = makeDependencies();
    const useExperiment = createUseExperiment(fixture.dependencies);
    const { result } = await renderHook(() => useExperiment());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.stop();
    });

    await act(async () => {
      await result.current.deleteLatest(async () => false);
    });
    expect(fixture.events).toEqual(['start-tracking', 'stop-tracking']);

    await act(async () => {
      await result.current.deleteLatest(async () => true);
    });
    expect(fixture.events).toEqual([
      'start-tracking',
      'stop-tracking',
      'delete-session',
    ]);
    expect(result.current.latestSessionId).toBeNull();
    expect(result.current.sampleCount).toBe(0);
  });
});

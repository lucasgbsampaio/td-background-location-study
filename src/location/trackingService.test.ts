import { Accuracy } from 'expo-location';

import type { Session } from '../domain/types';
import {
  BACKGROUND_LOCATION_TASK,
  createTrackingService,
  TrackingNotReadyError,
  type TrackingDependencies,
} from './trackingService';

const activeSession: Session = {
  id: 'session-1',
  profileId: 'frequent',
  startedAtMs: 1_792_521_000_000,
  endedAtMs: null,
};

const makeDependencies = () => {
  const events: string[] = [];
  let foregroundStatus = 'granted';
  let backgroundStatus = 'granted';
  let servicesEnabled = true;
  let started = false;
  let startOptions: Record<string, unknown> | null = null;

  const dependencies: TrackingDependencies = {
    location: {
      hasServicesEnabled: async () => servicesEnabled,
      getForegroundPermission: async () => ({ status: foregroundStatus }),
      getBackgroundPermission: async () => ({ status: backgroundStatus }),
      requestForegroundPermission: async () => {
        events.push('request-foreground');
        return { status: foregroundStatus };
      },
      requestBackgroundPermission: async () => {
        events.push('request-background');
        return { status: backgroundStatus };
      },
      hasStartedUpdates: async () => started,
      startUpdates: async (_taskName, options) => {
        events.push('start-updates');
        startOptions = options;
        started = true;
      },
      stopUpdates: async () => {
        events.push('stop-updates');
        started = false;
      },
    },
    taskManager: {
      isAvailable: async () => true,
    },
    finishSession: async () => {
      events.push('finish-session');
    },
  };

  return {
    dependencies,
    events,
    setForegroundStatus: (status: string) => (foregroundStatus = status),
    setBackgroundStatus: (status: string) => (backgroundStatus = status),
    setServicesEnabled: (enabled: boolean) => (servicesEnabled = enabled),
    getStartOptions: () => startOptions,
  };
};

describe('trackingService', () => {
  it('requests foreground permission before background permission', async () => {
    const fixture = makeDependencies();
    const service = createTrackingService(fixture.dependencies);

    const readiness = await service.requestTrackingPermissions();

    expect(fixture.events).toEqual([
      'request-foreground',
      'request-background',
    ]);
    expect(readiness.ready).toBe(true);
  });

  it('does not request background access after foreground denial', async () => {
    const fixture = makeDependencies();
    fixture.setForegroundStatus('denied');
    const service = createTrackingService(fixture.dependencies);

    const readiness = await service.requestTrackingPermissions();

    expect(fixture.events).toEqual(['request-foreground']);
    expect(readiness).toMatchObject({
      ready: false,
      foregroundGranted: false,
      backgroundGranted: false,
    });
  });

  it('does not open permission prompts when device location is disabled', async () => {
    const fixture = makeDependencies();
    fixture.setServicesEnabled(false);
    const service = createTrackingService(fixture.dependencies);

    const readiness = await service.requestTrackingPermissions();

    expect(fixture.events).toEqual([]);
    expect(readiness.servicesEnabled).toBe(false);
    expect(readiness.ready).toBe(false);
  });

  it('starts a frequent session once with a persistent Portuguese notification', async () => {
    const fixture = makeDependencies();
    const service = createTrackingService(fixture.dependencies);

    await service.startTracking(activeSession);
    await service.startTracking(activeSession);

    expect(fixture.events).toEqual(['start-updates']);
    expect(fixture.getStartOptions()).toMatchObject({
      accuracy: Accuracy.High,
      timeInterval: 5000,
      distanceInterval: 0,
      foregroundService: {
        notificationTitle: 'Coleta experimental em andamento',
        notificationBody: 'Registrando localização para a sessão ativa.',
        notificationColor: '#2F7D64',
        killServiceOnDestroy: false,
      },
    });
  });

  it('blocks start while any readiness requirement is missing', async () => {
    const fixture = makeDependencies();
    fixture.setBackgroundStatus('denied');
    const service = createTrackingService(fixture.dependencies);

    await expect(service.startTracking(activeSession)).rejects.toBeInstanceOf(
      TrackingNotReadyError,
    );
    expect(fixture.events).toEqual([]);
  });

  it('stops native updates before finalizing the session', async () => {
    const fixture = makeDependencies();
    const service = createTrackingService(fixture.dependencies);
    await service.startTracking(activeSession);
    fixture.events.length = 0;

    await service.stopTracking(activeSession.id);

    expect(fixture.events).toEqual(['stop-updates', 'finish-session']);
  });

  it('uses the stable global task name', () => {
    expect(BACKGROUND_LOCATION_TASK).toBe(
      'background-location-study.location-updates',
    );
  });
});

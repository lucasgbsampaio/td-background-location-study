import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { PermissionsAndroid, Platform } from 'react-native';

import { TRACKING_PROFILES } from '../domain/profiles';
import type { Session } from '../domain/types';
import { finishSession } from '../storage/sessionRepository';

export const BACKGROUND_LOCATION_TASK =
  'background-location-study.location-updates';

type PermissionResult = {
  status: string;
  canAskAgain?: boolean;
  android?: { accuracy?: 'fine' | 'coarse' | 'none' };
  ios?: {
    accuracy?: 'full' | 'reduced';
    scope?: 'whenInUse' | 'always' | 'none';
  };
};

type LocationGateway = {
  hasServicesEnabled(): Promise<boolean>;
  getForegroundPermission(): Promise<PermissionResult>;
  getBackgroundPermission(): Promise<PermissionResult>;
  requestForegroundPermission(): Promise<PermissionResult>;
  requestBackgroundPermission(): Promise<PermissionResult>;
  hasStartedUpdates(taskName: string): Promise<boolean>;
  startUpdates(
    taskName: string,
    options: Location.LocationTaskOptions,
  ): Promise<void>;
  stopUpdates(taskName: string): Promise<void>;
};

export type TrackingDependencies = {
  location: LocationGateway;
  taskManager: { isAvailable(): Promise<boolean> };
  notifications: {
    isGranted(): Promise<boolean>;
    request(): Promise<boolean>;
  };
  finishSession(sessionId: string): Promise<void>;
};

export type TrackingReadiness = {
  servicesEnabled: boolean;
  foregroundGranted: boolean;
  foregroundPrecise: boolean;
  backgroundGranted: boolean;
  notificationGranted: boolean;
  taskManagerAvailable: boolean;
  ready: boolean;
};

export class TrackingNotReadyError extends Error {
  constructor(readonly readiness: TrackingReadiness) {
    super('A localização em segundo plano ainda não está pronta.');
    this.name = 'TrackingNotReadyError';
  }
}

const nativeDependencies: TrackingDependencies = {
  location: {
    hasServicesEnabled: Location.hasServicesEnabledAsync,
    getForegroundPermission: Location.getForegroundPermissionsAsync,
    getBackgroundPermission: Location.getBackgroundPermissionsAsync,
    requestForegroundPermission: Location.requestForegroundPermissionsAsync,
    requestBackgroundPermission: Location.requestBackgroundPermissionsAsync,
    hasStartedUpdates: Location.hasStartedLocationUpdatesAsync,
    startUpdates: Location.startLocationUpdatesAsync,
    stopUpdates: Location.stopLocationUpdatesAsync,
  },
  taskManager: { isAvailable: TaskManager.isAvailableAsync },
  notifications: {
    isGranted: async () =>
      Platform.OS !== 'android' || Number(Platform.Version) < 33
        ? true
        : PermissionsAndroid.check(
            PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
          ),
    request: async () =>
      Platform.OS !== 'android' || Number(Platform.Version) < 33
        ? true
        : (await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
          )) === PermissionsAndroid.RESULTS.GRANTED,
  },
  finishSession,
};

export function createTrackingService(dependencies: TrackingDependencies) {
  const toReadiness = (
    servicesEnabled: boolean,
    foreground: PermissionResult,
    background: PermissionResult,
    notificationGranted: boolean,
    taskManagerAvailable: boolean,
  ): TrackingReadiness => {
    const foregroundGranted = foreground.status === 'granted';
    const foregroundPrecise =
      foregroundGranted &&
      (!foreground.android || foreground.android.accuracy === 'fine') &&
      (!foreground.ios || foreground.ios.accuracy === 'full');
    const backgroundGranted = background.status === 'granted';
    return {
      servicesEnabled,
      foregroundGranted,
      foregroundPrecise,
      backgroundGranted,
      notificationGranted,
      taskManagerAvailable,
      ready:
        servicesEnabled &&
        foregroundGranted &&
        foregroundPrecise &&
        backgroundGranted &&
        notificationGranted &&
        taskManagerAvailable,
    };
  };

  const getTrackingReadiness = async (): Promise<TrackingReadiness> => {
    const [
      servicesEnabled,
      foreground,
      background,
      taskManagerAvailable,
      notificationGranted,
    ] =
      await Promise.all([
        dependencies.location.hasServicesEnabled(),
        dependencies.location.getForegroundPermission(),
        dependencies.location.getBackgroundPermission(),
        dependencies.taskManager.isAvailable(),
        dependencies.notifications.isGranted(),
      ]);
    return toReadiness(
      servicesEnabled,
      foreground,
      background,
      notificationGranted,
      taskManagerAvailable,
    );
  };

  const requestTrackingPermissions = async (): Promise<TrackingReadiness> => {
    const servicesEnabled = await dependencies.location.hasServicesEnabled();
    const taskManagerAvailable = await dependencies.taskManager.isAvailable();
    if (!servicesEnabled) {
      const [foreground, background, notificationGranted] = await Promise.all([
        dependencies.location.getForegroundPermission(),
        dependencies.location.getBackgroundPermission(),
        dependencies.notifications.isGranted(),
      ]);
      return toReadiness(
        false,
        foreground,
        background,
        notificationGranted,
        taskManagerAvailable,
      );
    }

    const notificationGranted = await dependencies.notifications.request();
    const foreground = await dependencies.location.requestForegroundPermission();
    if (foreground.status !== 'granted') {
      return toReadiness(
        true,
        foreground,
        { status: 'denied' },
        notificationGranted,
        taskManagerAvailable,
      );
    }

    const background = await dependencies.location.requestBackgroundPermission();
    return toReadiness(
      true,
      foreground,
      background,
      notificationGranted,
      taskManagerAvailable,
    );
  };

  const startTracking = async (session: Session) => {
    const readiness = await getTrackingReadiness();
    if (!readiness.ready) throw new TrackingNotReadyError(readiness);

    if (
      await dependencies.location.hasStartedUpdates(BACKGROUND_LOCATION_TASK)
    ) {
      return;
    }

    const profile = TRACKING_PROFILES.find(
      (candidate) => candidate.id === session.profileId,
    );
    if (!profile) throw new Error(`Perfil desconhecido: ${session.profileId}`);

    await dependencies.location.startUpdates(BACKGROUND_LOCATION_TASK, {
      accuracy: profile.accuracy,
      timeInterval: profile.timeIntervalMs,
      distanceInterval: profile.distanceIntervalM,
      foregroundService: {
        notificationTitle: 'Coleta experimental em andamento',
        notificationBody: 'Registrando localização para a sessão ativa.',
        notificationColor: '#2F7D64',
        killServiceOnDestroy: false,
      },
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: false,
    });
  };

  const stopTracking = async (sessionId: string) => {
    if (
      await dependencies.location.hasStartedUpdates(BACKGROUND_LOCATION_TASK)
    ) {
      await dependencies.location.stopUpdates(BACKGROUND_LOCATION_TASK);
    }
    await dependencies.finishSession(sessionId);
  };

  return {
    getTrackingReadiness,
    requestTrackingPermissions,
    startTracking,
    stopTracking,
  };
}

const nativeTrackingService = createTrackingService(nativeDependencies);

export const getTrackingReadiness =
  nativeTrackingService.getTrackingReadiness;
export const requestTrackingPermissions =
  nativeTrackingService.requestTrackingPermissions;
export const startTracking = nativeTrackingService.startTracking;
export const stopTracking = nativeTrackingService.stopTracking;

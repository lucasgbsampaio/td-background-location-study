import type { LocationObject } from 'expo-location';

import type { LocationSample, TrackingProfileId } from './types';

export type BatterySnapshot = {
  batteryLevel: number;
  batteryState: number | null;
  lowPowerMode: boolean | null;
};

const optionalFinite = (value: number | null): number | null =>
  value !== null && Number.isFinite(value) ? value : null;

export function normalizeLocation(
  sessionId: string,
  profileId: TrackingProfileId,
  location: LocationObject,
  battery: BatterySnapshot | null,
  previousCapturedAtMs?: number,
): LocationSample {
  const { latitude, longitude } = location.coords;

  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new RangeError(`Latitude inválida: ${latitude}`);
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new RangeError(`Longitude inválida: ${longitude}`);
  }
  if (!Number.isFinite(location.timestamp)) {
    throw new RangeError(`Horário inválido: ${location.timestamp}`);
  }

  return {
    id: `${sessionId}:${location.timestamp}:${latitude}:${longitude}`,
    sessionId,
    profileId,
    capturedAtMs: location.timestamp,
    capturedAtIso: new Date(location.timestamp).toISOString(),
    latitude,
    longitude,
    altitudeM: optionalFinite(location.coords.altitude),
    accuracyM: optionalFinite(location.coords.accuracy),
    speedMps: optionalFinite(location.coords.speed),
    intervalSincePreviousMs:
      previousCapturedAtMs === undefined
        ? null
        : Math.max(0, location.timestamp - previousCapturedAtMs),
    batteryLevel:
      battery && battery.batteryLevel >= 0 && battery.batteryLevel <= 1
        ? battery.batteryLevel
        : null,
    batteryState: battery?.batteryState ?? null,
    lowPowerMode: battery?.lowPowerMode ?? null,
  };
}

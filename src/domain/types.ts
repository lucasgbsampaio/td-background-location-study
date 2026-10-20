import type { Accuracy } from 'expo-location';

export type TrackingProfileId = 'frequent' | 'balanced' | 'economical';

export type TrackingProfile = Readonly<{
  id: TrackingProfileId;
  name: string;
  description: string;
  timeIntervalMs: number;
  distanceIntervalM: number;
  accuracy: Accuracy;
}>;

export type Session = {
  id: string;
  profileId: TrackingProfileId;
  startedAtMs: number;
  endedAtMs: number | null;
};

export type LocationSample = {
  id: string;
  sessionId: string;
  profileId: TrackingProfileId;
  capturedAtMs: number;
  capturedAtIso: string;
  latitude: number;
  longitude: number;
  altitudeM: number | null;
  accuracyM: number | null;
  speedMps: number | null;
  intervalSincePreviousMs: number | null;
  batteryLevel: number | null;
  batteryState: number | null;
  lowPowerMode: boolean | null;
};

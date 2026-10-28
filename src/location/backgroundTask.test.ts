import type { LocationObject } from 'expo-location';

import type { LocationSample, Session } from '../domain/types';
import {
  createBackgroundTaskHandler,
  registerBackgroundLocationTask,
  type BackgroundTaskDependencies,
} from './backgroundTask';
import { BACKGROUND_LOCATION_TASK } from './trackingService';

const session: Session = {
  id: 'session-1',
  profileId: 'frequent',
  startedAtMs: 1_792_521_000_000,
  endedAtMs: null,
};

const location = (timestamp: number): LocationObject => ({
  timestamp,
  mocked: false,
  coords: {
    latitude: -21.7877,
    longitude: -46.5614,
    altitude: null,
    accuracy: 8,
    altitudeAccuracy: null,
    heading: null,
    speed: null,
  },
});

describe('background location task', () => {
  it('defines the global task only when it is not already registered', () => {
    const definitions: string[] = [];
    const handler = async () => undefined;

    registerBackgroundLocationTask(
      {
        isTaskDefined: () => false,
        defineTask: (name) => definitions.push(name),
      },
      handler,
    );
    registerBackgroundLocationTask(
      {
        isTaskDefined: () => true,
        defineTask: (name) => definitions.push(name),
      },
      handler,
    );

    expect(definitions).toEqual([BACKGROUND_LOCATION_TASK]);
  });

  it('sorts a batch and continues intervals from the last stored reading', async () => {
    const appended: LocationSample[][] = [];
    const previous = {
      capturedAtMs: 1_792_521_003_000,
    } as LocationSample;
    const dependencies: BackgroundTaskDependencies = {
      getActiveSession: async () => session,
      getLastSampleCapturedAtMs: async () => previous.capturedAtMs,
      getPowerState: async () => ({
        batteryLevel: 0.69,
        batteryState: 1,
        lowPowerMode: false,
      }),
      appendSamples: async (samples) => {
        appended.push([...samples]);
      },
      recordDiagnostic: async () => undefined,
    };
    const handler = createBackgroundTaskHandler(dependencies);

    await handler({
      data: {
        locations: [
          location(1_792_521_013_000),
          location(1_792_521_008_000),
        ],
      },
    });

    expect(appended).toHaveLength(1);
    expect(appended[0].map((sample) => sample.capturedAtMs)).toEqual([
      1_792_521_008_000,
      1_792_521_013_000,
    ]);
    expect(
      appended[0].map((sample) => sample.intervalSincePreviousMs),
    ).toEqual([5000, 5000]);
    expect(appended[0][0].batteryLevel).toBe(0.69);
  });

  it('discards cached positions captured before the session started', async () => {
    const appended: LocationSample[][] = [];
    const handler = createBackgroundTaskHandler({
      getActiveSession: async () => session,
      getLastSampleCapturedAtMs: async () => null,
      getPowerState: async () => ({
        batteryLevel: 0.84,
        batteryState: 1,
        lowPowerMode: false,
      }),
      appendSamples: async (samples) => {
        appended.push([...samples]);
      },
      recordDiagnostic: async () => undefined,
    });

    await handler({
      data: {
        locations: [
          location(session.startedAtMs - 242_000),
          location(session.startedAtMs + 3_000),
        ],
      },
    });

    expect(appended).toHaveLength(1);
    expect(appended[0]).toHaveLength(1);
    expect(appended[0][0]).toMatchObject({
      capturedAtMs: session.startedAtMs + 3_000,
      intervalSincePreviousMs: null,
    });
  });

  it('ignores an empty delivery without touching storage', async () => {
    let storageReads = 0;
    const handler = createBackgroundTaskHandler({
      getActiveSession: async () => {
        storageReads += 1;
        return session;
      },
      getLastSampleCapturedAtMs: async () => null,
      getPowerState: async () => ({
        batteryLevel: 1,
        batteryState: 2,
        lowPowerMode: false,
      }),
      appendSamples: async () => undefined,
      recordDiagnostic: async () => undefined,
    });

    await handler({ data: { locations: [] } });

    expect(storageReads).toBe(0);
  });

  it('persists locations without battery data when battery sampling fails', async () => {
    const diagnostics: string[] = [];
    const appended: LocationSample[][] = [];
    const handler = createBackgroundTaskHandler({
      getActiveSession: async () => session,
      getLastSampleCapturedAtMs: async () => null,
      getPowerState: async () => {
        throw new Error('battery unavailable');
      },
      appendSamples: async (samples) => {
        appended.push([...samples]);
      },
      recordDiagnostic: async (_source, message) => {
        diagnostics.push(message);
      },
    });

    await expect(
      handler({ data: { locations: [location(1_792_521_008_000)] } }),
    ).resolves.toBeUndefined();
    expect(diagnostics).toEqual(['battery unavailable']);
    expect(appended[0][0].batteryLevel).toBeNull();
  });

  it('keeps valid positions when one item in the batch is invalid', async () => {
    const diagnostics: string[] = [];
    const appended: LocationSample[][] = [];
    const invalid = location(1_792_521_009_000);
    invalid.coords.latitude = Number.NaN;
    const handler = createBackgroundTaskHandler({
      getActiveSession: async () => session,
      getLastSampleCapturedAtMs: async () => null,
      getPowerState: async () => ({
        batteryLevel: 0.5,
        batteryState: 1,
        lowPowerMode: false,
      }),
      appendSamples: async (samples) => {
        appended.push([...samples]);
      },
      recordDiagnostic: async (_source, message) => {
        diagnostics.push(message);
      },
    });

    await handler({
      data: { locations: [invalid, location(1_792_521_010_000)] },
    });

    expect(appended[0]).toHaveLength(1);
    expect(appended[0][0].capturedAtMs).toBe(1_792_521_010_000);
    expect(diagnostics[0]).toContain('Latitude inválida');
  });

  it('does not lose valid samples when diagnostic storage is unavailable', async () => {
    const appended: LocationSample[][] = [];
    const handler = createBackgroundTaskHandler({
      getActiveSession: async () => session,
      getLastSampleCapturedAtMs: async () => null,
      getPowerState: async () => {
        throw new Error('battery unavailable');
      },
      appendSamples: async (samples) => {
        appended.push([...samples]);
      },
      recordDiagnostic: async () => {
        throw new Error('diagnostics unavailable');
      },
    });

    await expect(
      handler({ data: { locations: [location(1_792_521_010_000)] } }),
    ).resolves.toBeUndefined();
    expect(appended[0]).toHaveLength(1);
  });
});

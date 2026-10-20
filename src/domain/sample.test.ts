import type { LocationObject } from 'expo-location';

import { normalizeLocation } from './sample';

const location = (overrides: Partial<LocationObject> = {}): LocationObject => ({
  timestamp: Date.UTC(2026, 9, 20, 18, 30, 0),
  mocked: false,
  coords: {
    latitude: -21.7877,
    longitude: -46.5614,
    altitude: null,
    accuracy: 8.5,
    altitudeAccuracy: null,
    heading: null,
    speed: null,
  },
  ...overrides,
});

describe('normalizeLocation', () => {
  it('creates a stable scientific record from a native reading', () => {
    const sample = normalizeLocation(
      'session-1',
      'frequent',
      location(),
      { batteryLevel: 0.73, batteryState: 2, lowPowerMode: false },
      Date.UTC(2026, 9, 20, 18, 29, 55),
    );

    expect(sample).toEqual({
      id: 'session-1:1792521000000:-21.7877:-46.5614',
      sessionId: 'session-1',
      profileId: 'frequent',
      capturedAtMs: 1792521000000,
      capturedAtIso: '2026-10-20T18:30:00.000Z',
      latitude: -21.7877,
      longitude: -46.5614,
      altitudeM: null,
      accuracyM: 8.5,
      speedMps: null,
      intervalSincePreviousMs: 5000,
      batteryLevel: 0.73,
      batteryState: 2,
      lowPowerMode: false,
    });
  });

  it('normalizes unavailable battery data and a first reading to null', () => {
    const sample = normalizeLocation('session-1', 'balanced', location(), {
      batteryLevel: -1,
      batteryState: null,
      lowPowerMode: null,
    });

    expect(sample.batteryLevel).toBeNull();
    expect(sample.batteryState).toBeNull();
    expect(sample.lowPowerMode).toBeNull();
    expect(sample.intervalSincePreviousMs).toBeNull();
  });

  it.each([
    { latitude: 91, longitude: 0 },
    { latitude: -91, longitude: 0 },
    { latitude: 0, longitude: 181 },
    { latitude: 0, longitude: -181 },
  ])('rejects coordinates outside the Earth: %o', (coords) => {
    expect(() =>
      normalizeLocation(
        'session-1',
        'economical',
        location({ coords: { ...location().coords, ...coords } }),
        null,
      ),
    ).toThrow(RangeError);
  });
});

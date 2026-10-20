import { TRACKING_PROFILES } from './profiles';

describe('TRACKING_PROFILES', () => {
  it('offers the three experimental strategies in a stable order', () => {
    expect(TRACKING_PROFILES.map((profile) => profile.id)).toEqual([
      'frequent',
      'balanced',
      'economical',
    ]);
  });

  it('keeps every strategy usable by the native location service', () => {
    for (const profile of TRACKING_PROFILES) {
      expect(profile.timeIntervalMs).toBeGreaterThan(0);
      expect(profile.distanceIntervalM).toBeGreaterThanOrEqual(0);
      expect(profile.accuracy).toEqual(expect.any(Number));
    }
  });

  it('cannot be mutated while a session is being prepared', () => {
    expect(Object.isFrozen(TRACKING_PROFILES)).toBe(true);
    for (const profile of TRACKING_PROFILES) {
      expect(Object.isFrozen(profile)).toBe(true);
    }
  });
});

import type { LocationSample, Session } from './types';
import { CSV_HEADER, serializeSessionCsv } from './csv';

const session: Session = {
  id: 'session;"1',
  profileId: 'balanced',
  startedAtMs: Date.UTC(2026, 9, 20, 18, 0, 0),
  endedAtMs: Date.UTC(2026, 9, 20, 18, 30, 0),
};

const sample = (
  id: string,
  capturedAtMs: number,
  overrides: Partial<LocationSample> = {},
): LocationSample => ({
  id,
  sessionId: session.id,
  profileId: session.profileId,
  capturedAtMs,
  capturedAtIso: new Date(capturedAtMs).toISOString(),
  latitude: -21.7877,
  longitude: -46.5614,
  altitudeM: null,
  accuracyM: 8.5,
  speedMps: null,
  intervalSincePreviousMs: null,
  batteryLevel: 0.73,
  batteryState: 1,
  lowPowerMode: false,
  ...overrides,
});

describe('serializeSessionCsv', () => {
  it('returns a valid fixed header for an empty session', () => {
    expect(serializeSessionCsv(session, [])).toBe(`${CSV_HEADER}\r\n`);
  });

  it('orders rows by capture time without changing the input array', () => {
    const later = sample('later', Date.UTC(2026, 9, 20, 18, 0, 10));
    const earlier = sample('earlier', Date.UTC(2026, 9, 20, 18, 0, 5));
    const input = [later, earlier];

    const csv = serializeSessionCsv(session, input);

    expect(csv.indexOf('earlier')).toBeLessThan(csv.indexOf('later'));
    expect(input).toEqual([later, earlier]);
  });

  it('uses semicolons, decimal points, ISO dates and empty optional fields', () => {
    const csv = serializeSessionCsv(session, [
      sample('sample-1', Date.UTC(2026, 9, 20, 18, 0, 5)),
    ]);
    const [, row] = csv.trimEnd().split('\r\n');

    expect(row).toBe(
      '"session;""1";balanced;2026-10-20T18:00:00.000Z;2026-10-20T18:30:00.000Z;sample-1;2026-10-20T18:00:05.000Z;1792519205000;-21.7877;-46.5614;;8.5;;;0.73;1;false',
    );
  });

  it('escapes quotes and line breaks according to RFC 4180', () => {
    const csv = serializeSessionCsv(session, [
      sample('point "A"\nreturn', Date.UTC(2026, 9, 20, 18, 0, 5)),
    ]);

    expect(csv).toContain('"point ""A""\nreturn"');
  });
});

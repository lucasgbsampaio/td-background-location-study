import type { LocationSample, Session } from './types';

const COLUMNS = [
  'session_id',
  'profile_id',
  'session_started_at_iso',
  'session_ended_at_iso',
  'sample_id',
  'captured_at_iso',
  'captured_at_ms',
  'latitude',
  'longitude',
  'altitude_m',
  'accuracy_m',
  'speed_mps',
  'interval_since_previous_ms',
  'battery_level',
  'battery_state',
  'low_power_mode',
] as const;

export const CSV_HEADER = COLUMNS.join(';');

const escapeField = (value: string | number | boolean | null): string => {
  if (value === null) return '';
  const text = String(value);
  return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export function serializeSessionCsv(
  session: Session,
  samples: readonly LocationSample[],
): string {
  const startedAtIso = new Date(session.startedAtMs).toISOString();
  const endedAtIso =
    session.endedAtMs === null
      ? null
      : new Date(session.endedAtMs).toISOString();
  const rows = [...samples]
    .sort(
      (left, right) =>
        left.capturedAtMs - right.capturedAtMs ||
        left.id.localeCompare(right.id),
    )
    .map((sample) =>
      [
        session.id,
        session.profileId,
        startedAtIso,
        endedAtIso,
        sample.id,
        new Date(sample.capturedAtMs).toISOString(),
        sample.capturedAtMs,
        sample.latitude,
        sample.longitude,
        sample.altitudeM,
        sample.accuracyM,
        sample.speedMps,
        sample.intervalSincePreviousMs,
        sample.batteryLevel,
        sample.batteryState,
        sample.lowPowerMode,
      ]
        .map(escapeField)
        .join(';'),
    );

  return `${[CSV_HEADER, ...rows].join('\r\n')}\r\n`;
}

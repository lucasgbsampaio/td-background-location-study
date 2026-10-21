import type {
  LocationSample,
  Session,
  TrackingProfileId,
} from '../domain/types';
import {
  getDatabaseConnection,
  type DatabaseConnection,
  type SqlValue,
} from './database';

type SessionRow = {
  id: string;
  profile_id: TrackingProfileId;
  started_at_ms: number;
  ended_at_ms: number | null;
};

type SampleRow = {
  id: string;
  session_id: string;
  profile_id: TrackingProfileId;
  captured_at_ms: number;
  captured_at_iso: string;
  latitude: number;
  longitude: number;
  altitude_m: number | null;
  accuracy_m: number | null;
  speed_mps: number | null;
  interval_since_previous_ms: number | null;
  battery_level: number | null;
  battery_state: number | null;
  low_power_mode: number | null;
};

type RepositoryDependencies = {
  now: () => number;
  createId: () => string;
};

export type Diagnostic = {
  id: number;
  source: string;
  message: string;
  occurredAtMs: number;
};

export class ActiveSessionError extends Error {
  constructor() {
    super('Já existe uma sessão de coleta em andamento.');
    this.name = 'ActiveSessionError';
  }
}

const defaultDependencies: RepositoryDependencies = {
  now: Date.now,
  createId: () =>
    `session-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
};

const toSession = (row: SessionRow): Session => ({
  id: row.id,
  profileId: row.profile_id,
  startedAtMs: row.started_at_ms,
  endedAtMs: row.ended_at_ms,
});

const toSample = (row: SampleRow): LocationSample => ({
  id: row.id,
  sessionId: row.session_id,
  profileId: row.profile_id,
  capturedAtMs: row.captured_at_ms,
  capturedAtIso: row.captured_at_iso,
  latitude: row.latitude,
  longitude: row.longitude,
  altitudeM: row.altitude_m,
  accuracyM: row.accuracy_m,
  speedMps: row.speed_mps,
  intervalSincePreviousMs: row.interval_since_previous_ms,
  batteryLevel: row.battery_level,
  batteryState: row.battery_state,
  lowPowerMode:
    row.low_power_mode === null ? null : Boolean(row.low_power_mode),
});

export function createSessionRepository(
  database: DatabaseConnection,
  dependencies: Partial<RepositoryDependencies> = {},
) {
  const { now, createId } = { ...defaultDependencies, ...dependencies };

  const initialize = async () => {
    await database.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY NOT NULL,
        profile_id TEXT NOT NULL CHECK(profile_id IN ('frequent', 'balanced', 'economical')),
        started_at_ms INTEGER NOT NULL,
        ended_at_ms INTEGER
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_session
        ON sessions((1)) WHERE ended_at_ms IS NULL;
      CREATE TABLE IF NOT EXISTS location_samples (
        id TEXT PRIMARY KEY NOT NULL,
        session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        profile_id TEXT NOT NULL,
        captured_at_ms INTEGER NOT NULL,
        captured_at_iso TEXT NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        altitude_m REAL,
        accuracy_m REAL,
        speed_mps REAL,
        interval_since_previous_ms INTEGER,
        battery_level REAL,
        battery_state INTEGER,
        low_power_mode INTEGER
      );
      CREATE INDEX IF NOT EXISTS idx_samples_session_time
        ON location_samples(session_id, captured_at_ms);
      CREATE TABLE IF NOT EXISTS diagnostics (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source TEXT NOT NULL,
        message TEXT NOT NULL,
        occurred_at_ms INTEGER NOT NULL
      );
    `);
  };

  const getActiveSession = async (): Promise<Session | null> => {
    const row = await database.getFirst<SessionRow>(
      `SELECT id, profile_id, started_at_ms, ended_at_ms
       FROM sessions WHERE ended_at_ms IS NULL LIMIT 1`,
    );
    return row ? toSession(row) : null;
  };

  const getSession = async (sessionId: string): Promise<Session | null> => {
    const row = await database.getFirst<SessionRow>(
      `SELECT id, profile_id, started_at_ms, ended_at_ms
       FROM sessions WHERE id = ? LIMIT 1`,
      [sessionId],
    );
    return row ? toSession(row) : null;
  };

  const getLatestSession = async (): Promise<Session | null> => {
    const row = await database.getFirst<SessionRow>(
      `SELECT id, profile_id, started_at_ms, ended_at_ms
       FROM sessions ORDER BY started_at_ms DESC, id DESC LIMIT 1`,
    );
    return row ? toSession(row) : null;
  };

  const createSession = async (
    profileId: TrackingProfileId,
  ): Promise<Session> => {
    if (await getActiveSession()) {
      throw new ActiveSessionError();
    }

    const session: Session = {
      id: createId(),
      profileId,
      startedAtMs: now(),
      endedAtMs: null,
    };
    try {
      await database.run(
        `INSERT INTO sessions (id, profile_id, started_at_ms, ended_at_ms)
         VALUES (?, ?, ?, NULL)`,
        [session.id, session.profileId, session.startedAtMs],
      );
    } catch (error) {
      if (await getActiveSession()) {
        throw new ActiveSessionError();
      }
      throw error;
    }
    return session;
  };

  const appendSamples = async (samples: readonly LocationSample[]) => {
    if (samples.length === 0) return;

    await database.transaction(async (transaction) => {
      for (const sample of samples) {
        const values: readonly SqlValue[] = [
          sample.id,
          sample.sessionId,
          sample.profileId,
          sample.capturedAtMs,
          sample.capturedAtIso,
          sample.latitude,
          sample.longitude,
          sample.altitudeM,
          sample.accuracyM,
          sample.speedMps,
          sample.intervalSincePreviousMs,
          sample.batteryLevel,
          sample.batteryState,
          sample.lowPowerMode === null ? null : Number(sample.lowPowerMode),
        ];
        await transaction.run(
          `INSERT OR IGNORE INTO location_samples (
             id, session_id, profile_id, captured_at_ms, captured_at_iso,
             latitude, longitude, altitude_m, accuracy_m, speed_mps,
             interval_since_previous_ms, battery_level, battery_state, low_power_mode
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          values,
        );
      }
    });
  };

  const finishSession = async (sessionId: string) => {
    await database.run(
      `UPDATE sessions SET ended_at_ms = ?
       WHERE id = ? AND ended_at_ms IS NULL`,
      [now(), sessionId],
    );
  };

  const listSamples = async (sessionId: string): Promise<LocationSample[]> => {
    const rows = await database.getAll<SampleRow>(
      `SELECT * FROM location_samples
       WHERE session_id = ? ORDER BY captured_at_ms ASC, id ASC`,
      [sessionId],
    );
    return rows.map(toSample);
  };

  const getLastSampleCapturedAtMs = async (
    sessionId: string,
  ): Promise<number | null> => {
    const row = await database.getFirst<{ captured_at_ms: number }>(
      `SELECT captured_at_ms FROM location_samples
       WHERE session_id = ? ORDER BY captured_at_ms DESC, id DESC LIMIT 1`,
      [sessionId],
    );
    return row?.captured_at_ms ?? null;
  };

  const deleteSession = async (sessionId: string) => {
    await database.run('DELETE FROM sessions WHERE id = ?', [sessionId]);
  };

  const recordDiagnostic = async (
    source: string,
    message: string,
    occurredAtMs = now(),
  ) => {
    await database.run(
      `INSERT INTO diagnostics (source, message, occurred_at_ms)
       VALUES (?, ?, ?)`,
      [source, message, occurredAtMs],
    );
  };

  const listDiagnostics = async (): Promise<Diagnostic[]> => {
    const rows = await database.getAll<{
      id: number;
      source: string;
      message: string;
      occurred_at_ms: number;
    }>('SELECT * FROM diagnostics ORDER BY occurred_at_ms ASC, id ASC');
    return rows.map((row) => ({
      id: row.id,
      source: row.source,
      message: row.message,
      occurredAtMs: row.occurred_at_ms,
    }));
  };

  return {
    initialize,
    createSession,
    appendSamples,
    finishSession,
    getActiveSession,
    getSession,
    getLatestSession,
    listSamples,
    getLastSampleCapturedAtMs,
    deleteSession,
    recordDiagnostic,
    listDiagnostics,
  };
}

let repositoryPromise: Promise<ReturnType<typeof createSessionRepository>> | null =
  null;

export async function getSessionRepository() {
  if (!repositoryPromise) {
    repositoryPromise = getDatabaseConnection().then(async (database) => {
      const repository = createSessionRepository(database);
      await repository.initialize();
      return repository;
    });
  }
  return repositoryPromise;
}

export async function createSession(profileId: TrackingProfileId) {
  return (await getSessionRepository()).createSession(profileId);
}

export async function appendSamples(samples: readonly LocationSample[]) {
  return (await getSessionRepository()).appendSamples(samples);
}

export async function finishSession(sessionId: string) {
  return (await getSessionRepository()).finishSession(sessionId);
}

export async function getActiveSession() {
  return (await getSessionRepository()).getActiveSession();
}

export async function getSession(sessionId: string) {
  return (await getSessionRepository()).getSession(sessionId);
}

export async function getLatestSession() {
  return (await getSessionRepository()).getLatestSession();
}

export async function listSamples(sessionId: string) {
  return (await getSessionRepository()).listSamples(sessionId);
}

export async function getLastSampleCapturedAtMs(sessionId: string) {
  return (await getSessionRepository()).getLastSampleCapturedAtMs(sessionId);
}

export async function deleteSession(sessionId: string) {
  return (await getSessionRepository()).deleteSession(sessionId);
}

export async function recordDiagnostic(source: string, message: string) {
  return (await getSessionRepository()).recordDiagnostic(source, message);
}

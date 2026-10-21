import BetterSqlite3 from 'better-sqlite3';

import type { LocationSample } from '../domain/types';
import type { DatabaseConnection, SqlValue } from './database';
import { ActiveSessionError, createSessionRepository } from './sessionRepository';

class TestDatabase implements DatabaseConnection {
  readonly native = new BetterSqlite3(':memory:');

  async exec(sql: string) {
    this.native.exec(sql);
  }

  async run(sql: string, params: readonly SqlValue[] = []) {
    this.native.prepare(sql).run(...params);
  }

  async getFirst<T>(sql: string, params: readonly SqlValue[] = []) {
    return (this.native.prepare(sql).get(...params) as T | undefined) ?? null;
  }

  async getAll<T>(sql: string, params: readonly SqlValue[] = []) {
    return this.native.prepare(sql).all(...params) as T[];
  }

  async transaction<T>(operation: (connection: DatabaseConnection) => Promise<T>) {
    this.native.exec('BEGIN');
    try {
      const result = await operation(this);
      this.native.exec('COMMIT');
      return result;
    } catch (error) {
      this.native.exec('ROLLBACK');
      throw error;
    }
  }
}

const sample = (
  id: string,
  sessionId: string,
  capturedAtMs: number,
): LocationSample => ({
  id,
  sessionId,
  profileId: 'frequent',
  capturedAtMs,
  capturedAtIso: new Date(capturedAtMs).toISOString(),
  latitude: -21.7877,
  longitude: -46.5614,
  altitudeM: null,
  accuracyM: 8,
  speedMps: null,
  intervalSincePreviousMs: null,
  batteryLevel: 0.8,
  batteryState: 1,
  lowPowerMode: false,
});

describe('sessionRepository', () => {
  const makeRepository = async () => {
    const database = new TestDatabase();
    const repository = createSessionRepository(database, {
      now: () => 1_792_521_000_000,
      createId: () => 'session-1',
    });
    await repository.initialize();
    return { database, repository };
  };

  it('allows only one unfinished session', async () => {
    const { repository } = await makeRepository();
    await repository.createSession('frequent');

    await expect(repository.createSession('balanced')).rejects.toBeInstanceOf(
      ActiveSessionError,
    );
  });

  it('recovers the active session after the repository is reopened', async () => {
    const { database, repository } = await makeRepository();
    const created = await repository.createSession('balanced');

    const reopened = createSessionRepository(database);
    await reopened.initialize();

    await expect(reopened.getActiveSession()).resolves.toEqual(created);
  });

  it('loads one session by id for export and returns null when absent', async () => {
    const { repository } = await makeRepository();
    const created = await repository.createSession('balanced');

    await expect(repository.getSession(created.id)).resolves.toEqual(created);
    await expect(repository.getSession('missing')).resolves.toBeNull();
  });

  it('loads the most recently started session after relaunch', async () => {
    const { repository } = await makeRepository();
    const created = await repository.createSession('balanced');
    await repository.finishSession(created.id);

    await expect(repository.getLatestSession()).resolves.toMatchObject({
      id: created.id,
      endedAtMs: 1_792_521_000_000,
    });
  });

  it('inserts a batch atomically and orders readings by capture time', async () => {
    const { repository } = await makeRepository();
    const session = await repository.createSession('frequent');

    await repository.appendSamples([
      sample('later', session.id, 1_792_521_010_000),
      sample('earlier', session.id, 1_792_521_005_000),
    ]);

    await expect(repository.listSamples(session.id)).resolves.toEqual([
      sample('earlier', session.id, 1_792_521_005_000),
      sample('later', session.id, 1_792_521_010_000),
    ]);
    await expect(repository.getLastSampleCapturedAtMs(session.id)).resolves.toBe(
      1_792_521_010_000,
    );
  });

  it('rolls back the entire batch when one reading violates integrity', async () => {
    const { repository } = await makeRepository();
    const session = await repository.createSession('frequent');

    await expect(
      repository.appendSamples([
        sample('valid', session.id, 1_792_521_005_000),
        sample('orphan', 'missing-session', 1_792_521_010_000),
      ]),
    ).rejects.toThrow();
    await expect(repository.listSamples(session.id)).resolves.toEqual([]);
  });

  it('finishes and explicitly deletes a session with its readings', async () => {
    const { repository } = await makeRepository();
    const session = await repository.createSession('frequent');
    await repository.appendSamples([sample('one', session.id, 1_792_521_005_000)]);

    await repository.finishSession(session.id);
    await expect(repository.getActiveSession()).resolves.toBeNull();

    await repository.deleteSession(session.id);
    await expect(repository.listSamples(session.id)).resolves.toEqual([]);
  });

  it('records background callback failures without throwing them away', async () => {
    const { repository } = await makeRepository();

    await repository.recordDiagnostic(
      'background-location',
      'Falha de teste',
      1_792_521_015_000,
    );

    await expect(repository.listDiagnostics()).resolves.toEqual([
      {
        id: 1,
        source: 'background-location',
        message: 'Falha de teste',
        occurredAtMs: 1_792_521_015_000,
      },
    ]);
  });
});

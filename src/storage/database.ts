import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

export type SqlValue = string | number | null | Uint8Array;

export interface DatabaseConnection {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly SqlValue[]): Promise<void>;
  getFirst<T>(sql: string, params?: readonly SqlValue[]): Promise<T | null>;
  getAll<T>(sql: string, params?: readonly SqlValue[]): Promise<T[]>;
  transaction<T>(
    operation: (connection: DatabaseConnection) => Promise<T>,
  ): Promise<T>;
}

class ExpoDatabaseConnection implements DatabaseConnection {
  constructor(private readonly database: SQLiteDatabase) {}

  async exec(sql: string) {
    await this.database.execAsync(sql);
  }

  async run(sql: string, params: readonly SqlValue[] = []) {
    await this.database.runAsync(sql, [...params]);
  }

  async getFirst<T>(sql: string, params: readonly SqlValue[] = []) {
    return this.database.getFirstAsync<T>(sql, [...params]);
  }

  async getAll<T>(sql: string, params: readonly SqlValue[] = []) {
    return this.database.getAllAsync<T>(sql, [...params]);
  }

  async transaction<T>(
    operation: (connection: DatabaseConnection) => Promise<T>,
  ): Promise<T> {
    let result: T | undefined;
    await this.database.withExclusiveTransactionAsync(async (transaction) => {
      result = await operation(new ExpoDatabaseConnection(transaction));
    });
    return result as T;
  }
}

let connectionPromise: Promise<DatabaseConnection> | null = null;

export function getDatabaseConnection(): Promise<DatabaseConnection> {
  if (!connectionPromise) {
    connectionPromise = openDatabaseAsync('background-location-study.db').then(
      (database) => new ExpoDatabaseConnection(database),
    );
  }
  return connectionPromise;
}

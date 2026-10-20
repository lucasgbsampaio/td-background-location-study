import * as Battery from 'expo-battery';
import type { LocationObject } from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { normalizeLocation, type BatterySnapshot } from '../domain/sample';
import type { LocationSample, Session } from '../domain/types';
import {
  appendSamples,
  getActiveSession,
  listSamples,
  recordDiagnostic,
} from '../storage/sessionRepository';
import { BACKGROUND_LOCATION_TASK } from './trackingService';

type TaskDelivery = {
  data?: { locations?: LocationObject[] };
  error?: { message?: string } | null;
};

type TaskHandler = (delivery: TaskDelivery) => Promise<void>;

type TaskManagerGateway = {
  isTaskDefined(taskName: string): boolean;
  defineTask(taskName: string, handler: TaskHandler): unknown;
};

export type BackgroundTaskDependencies = {
  getActiveSession(): Promise<Session | null>;
  listSamples(sessionId: string): Promise<LocationSample[]>;
  getPowerState(): Promise<BatterySnapshot>;
  appendSamples(samples: readonly LocationSample[]): Promise<void>;
  recordDiagnostic(source: string, message: string): Promise<void>;
};

const nativeDependencies: BackgroundTaskDependencies = {
  getActiveSession,
  listSamples,
  getPowerState: Battery.getPowerStateAsync,
  appendSamples,
  recordDiagnostic,
};

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export function createBackgroundTaskHandler(
  dependencies: BackgroundTaskDependencies,
): TaskHandler {
  return async ({ data, error }) => {
    if (error) {
      await dependencies.recordDiagnostic(
        'background-location',
        error.message ?? 'Erro de localização sem descrição.',
      );
      return;
    }

    const locations = data?.locations;
    if (!locations || locations.length === 0) return;

    try {
      const session = await dependencies.getActiveSession();
      if (!session) return;

      const [storedSamples, battery] = await Promise.all([
        dependencies.listSamples(session.id),
        dependencies.getPowerState(),
      ]);
      let previousCapturedAtMs =
        storedSamples.length > 0
          ? storedSamples[storedSamples.length - 1].capturedAtMs
          : undefined;

      const samples = [...locations]
        .sort((left, right) => left.timestamp - right.timestamp)
        .map((location) => {
          const sample = normalizeLocation(
            session.id,
            session.profileId,
            location,
            battery,
            previousCapturedAtMs,
          );
          previousCapturedAtMs = sample.capturedAtMs;
          return sample;
        });
      await dependencies.appendSamples(samples);
    } catch (taskError) {
      await dependencies.recordDiagnostic(
        'background-location',
        errorMessage(taskError),
      );
    }
  };
}

export function registerBackgroundLocationTask(
  taskManager: TaskManagerGateway,
  handler: TaskHandler,
) {
  if (!taskManager.isTaskDefined(BACKGROUND_LOCATION_TASK)) {
    taskManager.defineTask(BACKGROUND_LOCATION_TASK, handler);
  }
}

registerBackgroundLocationTask(
  TaskManager as unknown as TaskManagerGateway,
  createBackgroundTaskHandler(nativeDependencies),
);

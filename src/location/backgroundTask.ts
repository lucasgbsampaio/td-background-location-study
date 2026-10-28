import * as Battery from 'expo-battery';
import type { LocationObject } from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { normalizeLocation, type BatterySnapshot } from '../domain/sample';
import type { LocationSample, Session } from '../domain/types';
import {
  appendSamples,
  getActiveSession,
  getLastSampleCapturedAtMs,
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
  getLastSampleCapturedAtMs(sessionId: string): Promise<number | null>;
  getPowerState(): Promise<BatterySnapshot>;
  appendSamples(samples: readonly LocationSample[]): Promise<void>;
  recordDiagnostic(source: string, message: string): Promise<void>;
};

const nativeDependencies: BackgroundTaskDependencies = {
  getActiveSession,
  getLastSampleCapturedAtMs,
  getPowerState: Battery.getPowerStateAsync,
  appendSamples,
  recordDiagnostic,
};

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

async function safelyRecordDiagnostic(
  dependencies: BackgroundTaskDependencies,
  message: string,
): Promise<void> {
  try {
    await dependencies.recordDiagnostic('background-location', message);
  } catch {
    // Diagnostics are best-effort and must never interrupt sample persistence.
  }
}

export function createBackgroundTaskHandler(
  dependencies: BackgroundTaskDependencies,
): TaskHandler {
  return async ({ data, error }) => {
    if (error) {
      await safelyRecordDiagnostic(
        dependencies,
        error.message ?? 'Erro de localização sem descrição.',
      );
      return;
    }

    const locations = data?.locations;
    if (!locations || locations.length === 0) return;

    try {
      const session = await dependencies.getActiveSession();
      if (!session) return;

      const previous = await dependencies.getLastSampleCapturedAtMs(session.id);
      let previousCapturedAtMs = previous ?? undefined;
      let battery: BatterySnapshot | null = null;
      try {
        battery = await dependencies.getPowerState();
      } catch (batteryError) {
        await safelyRecordDiagnostic(
          dependencies,
          errorMessage(batteryError),
        );
      }

      const samples: LocationSample[] = [];
      for (const location of [...locations].sort(
        (left, right) => left.timestamp - right.timestamp,
      )) {
        if (location.timestamp < session.startedAtMs) continue;

        try {
          const sample = normalizeLocation(
            session.id,
            session.profileId,
            location,
            battery,
            previousCapturedAtMs,
          );
          previousCapturedAtMs = sample.capturedAtMs;
          samples.push(sample);
        } catch (locationError) {
          await safelyRecordDiagnostic(
            dependencies,
            errorMessage(locationError),
          );
        }
      }
      if (samples.length > 0) await dependencies.appendSamples(samples);
    } catch (taskError) {
      await safelyRecordDiagnostic(
        dependencies,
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

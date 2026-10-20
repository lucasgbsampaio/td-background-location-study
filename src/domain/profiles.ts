import { Accuracy } from 'expo-location';

import type { TrackingProfile } from './types';

// Parâmetros provisórios do piloto. O Android pode aplicar limites diferentes
// dos valores solicitados; os intervalos reais serão medidos e documentados.
export const TRACKING_PROFILES: readonly TrackingProfile[] = Object.freeze([
  Object.freeze({
    id: 'frequent',
    name: 'Frequente',
    description: 'Maior continuidade, com maior demanda de localização.',
    timeIntervalMs: 5_000,
    distanceIntervalM: 0,
    accuracy: Accuracy.High,
  }),
  Object.freeze({
    id: 'balanced',
    name: 'Moderado',
    description: 'Equilíbrio entre continuidade e uso de recursos.',
    timeIntervalMs: 15_000,
    distanceIntervalM: 10,
    accuracy: Accuracy.Balanced,
  }),
  Object.freeze({
    id: 'economical',
    name: 'Econômico',
    description: 'Menor frequência para reduzir solicitações ao sistema.',
    timeIntervalMs: 60_000,
    distanceIntervalM: 50,
    accuracy: Accuracy.Balanced,
  }),
]);

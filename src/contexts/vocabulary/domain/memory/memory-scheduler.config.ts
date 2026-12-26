// Changing any value needs a new id and a migration that inserts the new row
// into vocab_scheduler_configs, because states and logs refer to it by id.
export const MEMORY_SCHEDULER_CONFIG = {
  id: 'fsrs7-v1',
  libraryVersion: '6.0.1',
  settings: {
    version: 'FSRS-7',
    desiredRetention: 0.9,
    learningSteps: ['10m'],
    relearningSteps: ['10m'],
    enableShortTerm: true,
    allowModelOverride: false,
    graduatingInterval: 1,
    maximumInterval: 365,
    enableFuzz: true,
    weights: [
      0.1104, 2.2395, 3.9221, 11.7841, 6.1686, 0.6457, 3.6807, 1.9795, 0,
      1.3826, 0.7024, 0.5999, 0.8146, 0.6398, 1, 1.3207, 0.6707, 3.8668, 0.4416,
      0.0934, 1.8631, 0.6162, 1.0869, 0.1567, 0.0801, 0.2421, 0.9464, 0.1433,
      0.7145, 0, 0.5667, 0.3734, 0.5333, 0.3048,
    ],
  },
} as const;

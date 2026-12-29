import type { DatabaseSync } from 'node:sqlite';

export const SEED_VERSION = 3;

export interface SeedSummary {
  seeded: boolean;
  version: number;
  inserted: Record<string, number>;
}

export function seedDatabase(_db: DatabaseSync): SeedSummary {
  return { seeded: false, version: SEED_VERSION, inserted: {} };
}

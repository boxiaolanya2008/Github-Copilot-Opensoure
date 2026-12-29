export const MOCK_EPOCH = '2026-12-29T09:00:00.000Z';

const EPOCH_MS = Date.parse(MOCK_EPOCH);
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

export function hoursAgo(hours: number): string {
  return new Date(EPOCH_MS - hours * HOUR_MS).toISOString();
}

export function daysAgo(days: number, extraHours = 0): string {
  return new Date(EPOCH_MS - days * DAY_MS - extraHours * HOUR_MS).toISOString();
}

export function daysFromNow(days: number): string {
  return new Date(EPOCH_MS + days * DAY_MS).toISOString();
}

export function fnv1a(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function createSeededRandom(seed: string): () => number {
  let state = fnv1a(seed) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function between(random: () => number, min: number, max: number): number {
  return Math.floor(random() * (max - min + 1)) + min;
}

export function titleCaseSlug(slug: string): string {
  return slug
    .split('-')
    .map((part) => (part.length === 0 ? part : part[0].toUpperCase() + part.slice(1)))
    .join(' ');
}

export function avatarUrl(login: string): string {
  return `https://avatars.githubusercontent.com/${login}`;
}

export function commitSha(seed: string): string {
  const first = fnv1a(`${seed}:a`).toString(16).padStart(8, '0');
  const second = fnv1a(`${seed}:b`).toString(16).padStart(8, '0');
  const third = fnv1a(`${seed}:c`).toString(16).padStart(8, '0');
  return `${first}${second}${third}`.slice(0, 40);
}

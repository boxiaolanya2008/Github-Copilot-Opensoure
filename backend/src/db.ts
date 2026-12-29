import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DB_PATH = resolve(here, '../data/app.db');

export function openDatabase(path = process.env.DB_PATH || DEFAULT_DB_PATH): DatabaseSync {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(`CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT)`);
  db.exec(`CREATE TABLE IF NOT EXISTS records (collection TEXT, id TEXT, data TEXT, updated_at TEXT, PRIMARY KEY (collection, id))`);
  db.exec(`CREATE INDEX IF NOT EXISTS records_collection_idx ON records (collection)`);
  return db;
}

export function readKv<T>(db: DatabaseSync, key: string, fallback: T): T {
  const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(key) as { value: string } | undefined;
  if (!row) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return fallback;
  }
}

export function writeKv(db: DatabaseSync, key: string, value: unknown): void {
  db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify(value));
}

export function deleteKv(db: DatabaseSync, key: string): boolean {
  const result = db.prepare('DELETE FROM kv WHERE key = ?').run(key);
  return Number(result.changes) > 0;
}

export function listRecords<T = unknown>(db: DatabaseSync, collection: string): T[] {
  const rows = db.prepare('SELECT data FROM records WHERE collection = ? ORDER BY updated_at ASC, id ASC').all(collection) as Array<{ data: string }>;
  const items: T[] = [];
  for (const row of rows) {
    try {
      items.push(JSON.parse(row.data) as T);
    } catch {
      // Skip rows corrupted outside the JSON writer.
    }
  }
  return items;
}

export function getRecord<T = unknown>(db: DatabaseSync, collection: string, id: string): T | undefined {
  const row = db.prepare('SELECT data FROM records WHERE collection = ? AND id = ?').get(collection, id) as { data: string } | undefined;
  if (!row) return undefined;
  try {
    return JSON.parse(row.data) as T;
  } catch {
    return undefined;
  }
}

export function upsertRecord<T = unknown>(db: DatabaseSync, collection: string, id: string, data: T): void {
  db.prepare(
    `INSERT INTO records (collection, id, data, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
  ).run(collection, id, JSON.stringify(data), new Date().toISOString());
}

export function deleteRecord(db: DatabaseSync, collection: string, id: string): boolean {
  const result = db.prepare('DELETE FROM records WHERE collection = ? AND id = ?').run(collection, id);
  return Number(result.changes) > 0;
}

export function countRecords(db: DatabaseSync, collection: string): number {
  const row = db.prepare('SELECT COUNT(*) AS count FROM records WHERE collection = ?').get(collection) as { count: number } | undefined;
  return row ? Number(row.count) : 0;
}

export function listCollections(db: DatabaseSync): string[] {
  const rows = db.prepare('SELECT DISTINCT collection FROM records ORDER BY collection ASC').all() as Array<{ collection: string }>;
  return rows.map((row) => row.collection);
}

import type { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DB_PATH = resolve(here, '../data/app.db');

export type DbRow = Record<string, unknown>;
export type StorageEngine = 'sqlite' | 'memory';

export const SCHEMA_VERSION = 2;

interface Migration {
  version: number;
  name: string;
  statements: string[];
}

const BASE_SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`,
  `CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, login TEXT, name TEXT, host TEXT, avatar_url TEXT, is_default INTEGER DEFAULT 0, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS repositories (id TEXT PRIMARY KEY, owner TEXT, name TEXT, description TEXT, private INTEGER DEFAULT 0, default_branch TEXT, language TEXT, stars INTEGER DEFAULT 0, updated_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, title TEXT, model TEXT, status TEXT, workspace_id TEXT, repo_id TEXT, created_at TEXT, updated_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, session_id TEXT, role TEXT, content TEXT, kind TEXT, tool_name TEXT, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS workspaces (id TEXT PRIMARY KEY, repo_id TEXT, name TEXT, branch TEXT, path TEXT, status TEXT, layout TEXT, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS terminals (id TEXT PRIMARY KEY, workspace_id TEXT, cwd TEXT, cols INTEGER, rows INTEGER, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS pull_requests (id TEXT PRIMARY KEY, repo_id TEXT, number INTEGER, title TEXT, body TEXT, author TEXT, state TEXT, draft INTEGER DEFAULT 0, head_ref TEXT, base_ref TEXT, additions INTEGER DEFAULT 0, deletions INTEGER DEFAULT 0, created_at TEXT, updated_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS pr_checks (id TEXT PRIMARY KEY, pr_id TEXT, name TEXT, status TEXT)`,
  `CREATE TABLE IF NOT EXISTS pr_comments (id TEXT PRIMARY KEY, pr_id TEXT, path TEXT, line INTEGER, author TEXT, body TEXT, resolved INTEGER DEFAULT 0, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS issues (id TEXT PRIMARY KEY, repo_id TEXT, number INTEGER, title TEXT, body TEXT, author TEXT, state TEXT, labels TEXT, assignees TEXT, created_at TEXT, updated_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS work_items (id TEXT PRIMARY KEY, kind TEXT, title TEXT, subtitle TEXT, repo_id TEXT, status TEXT, priority TEXT, due_at TEXT, updated_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS spaces (id TEXT PRIMARY KEY, name TEXT, layout TEXT, widgets TEXT)`,
  `CREATE TABLE IF NOT EXISTS canvases (id TEXT PRIMARY KEY, space_id TEXT, kind TEXT, title TEXT, state TEXT)`,
  `CREATE TABLE IF NOT EXISTS extensions (id TEXT PRIMARY KEY, slug TEXT, name TEXT, description TEXT, publisher TEXT, kind TEXT, installed INTEGER DEFAULT 0, enabled INTEGER DEFAULT 1, config TEXT)`,
  `CREATE TABLE IF NOT EXISTS workflows (id TEXT PRIMARY KEY, name TEXT, description TEXT, trigger TEXT, steps TEXT, enabled INTEGER DEFAULT 1, last_run_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS workflow_runs (id TEXT PRIMARY KEY, workflow_id TEXT, status TEXT, started_at TEXT, finished_at TEXT, log TEXT)`,
  `CREATE TABLE IF NOT EXISTS cloud_projects (id TEXT PRIMARY KEY, repo TEXT, agent TEXT, goals TEXT, settings TEXT)`,
  `CREATE TABLE IF NOT EXISTS notifications (id TEXT PRIMARY KEY, kind TEXT, title TEXT, body TEXT, read INTEGER DEFAULT 0, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS inbox_items (id TEXT PRIMARY KEY, kind TEXT, title TEXT, source TEXT, read INTEGER DEFAULT 0, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS flags (key TEXT PRIMARY KEY, value TEXT, rollout INTEGER DEFAULT 100)`,
  `CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, props TEXT, created_at TEXT)`,
];

const MIGRATIONS: Migration[] = [
  { version: 1, name: 'baseline-schema', statements: BASE_SCHEMA_STATEMENTS },
  {
    version: 2,
    name: 'query-indexes',
    statements: [
      `CREATE INDEX IF NOT EXISTS idx_messages_session ON messages (session_id, created_at)`,
      `CREATE INDEX IF NOT EXISTS idx_sessions_updated ON sessions (updated_at)`,
      `CREATE INDEX IF NOT EXISTS idx_workspaces_repo ON workspaces (repo_id)`,
      `CREATE INDEX IF NOT EXISTS idx_pr_comments_pr ON pr_comments (pr_id)`,
      `CREATE INDEX IF NOT EXISTS idx_work_items_status ON work_items (status)`,
      `CREATE INDEX IF NOT EXISTS idx_inbox_read ON inbox_items (read)`,
      `CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications (read)`,
      `CREATE INDEX IF NOT EXISTS idx_workflow_runs_workflow ON workflow_runs (workflow_id)`,
      `CREATE INDEX IF NOT EXISTS idx_events_created ON events (created_at)`,
    ],
  },
];

type SqliteConstructor = new (location: string) => DatabaseSync;

function loadSqliteConstructor(): SqliteConstructor | null {
  try {
    const require = createRequire(import.meta.url);
    const mod = require('node:sqlite') as { DatabaseSync?: SqliteConstructor };
    return typeof mod.DatabaseSync === 'function' ? mod.DatabaseSync : null;
  } catch {
    return null;
  }
}

interface MemoryTable {
  columns: string[];
  rows: DbRow[];
}

type BoundParams = unknown[];

function normalizeSql(sql: string): string {
  return sql.replace(/--[^\n]*/g, ' ').replace(/\s+/g, ' ').trim();
}

function splitTopLevel(input: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  let quote: string | null = null;
  for (const char of input) {
    if (quote) {
      current += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      current += char;
      continue;
    }
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
    if (char === separator && depth === 0) {
      parts.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function unquoteSqlLiteral(token: string): unknown {
  const trimmed = token.trim();
  if (trimmed === '?' || /^\?\d+$/.test(trimmed)) return Symbol.for('placeholder');
  if (/^null$/i.test(trimmed)) return null;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) return trimmed.slice(1, -1).replace(/''/g, "'");
  return trimmed;
}

interface Condition {
  column: string;
  operator: '=' | '!=' | 'IS NULL' | 'IS NOT NULL' | '>' | '<' | '>=' | '<=';
  literal: unknown;
}

function columnName(expression: string): string {
  const withoutAlias = expression.split(/\s+AS\s+/i)[0].trim();
  const lastDot = withoutAlias.lastIndexOf('.');
  return (lastDot >= 0 ? withoutAlias.slice(lastDot + 1) : withoutAlias).replace(/["`]/g, '');
}

function parseConditions(clause: string): Condition[] {
  const conditions: Condition[] = [];
  for (const part of clause.split(/\s+AND\s+/i)) {
    const match = /^([\w."`]+)\s*(>=|<=|!=|<>|=|>|<)\s*(.+)$/.exec(part.trim());
    if (match) {
      const operator = match[2] === '<>' ? '!=' : (match[2] as Condition['operator']);
      conditions.push({ column: columnName(match[1]), operator, literal: unquoteSqlLiteral(match[3]) });
      continue;
    }
    const nullMatch = /^([\w."`]+)\s+IS\s+(NOT\s+)?NULL$/i.exec(part.trim());
    if (nullMatch) {
      conditions.push({
        column: columnName(nullMatch[1]),
        operator: nullMatch[2] ? 'IS NOT NULL' : 'IS NULL',
        literal: null,
      });
      continue;
    }
    conditions.push({ column: '', operator: 'IS NOT NULL', literal: Symbol.for('always-true') });
  }
  return conditions;
}

function resolveLiteral(literal: unknown, params: BoundParams, cursor: { index: number }): unknown {
  if (literal === Symbol.for('placeholder')) {
    const value = params[cursor.index];
    cursor.index += 1;
    return value;
  }
  return literal;
}

function matchesConditions(row: DbRow, conditions: Condition[], params: BoundParams, cursor: { index: number }): boolean {
  for (const condition of conditions) {
    const expected = resolveLiteral(condition.literal, params, cursor);
    if (!condition.column) continue;
    const actual = row[condition.column];
    switch (condition.operator) {
      case '=':
        if (actual !== expected) return false;
        break;
      case '!=':
        if (actual === expected) return false;
        break;
      case 'IS NULL':
        if (actual !== null && actual !== undefined) return false;
        break;
      case 'IS NOT NULL':
        if (actual === null || actual === undefined) return false;
        break;
      case '>':
        if (!(Number(actual) > Number(expected))) return false;
        break;
      case '<':
        if (!(Number(actual) < Number(expected))) return false;
        break;
      case '>=':
        if (!(Number(actual) >= Number(expected))) return false;
        break;
      case '<=':
        if (!(Number(actual) <= Number(expected))) return false;
        break;
    }
  }
  return true;
}

function countPlaceholders(fragment: string): number {
  return (fragment.match(/\?/g) ?? []).length;
}

class MemoryStatement {
  constructor(
    private readonly database: MemoryDatabase,
    private readonly sql: string,
  ) {}

  all(...params: BoundParams): DbRow[] {
    return this.database.select(this.sql, params);
  }

  get(...params: BoundParams): DbRow | undefined {
    return this.all(...params)[0];
  }

  run(...params: BoundParams): { changes: number; lastInsertRowid: number } {
    return this.database.mutate(this.sql, params);
  }
}

/**
 * Last-resort storage used only when the `node:sqlite` builtin cannot be loaded.
 * It supports the statement subset the backend commands rely on: CREATE TABLE /
 * INDEX, INSERT [OR IGNORE|REPLACE], simple SELECT with WHERE/ORDER BY/LIMIT,
 * UPDATE and DELETE. Complex SQL (subqueries, joins) is not supported here.
 */
export class MemoryDatabase {
  private readonly tables = new Map<string, MemoryTable>();
  private lastInsertRowid = 0;

  private table(name: string): MemoryTable {
    const key = name.toLowerCase();
    const existing = this.tables.get(key);
    if (!existing) {
      const created: MemoryTable = { columns: [], rows: [] };
      this.tables.set(key, created);
      return created;
    }
    return existing;
  }

  exec(sql: string): void {
    for (const statement of sql.split(';')) {
      const normalized = normalizeSql(statement);
      if (!normalized) continue;
      if (/^(PRAGMA|BEGIN|COMMIT|ROLLBACK|CREATE\s+(UNIQUE\s+)?INDEX)/i.test(normalized)) continue;
      const createMatch = /^CREATE\s+TABLE\s+(IF\s+NOT\s+EXISTS\s+)?([\w"]+)\s*\(([\s\S]+)\)$/i.exec(normalized);
      if (createMatch) {
        const name = createMatch[2].replace(/"/g, '').toLowerCase();
        if (this.tables.has(name)) continue;
        const columns = splitTopLevel(createMatch[3], ',')
          .map((definition) => definition.trim().split(/\s+/)[0].replace(/["`]/g, ''))
          .filter((column) => column && !/^(PRIMARY|UNIQUE|CHECK|FOREIGN|CONSTRAINT)$/i.test(column));
        this.tables.set(name, { columns, rows: [] });
        continue;
      }
      this.mutate(normalized, []);
    }
  }

  prepare(sql: string): MemoryStatement {
    return new MemoryStatement(this, normalizeSql(sql));
  }

  close(): void {
    this.tables.clear();
  }

  select(sql: string, params: BoundParams): DbRow[] {
    const match = /^SELECT\s+([\s\S]+?)\s+FROM\s+([\w"]+)(?:\s+(?:AS\s+)?(\w+))?(?:\s+WHERE\s+([\s\S]*?))?(?:\s+ORDER\s+BY\s+([\s\S]*?))?(?:\s+LIMIT\s+(\d+))?(?:\s+OFFSET\s+(\d+))?$/i.exec(
      sql,
    );
    if (!match) throw new Error(`[db] memory fallback cannot execute: ${sql}`);
    const selectList = match[1].trim();
    const table = this.table(match[2]);
    const whereClause = match[4]?.trim();
    const orderClause = match[5]?.trim();
    const limit = match[6] ? Number(match[6]) : undefined;
    const offset = match[7] ? Number(match[7]) : 0;

    const cursor = { index: 0 };
    const conditions = whereClause ? parseConditions(whereClause) : [];
    const rows = table.rows.filter((row) => {
      const localCursor = { index: cursor.index };
      const matched = matchesConditions(row, conditions, params, localCursor);
      return matched;
    });

    const orderParts = orderClause
      ? orderClause.split(',').map((part) => {
          const [column, direction] = part.trim().split(/\s+/);
          return { column: columnName(column), descending: (direction ?? 'ASC').toUpperCase() === 'DESC' };
        })
      : [];
    if (orderParts.length > 0) {
      rows.sort((left, right) => {
        for (const part of orderParts) {
          const a = left[part.column];
          const b = right[part.column];
          if (a === b) continue;
          const factor = part.descending ? -1 : 1;
          if (a === null || a === undefined) return -factor;
          if (b === null || b === undefined) return factor;
          if (typeof a === 'number' && typeof b === 'number') return (a - b) * factor;
          return String(a).localeCompare(String(b)) * factor;
        }
        return 0;
      });
    }

    const countMatch = /^COUNT\(\*\)\s+(?:AS\s+)?(\w+)$/i.exec(selectList);
    if (countMatch) return [{ [countMatch[1]]: rows.length }];

    const projections = selectList === '*' ? null : splitTopLevel(selectList, ',');
    const sliced = rows.slice(offset, limit === undefined ? undefined : offset + limit);
    return sliced.map((row) => {
      if (!projections) return { ...row };
      const projected: DbRow = {};
      for (const projection of projections) {
        if (/\(/.test(projection)) {
          const alias = /\s+AS\s+(\w+)$/i.exec(projection)?.[1] ?? projection;
          projected[alias] = null;
          continue;
        }
        const alias = /\s+AS\s+(\w+)$/i.exec(projection)?.[1];
        const column = columnName(projection);
        projected[alias ?? column] = row[column] ?? null;
      }
      return projected;
    });
  }

  mutate(sql: string, params: BoundParams): { changes: number; lastInsertRowid: number } {
    const insertMatch = /^INSERT\s+(OR\s+(IGNORE|REPLACE)\s+)?INTO\s+([\w"]+)\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)/i.exec(sql);
    if (insertMatch) {
      const mode = insertMatch[2]?.toUpperCase();
      const table = this.table(insertMatch[3]);
      const columns = insertMatch[4].split(',').map((column) => column.trim().replace(/["`]/g, ''));
      const valueTokens = splitTopLevel(insertMatch[5], ',');
      if (columns.length !== valueTokens.length) throw new Error(`[db] column/value count mismatch: ${sql}`);
      for (const column of columns) if (!table.columns.includes(column)) table.columns.push(column);
      const row: DbRow = {};
      columns.forEach((column, index) => {
        row[column] = unquoteSqlLiteral(valueTokens[index]);
      });
      const cursor = { index: 0 };
      columns.forEach((column) => {
        row[column] = resolveLiteral(row[column], params, cursor);
      });
      const primaryColumn = table.columns[0];
      const existingIndex = table.rows.findIndex((candidate) => candidate[primaryColumn] === row[primaryColumn]);
      if (existingIndex >= 0 && mode === 'IGNORE') return { changes: 0, lastInsertRowid: this.lastInsertRowid };
      if (existingIndex >= 0 && mode === 'REPLACE') {
        table.rows[existingIndex] = row;
        return { changes: 1, lastInsertRowid: this.lastInsertRowid };
      }
      table.rows.push(row);
      this.lastInsertRowid += 1;
      return { changes: 1, lastInsertRowid: this.lastInsertRowid };
    }

    const updateMatch = /^UPDATE\s+([\w"]+)\s+SET\s+([\s\S]+?)(?:\s+WHERE\s+([\s\S]+))?$/i.exec(sql);
    if (updateMatch) {
      const table = this.table(updateMatch[1]);
      const assignments = splitTopLevel(updateMatch[2], ',').map((assignment) => {
        const [column, ...rest] = assignment.split('=');
        return { column: columnName(column), literal: unquoteSqlLiteral(rest.join('=')) };
      });
      const conditions = updateMatch[3] ? parseConditions(updateMatch[3].trim()) : [];
      let changes = 0;
      const assignmentCursor = { index: 0 };
      const resolvedAssignments = assignments.map((assignment) => ({
        column: assignment.column,
        value: resolveLiteral(assignment.literal, params, assignmentCursor),
      }));
      const whereCursor = { index: assignmentCursor.index };
      for (const row of table.rows) {
        if (!matchesConditions(row, conditions, params, whereCursor)) continue;
        for (const assignment of resolvedAssignments) row[assignment.column] = assignment.value;
        changes += 1;
      }
      return { changes, lastInsertRowid: this.lastInsertRowid };
    }

    const deleteMatch = /^DELETE\s+FROM\s+([\w"]+)(?:\s+WHERE\s+([\s\S]+))?$/i.exec(sql);
    if (deleteMatch) {
      const table = this.table(deleteMatch[1]);
      const conditions = deleteMatch[2] ? parseConditions(deleteMatch[2].trim()) : [];
      const cursor = { index: 0 };
      const remaining = table.rows.filter((row) => !matchesConditions(row, conditions, params, cursor));
      const changes = table.rows.length - remaining.length;
      table.rows = remaining;
      return { changes, lastInsertRowid: this.lastInsertRowid };
    }

    throw new Error(`[db] memory fallback cannot execute: ${sql}`);
  }
}

export function parseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || raw.length === 0) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function stringifyJson(value: unknown): string {
  return JSON.stringify(value ?? null);
}

export function getMeta(db: DatabaseSync, key: string): string | null {
  const row = db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as { value: string | null } | undefined;
  return row?.value ?? null;
}

export function setMeta(db: DatabaseSync, key: string, value: string): void {
  db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run(key, value);
}

export function withTransaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec('BEGIN');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // The transaction may already be closed by SQLite on a fatal error.
    }
    throw error;
  }
}

const TABLE_NAME_PATTERN = /^[a-z_][a-z0-9_]*$/;

export function countRows(db: DatabaseSync, table: string): number {
  if (!TABLE_NAME_PATTERN.test(table)) throw new Error(`Invalid table name: ${table}`);
  const row = db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number } | undefined;
  return Number(row?.n ?? 0);
}

export function tableIsEmpty(db: DatabaseSync, table: string): boolean {
  return countRows(db, table) === 0;
}

function applyMigrations(db: DatabaseSync, engine: StorageEngine): void {
  db.exec(`CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)`);
  const recorded = parseJson<number>(getMeta(db, 'schema_version'), 0);
  const pending = MIGRATIONS.filter((migration) => migration.version > recorded).sort(
    (left, right) => left.version - right.version,
  );
  for (const migration of pending) {
    withTransaction(db, () => {
      for (const statement of migration.statements) db.exec(statement);
      setMeta(db, 'schema_version', String(migration.version));
      setMeta(db, `migration.${migration.version}`, `${migration.name}@${new Date().toISOString()}`);
    });
  }
  setMeta(db, 'storage_engine', engine);
}

export interface DatabaseInfo {
  engine: StorageEngine;
  schemaVersion: number;
  tables: string[];
}

export function getDatabaseInfo(db: DatabaseSync): DatabaseInfo {
  const engine = parseJson<StorageEngine | null>(getMeta(db, 'storage_engine'), null) ?? 'sqlite';
  const schemaVersion = parseJson<number>(getMeta(db, 'schema_version'), SCHEMA_VERSION);
  let tables: string[] = [];
  try {
    const rows = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all() as Array<{ name: string }>;
    tables = rows.map((row) => row.name).filter((name) => !name.startsWith('sqlite_'));
  } catch {
    tables = [];
  }
  return { engine, schemaVersion, tables };
}

export function openDatabase(path = process.env.DB_PATH || DEFAULT_DB_PATH): DatabaseSync {
  const Sqlite = loadSqliteConstructor();
  if (!Sqlite) {
    const memory = new MemoryDatabase();
    const database = memory as unknown as DatabaseSync;
    applyMigrations(database, 'memory');
    setMeta(database, 'storage_path', ':memory:');
    return database;
  }
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true });
  }
  const db = new Sqlite(path);
  try {
    db.exec('PRAGMA journal_mode = WAL;');
  } catch {
    // WAL is unavailable on some filesystems; the default journal still works.
  }
  applyMigrations(db, 'sqlite');
  setMeta(db, 'storage_path', path);
  return db;
}

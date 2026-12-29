import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { readKv, writeKv } from '../db';
import type { CommandRegistry } from '../registry';

const INSTANCE_ID_KEY = 'core:instance_id';

const APP_NAME = 'GitHub Copilot';
const APP_VERSION = '0.2.0';
const PROTOCOL_VERSION = 1;
const PROCESS_STARTED_AT = new Date().toISOString();

export interface CoreCommandDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
  port?: number;
  token?: string;
}

function ensureInstanceId(db: DatabaseSync): string {
  const existing = readKv<string | null>(db, INSTANCE_ID_KEY, null);
  if (typeof existing === 'string' && existing.length > 0) return existing;
  const created = randomUUID();
  writeKv(db, INSTANCE_ID_KEY, created);
  return created;
}

export function registerCommands(registry: CommandRegistry, deps: CoreCommandDeps): void {
  const { db } = deps;

  registry.register('ping', () => ({
    pong: true,
    ts: Date.now(),
    instance_id: ensureInstanceId(db),
  }));

  registry.register('version', () => ({
    name: APP_NAME,
    version: APP_VERSION,
    protocol_version: PROTOCOL_VERSION,
    node: process.version,
    started_at: PROCESS_STARTED_AT,
  }));

  registry.register('get_server_info', () => ({
    instance_id: ensureInstanceId(db),
    name: APP_NAME,
    version: APP_VERSION,
    protocol_version: PROTOCOL_VERSION,
    started_at: PROCESS_STARTED_AT,
    methods: registry.list(),
  }));

  registry.register('get_websocket_info', () => {
    const port = deps.port ?? Number(process.env.PORT || 7801);
    const token = deps.token ?? process.env.WS_TOKEN ?? '';
    return { port, token, renderer_token: token };
  });
}

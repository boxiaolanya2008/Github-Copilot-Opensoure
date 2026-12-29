import { readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DEFAULT_WS_PORT, DEFAULT_WS_TOKEN } from '@copilot-rebuild/shared';
import { openDatabase, DEFAULT_DB_PATH, getDatabaseInfo } from './db';
import { CommandRegistry, type RegisterCommandsFn } from './registry';
import { EventBus } from './events';
import { startServer } from './server';
import { seedDatabase } from './seed';

const here = dirname(fileURLToPath(import.meta.url));

export interface BackendRuntime {
  port: number;
  close: () => Promise<void>;
}

function resolvePort(raw: string | undefined): number {
  if (!raw) return DEFAULT_WS_PORT;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    console.warn(`[backend] ignoring invalid PORT=${raw}; using ${DEFAULT_WS_PORT}`);
    return DEFAULT_WS_PORT;
  }
  return parsed;
}

async function loadCommandModules(registry: CommandRegistry, deps: unknown): Promise<void> {
  const dir = resolve(here, 'commands');
  let entries: string[] = [];
  try {
    entries = readdirSync(dir)
      .filter((name) => name.endsWith('.ts') && !name.endsWith('.d.ts'))
      .sort();
  } catch {
    return;
  }
  for (const file of entries) {
    const mod = await import(pathToFileURL(resolve(dir, file)).href);
    const register = (mod.registerCommands ?? mod.default) as RegisterCommandsFn | undefined;
    if (typeof register === 'function') register(registry, deps);
    else console.warn(`[backend] ${file} does not export registerCommands`);
  }
}

export async function bootstrap(): Promise<BackendRuntime> {
  const port = resolvePort(process.env.PORT);
  const token = process.env.WS_TOKEN || DEFAULT_WS_TOKEN;
  const dbPath = process.env.DB_PATH || DEFAULT_DB_PATH;
  const db = openDatabase(dbPath);
  const info = getDatabaseInfo(db);
  seedDatabase(db);
  const bus = new EventBus();
  const registry = new CommandRegistry();
  await loadCommandModules(registry, { db, bus });
  const server = await startServer({ port, token, registry, bus });
  console.log(
    `[backend] ws://127.0.0.1:${server.port}/ws token=${token} storage=${info.engine} schema=v${info.schemaVersion} db=${dbPath} methods=${registry.list().length}`,
  );

  let closed = false;
  const close = async (): Promise<void> => {
    if (closed) return;
    closed = true;
    await server.close();
    try {
      db.close();
    } catch {
      // Closing an already-closed SQLite handle is harmless during shutdown.
    }
  };
  return { port: server.port, close };
}

const isMainModule = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  bootstrap()
    .then((runtime) => {
      const shutdown = (signal: string): void => {
        console.log(`[backend] received ${signal}, shutting down`);
        runtime
          .close()
          .then(() => process.exit(0))
          .catch((error) => {
            console.error('[backend] shutdown failed', error);
            process.exit(1);
          });
      };
      process.once('SIGINT', () => shutdown('SIGINT'));
      process.once('SIGTERM', () => shutdown('SIGTERM'));
    })
    .catch((err) => {
      console.error('[backend] failed to start', err);
      process.exit(1);
    });
}

import './env';
import { readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DEFAULT_WS_PORT, DEFAULT_WS_TOKEN } from '@copilot-rebuild/shared';
import { openDatabase, DEFAULT_DB_PATH } from './db';
import { CommandRegistry } from './registry';
import { seedDatabase } from './seed';
import { startServer } from './server';

const here = dirname(fileURLToPath(import.meta.url));

export type CommandDeps = {
  db: ReturnType<typeof openDatabase>;
  broadcast: (payload: unknown) => void;
  connectionCount: () => number;
  port: number;
  token: string;
};
export type RegisterFn = (registry: CommandRegistry, deps: CommandDeps) => void;

async function loadCommands(registry: CommandRegistry, deps: CommandDeps): Promise<string[]> {
  const dir = resolve(here, 'commands');
  let files: string[] = [];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts')).sort();
  } catch {
    return [];
  }
  const loaded: string[] = [];
  for (const file of files) {
    let mod: { registerCommands?: RegisterFn; default?: RegisterFn };
    try {
      mod = await import(pathToFileURL(resolve(dir, file)).href);
    } catch (err) {
      console.error(`[backend] failed to load command module ${file}`, err);
      continue;
    }
    const register = mod.registerCommands ?? mod.default;
    if (typeof register !== 'function') continue;
    try {
      register(registry, deps);
      loaded.push(file);
    } catch (err) {
      console.error(`[backend] failed to register commands from ${file}`, err);
    }
  }
  return loaded;
}

export interface RunningBackend {
  port: number;
  close: () => Promise<void>;
}

export async function bootstrap(): Promise<RunningBackend> {
  const port = Number(process.env.PORT || DEFAULT_WS_PORT);
  const token = process.env.WS_TOKEN || DEFAULT_WS_TOKEN;
  const dbPath = process.env.DB_PATH || DEFAULT_DB_PATH;
  const db = openDatabase(dbPath);
  const seed = seedDatabase(db);
  const registry = new CommandRegistry();
  const server = await startServer({ port, token, registry });
  const loadedModules = await loadCommands(registry, {
    db,
    broadcast: (payload) => server.broadcast(payload),
    connectionCount: () => server.connectionCount(),
    port: server.port,
    token,
  });
  console.log(`[backend] ws://127.0.0.1:${server.port}?token=${token} db=${dbPath} modules=${loadedModules.length} methods=${registry.list().length}`);
  if (seed.seeded) {
    const collections = Object.entries(seed.inserted).map(([name, count]) => `${name}:${count}`).join(',');
    console.log(`[backend] seeded v${seed.version} ${collections}`);
  }

  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    await server.close();
    try {
      db.close();
    } catch {
      // Database closes lazily if a statement is still active during shutdown.
    }
  };

  return { port: server.port, close };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  bootstrap()
    .then((backend) => {
      const shutdown = (signal: string) => {
        console.log(`[backend] ${signal} received, shutting down`);
        backend.close().finally(() => process.exit(0));
      };
      process.once('SIGINT', () => shutdown('SIGINT'));
      process.once('SIGTERM', () => shutdown('SIGTERM'));
    })
    .catch((err) => {
      console.error('[backend] failed to start', err);
      process.exit(1);
    });
}

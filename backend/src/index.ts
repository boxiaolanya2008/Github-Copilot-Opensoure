import { readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DEFAULT_WS_PORT, DEFAULT_WS_TOKEN } from '@copilot-rebuild/shared';
import { openDatabase, DEFAULT_DB_PATH } from './db';
import { CommandRegistry } from './registry';
import { startServer } from './server';

const here = dirname(fileURLToPath(import.meta.url));

export type RegisterFn = (registry: CommandRegistry, deps: { db: ReturnType<typeof openDatabase>; broadcast: (payload: unknown) => void }) => void;

async function loadCommands(registry: CommandRegistry, deps: { db: ReturnType<typeof openDatabase>; broadcast: (payload: unknown) => void }): Promise<void> {
  const dir = resolve(here, 'commands');
  let files: string[] = [];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts'));
  } catch {
    return;
  }
  for (const file of files) {
    const mod = await import(pathToFileURL(resolve(dir, file)).href);
    const register = (mod.registerCommands ?? mod.default) as RegisterFn | undefined;
    if (typeof register === 'function') register(registry, deps);
  }
}

export async function bootstrap(): Promise<{ port: number; close: () => Promise<void> }> {
  const port = Number(process.env.PORT || DEFAULT_WS_PORT);
  const token = process.env.WS_TOKEN || DEFAULT_WS_TOKEN;
  const db = openDatabase(process.env.DB_PATH || DEFAULT_DB_PATH);
  const registry = new CommandRegistry();
  const server = await startServer({ port, token, registry });
  await loadCommands(registry, { db, broadcast: (payload) => server.broadcast(payload) });
  console.log(`[backend] ws://127.0.0.1:${server.port}?token=${token} methods=${registry.list().length}`);
  return { port: server.port, close: server.close };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  bootstrap().catch((err) => {
    console.error('[backend] failed to start', err);
    process.exit(1);
  });
}

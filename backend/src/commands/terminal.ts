import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { basename, isAbsolute, join, resolve } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import type { DatabaseSync } from 'node:sqlite';
import type { CommandRegistry } from '../registry';
import {
  TERMINAL_ALIAS_RPC,
  TERMINAL_BUFFER_LIMIT,
  TERMINAL_EVENTS,
  TERMINAL_MAX_EXITED_SESSIONS,
  TERMINAL_RPC,
  clampTerminalCols,
  clampTerminalRows,
  type TerminalExitEvent,
  type TerminalKillResult,
  type TerminalListResult,
  type TerminalOutputEvent,
  type TerminalOutputStream,
  type TerminalResizeResult,
  type TerminalSessionSnapshot,
  type TerminalSpawnResult,
  type TerminalSubscribeResult,
} from '../../../shared/src/domain/terminal';

const WORKSPACE_COLLECTION = 'workspaces';

interface ShellPlan {
  command: string;
  args: string[];
  label: string;
}

interface ShellSession {
  ptyId: string;
  terminalId: string;
  workspaceId?: string;
  cwd: string;
  cols: number;
  rows: number;
  shell: string;
  child: ChildProcessWithoutNullStreams;
  alive: boolean;
  exitCode: number | null;
  startedAt: string;
  endedAt: string | null;
  output: string;
  sequence: number;
  held: boolean;
  exitBroadcasted: boolean;
  stdoutDecoder: StringDecoder;
  stderrDecoder: StringDecoder;
}

const sessions = new Map<string, ShellSession>();
let exitHookInstalled = false;

function terminalError(message: string, code: string): Error & { code: string } {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function readSpawnRequest(params: Record<string, unknown>): Record<string, unknown> {
  const nested = params.request;
  if (nested && typeof nested === 'object' && !Array.isArray(nested)) return nested as Record<string, unknown>;
  return params;
}

function installExitHook(): void {
  if (exitHookInstalled) return;
  exitHookInstalled = true;
  process.once('exit', () => {
    for (const session of sessions.values()) {
      try {
        if (session.alive) session.child.kill();
      } catch {
        // The process may already be gone during shutdown.
      }
    }
  });
}

function readWorkspacePath(db: DatabaseSync | undefined, workspaceId: string): string | undefined {
  if (!db) return undefined;
  let row: { data: string } | undefined;
  try {
    row = db.prepare('SELECT data FROM records WHERE collection = ? AND id = ?').get(WORKSPACE_COLLECTION, workspaceId) as
      | { data: string }
      | undefined;
  } catch {
    return undefined;
  }
  if (!row) return undefined;
  try {
    const record = JSON.parse(row.data) as Record<string, unknown>;
    return readString(record.path) ?? readString(record.displayPath) ?? readString(record.cwd);
  } catch {
    return undefined;
  }
}

function resolveWorkingDirectory(
  db: DatabaseSync | undefined,
  request: Record<string, unknown>,
): { cwd: string; workspaceId?: string } {
  const workspaceId = readString(request.workspaceId) ?? readString(request.workspace_id);
  let workspacePath: string | undefined;
  if (workspaceId) {
    workspacePath = readWorkspacePath(db, workspaceId);
    if (!workspacePath) throw terminalError(`Workspace not found or has no local path: ${workspaceId}`, 'workspace_not_found');
  }
  const requestedCwd = readString(request.cwd);
  let candidate: string;
  if (requestedCwd) {
    candidate = isAbsolute(requestedCwd) ? requestedCwd : resolve(workspacePath ?? process.cwd(), requestedCwd);
  } else {
    candidate = workspacePath ?? process.cwd();
  }
  candidate = resolve(candidate);
  let stats;
  try {
    stats = statSync(candidate);
  } catch {
    throw terminalError(`Working directory does not exist: ${candidate}`, 'terminal_invalid_cwd');
  }
  if (!stats.isDirectory()) throw terminalError(`Working directory is not a directory: ${candidate}`, 'terminal_invalid_cwd');
  return { cwd: candidate, workspaceId };
}

function powershellArgs(): string[] {
  return [
    '-NoLogo',
    '-NoExit',
    '-Command',
    '[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; [Console]::InputEncoding=[System.Text.Encoding]::UTF8',
  ];
}

function shellPlanForExecutable(executable: string): ShellPlan {
  const name = basename(executable).toLowerCase();
  if (name === 'powershell.exe' || name === 'powershell' || name === 'pwsh.exe' || name === 'pwsh') {
    return { command: executable, args: powershellArgs(), label: basename(executable) };
  }
  if (name === 'cmd.exe' || name === 'cmd') {
    return { command: executable, args: ['/Q', '/K'], label: basename(executable) };
  }
  return { command: executable, args: ['-i'], label: basename(executable) };
}

function resolveShellPlan(requestedShell: string | undefined): ShellPlan {
  if (requestedShell) return shellPlanForExecutable(requestedShell);
  if (process.platform === 'win32') {
    const systemRoot = process.env.SystemRoot || 'C:\\Windows';
    const powershell = join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    if (existsSync(powershell)) return shellPlanForExecutable(powershell);
    const comspec = process.env.ComSpec || 'cmd.exe';
    return shellPlanForExecutable(comspec);
  }
  const candidates = [process.env.SHELL, '/bin/bash', '/bin/zsh', '/bin/sh'].filter((value): value is string => !!value);
  for (const candidate of candidates) {
    if (existsSync(candidate)) return shellPlanForExecutable(candidate);
  }
  return { command: '/bin/sh', args: ['-i'], label: 'sh' };
}

function outputEvent(session: ShellSession, data: string, stream: TerminalOutputStream): TerminalOutputEvent {
  return {
    type: TERMINAL_EVENTS.output,
    ptyId: session.ptyId,
    terminalId: session.terminalId,
    terminal_id: session.terminalId,
    id: session.terminalId,
    stream,
    encoding: 'utf8',
    data,
  };
}

function exitEvent(session: ShellSession, exitCode: number | null): TerminalExitEvent {
  return {
    type: TERMINAL_EVENTS.exit,
    ptyId: session.ptyId,
    terminalId: session.terminalId,
    terminal_id: session.terminalId,
    id: session.terminalId,
    exitCode,
  };
}

function appendOutput(
  session: ShellSession,
  data: string,
  stream: TerminalOutputStream,
  broadcast: ((payload: unknown) => void) | null,
): void {
  if (!data) return;
  session.output = (session.output + data).slice(-TERMINAL_BUFFER_LIMIT);
  if (!session.held && broadcast) broadcast(outputEvent(session, data, stream));
}

function pruneExitedSessions(): void {
  const exited = [...sessions.values()]
    .filter((session) => !session.alive)
    .sort((a, b) => (a.endedAt ?? '').localeCompare(b.endedAt ?? ''));
  while (exited.length > TERMINAL_MAX_EXITED_SESSIONS) {
    const oldest = exited.shift();
    if (oldest) sessions.delete(oldest.ptyId);
  }
}

function markExited(session: ShellSession, exitCode: number | null, broadcast: ((payload: unknown) => void) | null): void {
  if (session.exitBroadcasted) return;
  session.exitBroadcasted = true;
  session.alive = false;
  session.exitCode = exitCode;
  session.endedAt = new Date().toISOString();
  const tail = session.stdoutDecoder.end() + session.stderrDecoder.end();
  if (tail) appendOutput(session, tail, 'stdout', broadcast);
  broadcast?.(exitEvent(session, exitCode));
  pruneExitedSessions();
}

function requireSession(params: Record<string, unknown>): ShellSession {
  const id = readString(params.ptyId) ?? readString(params.terminalId) ?? readString(params.terminal_id) ?? readString(params.id);
  if (!id) throw terminalError('A terminal session id is required.', 'invalid_terminal_request');
  const session = sessions.get(id);
  if (!session) throw terminalError(`Terminal session not found: ${id}`, 'terminal_not_found');
  return session;
}

function normalizeInputForShell(data: string): string {
  if (process.platform === 'win32') return data.replace(/\r\n|\r|\n/g, '\r\n');
  return data.replace(/\r\n|\r/g, '\n');
}

function writeInput(session: ShellSession, data: string, broadcast: ((payload: unknown) => void) | null): number {
  if (!session.alive || session.child.stdin.destroyed || session.child.stdin.writableEnded) {
    throw terminalError('This terminal was closed', 'terminal_exited');
  }
  if (!data) return 0;
  const payload = normalizeInputForShell(data);
  session.child.stdin.write(payload, (error) => {
    if (error && !session.exitBroadcasted) {
      appendOutput(session, `\r\n[terminal] failed to write input: ${error.message}\r\n`, 'stderr', broadcast);
    }
  });
  return data.length;
}

function resolveTerminalEnv(request: Record<string, unknown>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  const extra = request.env;
  if (extra && typeof extra === 'object' && !Array.isArray(extra)) {
    for (const [key, value] of Object.entries(extra as Record<string, unknown>)) {
      if (typeof value === 'string') env[key] = value;
    }
  }
  env.TERM = env.TERM || 'xterm-256color';
  env.COLORTERM = env.COLORTERM || 'truecolor';
  return env;
}

function waitForSpawn(child: ChildProcessWithoutNullStreams): Promise<void> {
  return new Promise((resolveSpawn, rejectSpawn) => {
    const onSpawn = () => {
      child.off('error', onError);
      resolveSpawn();
    };
    const onError = (error: Error) => {
      child.off('spawn', onSpawn);
      rejectSpawn(error);
    };
    child.once('spawn', onSpawn);
    child.once('error', onError);
  });
}

async function spawnTerminal(
  params: Record<string, unknown>,
  db: DatabaseSync | undefined,
  broadcast: (payload: unknown) => void,
): Promise<TerminalSpawnResult> {
  const request = readSpawnRequest(params);
  const { cwd, workspaceId } = resolveWorkingDirectory(db, request);
  const plan = resolveShellPlan(readString(request.shell));
  const cols = clampTerminalCols(request.cols);
  const rows = clampTerminalRows(request.rows);
  const env = resolveTerminalEnv(request);

  const terminalId = `pty-${randomUUID()}`;
  let child: ChildProcessWithoutNullStreams;
  try {
    child = spawn(plan.command, plan.args, {
      cwd,
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
  } catch (error) {
    throw terminalError(
      `Failed to start ${plan.label}: ${error instanceof Error ? error.message : String(error)}`,
      'terminal_spawn_failed',
    );
  }

  const session: ShellSession = {
    ptyId: terminalId,
    terminalId,
    workspaceId,
    cwd,
    cols,
    rows,
    shell: plan.label,
    child,
    alive: true,
    exitCode: null,
    startedAt: new Date().toISOString(),
    endedAt: null,
    output: '',
    sequence: 0,
    held: false,
    exitBroadcasted: false,
    stdoutDecoder: new StringDecoder('utf8'),
    stderrDecoder: new StringDecoder('utf8'),
  };
  sessions.set(terminalId, session);

  child.stdout.on('data', (chunk: Buffer) => {
    if (session.exitBroadcasted) return;
    appendOutput(session, session.stdoutDecoder.write(chunk), 'stdout', broadcast);
  });
  child.stderr.on('data', (chunk: Buffer) => {
    if (session.exitBroadcasted) return;
    appendOutput(session, session.stderrDecoder.write(chunk), 'stderr', broadcast);
  });
  child.stdin.on('error', () => {
    // Writes to an already-exited shell are surfaced by the exit event instead of crashing the backend.
  });
  child.on('error', (error: Error) => {
    if (!session.exitBroadcasted) {
      appendOutput(session, `\r\n[terminal] ${error.message}\r\n`, 'stderr', broadcast);
    }
    markExited(session, session.exitCode, broadcast);
  });
  child.on('exit', (code: number | null) => {
    markExited(session, code, broadcast);
  });

  try {
    await waitForSpawn(child);
  } catch (error) {
    sessions.delete(terminalId);
    throw terminalError(
      `Failed to start ${plan.label}: ${error instanceof Error ? error.message : String(error)}`,
      'terminal_spawn_failed',
    );
  }

  const command = readString(request.command);
  if (command) writeInput(session, `${command}\n`, broadcast);

  return {
    ptyId: session.ptyId,
    terminalId: session.terminalId,
    workspaceId: session.workspaceId,
    cwd: session.cwd,
    cols: session.cols,
    rows: session.rows,
    shell: session.shell,
    initialOutput: session.output,
  };
}

function closeSession(session: ShellSession, exitCode: number, broadcast: (payload: unknown) => void): TerminalKillResult {
  markExited(session, exitCode, broadcast);
  try {
    session.child.stdin.end();
  } catch {
    // stdin may already be closed.
  }
  try {
    session.child.kill();
  } catch {
    // The process already exited.
  }
  return { ptyId: session.ptyId, exitCode: session.exitCode };
}

function snapshotSession(session: ShellSession): TerminalSessionSnapshot {
  return {
    ptyId: session.ptyId,
    terminalId: session.terminalId,
    workspaceId: session.workspaceId,
    cwd: session.cwd,
    cols: session.cols,
    rows: session.rows,
    shell: session.shell,
    alive: session.alive,
    exitCode: session.exitCode,
    startedAt: session.startedAt,
    endedAt: session.endedAt,
    output: session.output,
  };
}

export function cleanupTerminalSessions(): void {
  for (const session of sessions.values()) {
    if (!session.alive) continue;
    session.exitBroadcasted = true;
    session.alive = false;
    try {
      session.child.kill();
    } catch {
      // Process already gone.
    }
  }
  sessions.clear();
}

export function registerCommands(
  registry: CommandRegistry,
  deps: { db?: DatabaseSync; broadcast: (payload: unknown) => void },
): void {
  const { db, broadcast } = deps;
  installExitHook();
  const register = (type: string, handler: (params: Record<string, unknown>) => unknown): void => {
    if (!registry.has(type)) registry.register(type, handler);
  };

  register(TERMINAL_RPC.ptySpawn, (params) => spawnTerminal(params, db, broadcast));
  register(TERMINAL_ALIAS_RPC.create, (params) => spawnTerminal(params, db, broadcast));

  const subscribe = (params: Record<string, unknown>): TerminalSubscribeResult => {
    const session = requireSession(params);
    return {
      ptyId: session.ptyId,
      terminalId: session.terminalId,
      data: session.output,
      exitCode: session.exitCode,
      alive: session.alive,
    };
  };
  register(TERMINAL_RPC.ptySubscribe, subscribe);

  const write = (params: Record<string, unknown>) => {
    const session = requireSession(params);
    const data = typeof params.data === 'string' ? params.data : '';
    writeInput(session, data, broadcast);
    return { ptyId: session.ptyId, accepted: data.length };
  };
  register(TERMINAL_RPC.ptyWrite, write);
  register(TERMINAL_ALIAS_RPC.input, write);

  const resize = (params: Record<string, unknown>): TerminalResizeResult => {
    const session = requireSession(params);
    session.cols = clampTerminalCols(params.cols);
    session.rows = clampTerminalRows(params.rows);
    return { ptyId: session.ptyId, cols: session.cols, rows: session.rows };
  };
  register(TERMINAL_RPC.ptyResize, resize);
  register(TERMINAL_ALIAS_RPC.resize, resize);

  const kill = (params: Record<string, unknown>): TerminalKillResult => {
    const session = requireSession(params);
    return closeSession(session, session.alive ? 143 : session.exitCode ?? 0, broadcast);
  };
  register(TERMINAL_RPC.ptyKill, kill);

  const close = (params: Record<string, unknown>): TerminalKillResult => {
    const session = requireSession(params);
    return closeSession(session, session.alive ? 0 : session.exitCode ?? 0, broadcast);
  };
  register(TERMINAL_ALIAS_RPC.close, close);

  register(TERMINAL_ALIAS_RPC.list, (params): TerminalListResult => {
    const workspaceId = readString(params.workspaceId) ?? readString(params.workspace_id);
    const terminals = [...sessions.values()]
      .filter((session) => !workspaceId || session.workspaceId === workspaceId)
      .map(snapshotSession)
      .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
    return { terminals };
  });

  register(TERMINAL_RPC.ptyCredit, (params) => {
    const session = requireSession(params);
    return { ptyId: session.ptyId, accepted: typeof params.consumedBytes === 'number' ? params.consumedBytes : 0 };
  });

  register(TERMINAL_RPC.ptySetOutputHeld, (params) => {
    const session = requireSession(params);
    const nextHeld = params.held === true;
    if (session.held && !nextHeld && session.output) {
      broadcast(outputEvent(session, session.output, 'stdout'));
    }
    session.held = nextHeld;
    return typeof params.sequence === 'number' ? params.sequence : ++session.sequence;
  });

  register(TERMINAL_RPC.ptyExitstatus, (params) => requireSession(params).exitCode);
}

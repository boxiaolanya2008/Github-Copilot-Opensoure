export const TERMINAL_RPC = {
  ptySpawn: 'pty_spawn',
  ptySubscribe: 'pty_subscribe',
  ptyWrite: 'pty_write',
  ptyResize: 'pty_resize',
  ptyKill: 'pty_kill',
  ptyCredit: 'pty_credit',
  ptySetOutputHeld: 'pty_set_output_held',
  ptyExitstatus: 'pty_exitstatus',
} as const;

export const TERMINAL_ALIAS_RPC = {
  create: 'terminal_create',
  input: 'terminal_input',
  resize: 'terminal_resize',
  close: 'terminal_close',
  list: 'terminal_list',
} as const;

export const TERMINAL_EVENTS = {
  output: 'terminal_output',
  exit: 'terminal_exit',
} as const;

export const TERMINAL_PROMPT_END_OSC = '\x1b]633;B\x07';
export const TERMINAL_COMMAND_DONE_OSC_PREFIX = '\x1b]9999;';
export const TERMINAL_BEL = '\x07';

export const TERMINAL_DEFAULT_COLS = 80;
export const TERMINAL_DEFAULT_ROWS = 24;
export const TERMINAL_MAX_COLS = 400;
export const TERMINAL_MAX_ROWS = 200;
export const TERMINAL_BUFFER_LIMIT = 128 * 1024;
export const TERMINAL_MAX_EXITED_SESSIONS = 32;

export const TERMINAL_FONT_STACK =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';

export const TERMINAL_FONT_SIZE_PX = 12;
export const TERMINAL_LINE_HEIGHT = 1.25;

export interface TerminalFontOption {
  family: string;
  displayName: string;
  monospace: boolean;
}

export const TERMINAL_BUILTIN_FONTS: TerminalFontOption[] = [
  { family: 'ui-monospace', displayName: 'System monospace', monospace: true },
  { family: 'Courier New', displayName: 'Courier New', monospace: true },
  { family: 'Georgia', displayName: 'Georgia', monospace: false },
];

export interface TerminalSpawnRequest {
  cwd?: string;
  cols?: number;
  rows?: number;
  shell?: string;
  workspaceId?: string;
  workspace_id?: string;
  sessionId?: string;
  command?: string;
  env?: Record<string, string>;
}

export type TerminalOutputEncoding = 'utf8' | 'base64';

export type TerminalOutputStream = 'stdout' | 'stderr';

export interface TerminalSpawnResult {
  ptyId: string;
  terminalId: string;
  workspaceId?: string;
  cwd: string;
  cols: number;
  rows: number;
  shell: string;
  initialOutput: string;
}

export interface TerminalSubscribeResult {
  ptyId: string;
  terminalId: string;
  data: string;
  exitCode: number | null;
  alive: boolean;
}

export interface TerminalListResult {
  terminals: TerminalSessionSnapshot[];
}

export interface TerminalWriteResult {
  ptyId: string;
  accepted: number;
}

export interface TerminalResizeResult {
  ptyId: string;
  cols: number;
  rows: number;
}

export interface TerminalKillResult {
  ptyId: string;
  exitCode: number | null;
}

export interface TerminalExitStatusResult {
  ptyId: string;
  exitCode: number | null;
}

export interface TerminalOutputEvent {
  type: typeof TERMINAL_EVENTS.output;
  ptyId: string;
  terminalId: string;
  terminal_id: string;
  id: string;
  data: string;
  encoding?: TerminalOutputEncoding;
  stream?: TerminalOutputStream;
}

export interface TerminalExitEvent {
  type: typeof TERMINAL_EVENTS.exit;
  ptyId: string;
  terminalId: string;
  terminal_id: string;
  id: string;
  exitCode: number | null;
}

export interface TerminalSessionSnapshot {
  ptyId: string;
  terminalId: string;
  workspaceId?: string;
  cwd: string;
  cols: number;
  rows: number;
  shell: string;
  alive: boolean;
  exitCode: number | null;
  startedAt: string;
  endedAt: string | null;
  output: string;
}

export type TerminalErrorCode =
  | 'terminal_not_found'
  | 'terminal_exited'
  | 'terminal_invalid_cwd'
  | 'terminal_spawn_failed'
  | 'workspace_not_found'
  | 'invalid_terminal_request';

export function isTerminalOutputEvent(event: { type?: string } | null | undefined): event is TerminalOutputEvent {
  return !!event && event.type === TERMINAL_EVENTS.output;
}

export function isTerminalExitEvent(event: { type?: string } | null | undefined): event is TerminalExitEvent {
  return !!event && event.type === TERMINAL_EVENTS.exit;
}

export function terminalEventSessionId(event: object | null | undefined): string | null {
  if (!event) return null;
  const record = event as Record<string, unknown>;
  for (const value of [record.ptyId, record.terminalId, record.terminal_id, record.id]) {
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return null;
}

export function clampTerminalCols(cols: unknown): number {
  const value = typeof cols === 'number' && Number.isFinite(cols) ? Math.floor(cols) : TERMINAL_DEFAULT_COLS;
  return Math.min(TERMINAL_MAX_COLS, Math.max(2, value));
}

export function clampTerminalRows(rows: unknown): number {
  const value = typeof rows === 'number' && Number.isFinite(rows) ? Math.floor(rows) : TERMINAL_DEFAULT_ROWS;
  return Math.min(TERMINAL_MAX_ROWS, Math.max(1, value));
}

export const TERMINAL_DEFAULT_COLS = 80;
export const TERMINAL_DEFAULT_ROWS = 24;
export const TERMINAL_MIN_COLS = 2;
export const TERMINAL_MAX_COLS = 500;
export const TERMINAL_MIN_ROWS = 1;
export const TERMINAL_MAX_ROWS = 200;
export const TERMINAL_SCROLLBACK_LINES = 2000;
export const TERMINAL_REPLAY_BUFFER_BYTES = 100_000;

/** Shell integration marker emitted by prompt hooks (VS Code / iTerm2 OSC 633). */
export const TERMINAL_SHELL_INTEGRATION_OSC = 633;

/** Command completion marker understood by the desktop session tracker. */
export const TERMINAL_COMMAND_DONE_OSC = 9999;

export const TERMINAL_EVENT_OUTPUT = 'terminal.output';
export const TERMINAL_EVENT_EXIT = 'terminal.exit';

export type TerminalRendererMode = 'webgl' | 'dom';

export interface TerminalSession {
  id: string;
  workspaceId: string | null;
  cwd: string;
  cols: number;
  rows: number;
  createdAt: string;
}

export interface TerminalCreateParams {
  workspaceId?: string;
  cwd?: string;
  cols?: number;
  rows?: number;
}

export interface TerminalCreateResult {
  id: string;
  cols: number;
  rows: number;
  cwd: string;
}

export interface TerminalInputParams {
  id: string;
  data: string;
}

export interface TerminalInputResult {
  id: string;
  accepted: boolean;
}

export interface TerminalResizeParams {
  id: string;
  cols: number;
  rows: number;
}

export interface TerminalResizeResult {
  id: string;
  cols: number;
  rows: number;
}

export interface TerminalCloseParams {
  id: string;
}

export interface TerminalCloseResult {
  id: string;
  exited: boolean;
}

export interface TerminalListResult {
  terminals: TerminalSession[];
}

export interface TerminalOutputEvent {
  id: string;
  data: string;
}

export interface TerminalExitEvent {
  id: string;
  code: number;
}

export function isTerminalOutputEvent(payload: unknown): payload is TerminalOutputEvent {
  if (typeof payload !== 'object' || payload === null) return false;
  const value = payload as Record<string, unknown>;
  return typeof value.id === 'string' && typeof value.data === 'string';
}

export function isTerminalExitEvent(payload: unknown): payload is TerminalExitEvent {
  if (typeof payload !== 'object' || payload === null) return false;
  const value = payload as Record<string, unknown>;
  return typeof value.id === 'string' && typeof value.code === 'number';
}

export function clampTerminalSize(cols: number, rows: number): { cols: number; rows: number } {
  const safeCols = Number.isFinite(cols) ? Math.round(cols) : TERMINAL_DEFAULT_COLS;
  const safeRows = Number.isFinite(rows) ? Math.round(rows) : TERMINAL_DEFAULT_ROWS;
  return {
    cols: Math.min(TERMINAL_MAX_COLS, Math.max(TERMINAL_MIN_COLS, safeCols)),
    rows: Math.min(TERMINAL_MAX_ROWS, Math.max(TERMINAL_MIN_ROWS, safeRows)),
  };
}

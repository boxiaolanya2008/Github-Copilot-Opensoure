import {
  useEffect,
  useId,
  useRef,
  useState,
  type ClipboardEvent,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { onServerEvent, onSocketStatus } from '@/protocol/client';
import { Spinner } from '@/components/ui/Spinner';
import {
  TERMINAL_DEFAULT_COLS,
  TERMINAL_DEFAULT_ROWS,
  TERMINAL_FONT_SIZE_PX,
  TERMINAL_LINE_HEIGHT,
  clampTerminalCols,
  clampTerminalRows,
  isTerminalExitEvent,
  isTerminalOutputEvent,
  terminalEventSessionId,
} from '@shared/domain/terminal';
import {
  TerminalBuffer,
  sameTerminalStyle,
  type TerminalCell,
  type TerminalSnapshot,
  type TerminalStyle,
} from './terminalBuffer';
import { resolveTerminalFontFamily, useTerminalSettings } from './terminalSettingsStore';
import {
  decodeTerminalOutputData,
  killTerminalSession,
  resizeTerminalSession,
  spawnTerminalSession,
  subscribeTerminalSession,
  writeTerminalSession,
} from './terminalSession';

export interface TerminalPaneProps {
  terminalId?: string;
  workspaceId?: string;
  cwd?: string;
  sessionId?: string;
  isActive?: boolean;
  shouldAutoFocus?: boolean;
  focusRequestKey?: number;
  readOnly?: boolean;
  command?: string;
  env?: Record<string, string>;
  isWorkspaceProvisioning?: boolean;
  onSessionStart?: () => void;
  onSessionExit?: (exitCode: number | null) => void;
  onShellExit?: () => void;
}

interface TerminalFailure {
  title: string;
  description: string;
}

const ANSI_COLOR_FALLBACKS: Record<string, string> = {
  black: '#1b1f29',
  red: '#f06b73',
  green: '#70bf56',
  yellow: '#fdb04c',
  blue: '#4fbfff',
  magenta: '#d0a1ff',
  cyan: '#93e2c8',
  white: '#c7c7c7',
  'bright-black': '#686868',
  'bright-red': '#f07178',
  'bright-green': '#aad94c',
  'bright-yellow': '#ffb454',
  'bright-blue': '#59c2ff',
  'bright-magenta': '#d2a6ff',
  'bright-cyan': '#95e6cb',
  'bright-white': '#ffffff',
};

const TERMINAL_BACKGROUND = 'var(--terminal-background, var(--background-color-surface, #ffffff))';
const TERMINAL_FOREGROUND = 'var(--terminal-foreground, var(--text-color-default, #1f2328))';
const TERMINAL_CURSOR = 'var(--terminal-cursor, currentColor)';
const SHELL_ENDED_NOTICE = '\r\n\x1b[2mShell session ended.\x1b[0m\r\n';
const LOADING_MESSAGE = 'Setting up session…';
const UNAVAILABLE_TITLE = 'Terminal unavailable';
const UNAVAILABLE_DESCRIPTION = 'Repository path unavailable.';
const START_FAILED_TITLE = 'Terminal failed to start';
const CHAR_WIDTH_PX = TERMINAL_FONT_SIZE_PX * 0.6;
const LINE_HEIGHT_PX = TERMINAL_FONT_SIZE_PX * TERMINAL_LINE_HEIGHT;

function resolveAnsiColor(color: string | undefined): string | undefined {
  if (!color) return undefined;
  if (color.startsWith('ansi:')) {
    const name = color.slice(5);
    const fallback = ANSI_COLOR_FALLBACKS[name] ?? 'inherit';
    return `var(--terminal-ansi-${name}, ${fallback})`;
  }
  return color;
}

function styleForCell(style: TerminalStyle, isCursor: boolean): CSSProperties {
  const css: CSSProperties = {};
  const fg = resolveAnsiColor(style.fg);
  const bg = resolveAnsiColor(style.bg);
  if (isCursor) {
    css.backgroundColor = TERMINAL_CURSOR;
    css.color = TERMINAL_BACKGROUND;
  } else if (style.inverse) {
    css.backgroundColor = fg ?? TERMINAL_FOREGROUND;
    css.color = bg ?? TERMINAL_BACKGROUND;
  } else {
    if (fg) css.color = fg;
    if (bg) css.backgroundColor = bg;
  }
  if (style.bold) css.fontWeight = 600;
  if (style.dim) css.opacity = 0.6;
  if (style.italic) css.fontStyle = 'italic';
  if (style.underline) css.textDecoration = 'underline';
  return css;
}

function renderLine(cells: TerminalCell[], cursorCol: number | null): ReactNode[] {
  const runs: Array<{ text: string; style: TerminalStyle; cursor: boolean }> = [];
  const total = cursorCol === null ? cells.length : Math.max(cells.length, cursorCol + 1);
  for (let index = 0; index < total; index += 1) {
    const cell = cells[index] ?? { ch: ' ', style: {} };
    const cursor = cursorCol === index;
    const last = runs[runs.length - 1];
    if (last && !cursor && !last.cursor && sameTerminalStyle(last.style, cell.style)) {
      last.text += cell.ch;
    } else {
      runs.push({ text: cell.ch, style: cell.style, cursor });
    }
  }
  return runs.map((run, index) => (
    <span key={index} style={styleForCell(run.style, run.cursor)}>
      {run.text}
    </span>
  ));
}

function TerminalMessage({
  title,
  description,
  loading,
}: {
  title: string;
  description?: string;
  loading?: boolean;
}) {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="flex min-h-40 w-full max-w-2xl flex-col items-center justify-center px-4 py-6 text-center text-muted">
        {loading ? (
          <div className="mb-2 flex justify-center text-muted/70">
            <Spinner size="small" srText={null} />
          </div>
        ) : null}
        <div className="text-body-medium font-semibold text-default">{title}</div>
        {description ? (
          <div className="mt-1 text-body-ui text-muted" data-selectable="true">
            {description}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function measureTerminal(element: HTMLElement): { cols: number; rows: number } {
  const cols = clampTerminalCols(Math.floor(element.clientWidth / CHAR_WIDTH_PX));
  const rows = clampTerminalRows(Math.floor(element.clientHeight / LINE_HEIGHT_PX));
  return { cols, rows };
}

export function TerminalPane({
  terminalId,
  workspaceId,
  cwd,
  sessionId,
  isActive,
  shouldAutoFocus,
  focusRequestKey,
  readOnly,
  command,
  env,
  isWorkspaceProvisioning,
  onSessionStart,
  onSessionExit,
  onShellExit,
}: TerminalPaneProps) {
  const generatedId = useId();
  const resolvedTerminalId = terminalId ?? `terminal-${generatedId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const active = isActive !== false;
  const autoFocus = shouldAutoFocus ?? active;
  const fontFamilySetting = useTerminalSettings((state) => state.fontFamily);
  const installedFonts = useTerminalSettings((state) => state.installedFonts);
  const fontLoadComplete = useTerminalSettings((state) => state.fontLoadComplete);
  const fontFamily = resolveTerminalFontFamily(fontFamilySetting, {
    availableFonts: installedFonts,
    requireInstalledMatch: fontLoadComplete,
  });
  const hasPath = (cwd ?? '').trim().length > 0 || Boolean(workspaceId);

  const bufferRef = useRef<TerminalBuffer | null>(null);
  if (!bufferRef.current) bufferRef.current = new TerminalBuffer();
  const [snapshot, setSnapshot] = useState<TerminalSnapshot>(() => bufferRef.current!.snapshot());
  const [failure, setFailure] = useState<TerminalFailure | null>(null);
  const [writeError, setWriteError] = useState<string | null>(null);
  const [linkModifierPressed, setLinkModifierPressed] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const ptyIdRef = useRef<string | null>(null);
  const aliveRef = useRef(false);
  const exitedRef = useRef(false);
  const colsRef = useRef(TERMINAL_DEFAULT_COLS);
  const rowsRef = useRef(TERMINAL_DEFAULT_ROWS);
  const envRef = useRef(env);
  const shouldAutoFocusRef = useRef(autoFocus);
  const callbacksRef = useRef({ onSessionStart, onSessionExit, onShellExit });
  const handleExitRef = useRef<(exitCode: number | null) => void>(() => {});

  envRef.current = env;
  shouldAutoFocusRef.current = autoFocus;
  callbacksRef.current = { onSessionStart, onSessionExit, onShellExit };

  useEffect(() => {
    if (!hasPath) return;
    const buffer = bufferRef.current!;
    let cancelled = false;
    buffer.reset();
    setSnapshot(buffer.snapshot());
    setFailure(null);
    setWriteError(null);
    exitedRef.current = false;
    aliveRef.current = false;
    ptyIdRef.current = null;

    const handleExit = (exitCode: number | null) => {
      if (exitedRef.current) return;
      exitedRef.current = true;
      aliveRef.current = false;
      buffer.write(SHELL_ENDED_NOTICE);
      setSnapshot(buffer.snapshot());
      callbacksRef.current.onSessionExit?.(exitCode);
      callbacksRef.current.onShellExit?.();
    };
    handleExitRef.current = handleExit;

    const unsubscribe = onServerEvent((event) => {
      const ptyId = ptyIdRef.current;
      if (!ptyId) return;
      if (terminalEventSessionId(event) !== ptyId) return;
      if (isTerminalOutputEvent(event)) {
        buffer.write(decodeTerminalOutputData(event));
        setSnapshot(buffer.snapshot());
        return;
      }
      if (isTerminalExitEvent(event)) {
        handleExit(event.exitCode);
      }
    });

    spawnTerminalSession({
      cwd,
      cols: colsRef.current,
      rows: rowsRef.current,
      workspaceId,
      sessionId,
      command,
      env: envRef.current,
    })
      .then((result) => {
        if (cancelled) {
          void killTerminalSession(result.ptyId).catch(() => {});
          return;
        }
        ptyIdRef.current = result.ptyId;
        aliveRef.current = true;
        buffer.reset();
        buffer.write(result.initialOutput);
        setSnapshot(buffer.snapshot());
        callbacksRef.current.onSessionStart?.();
        void resizeTerminalSession(result.ptyId, colsRef.current, rowsRef.current).catch(() => {});
        void subscribeTerminalSession(result.ptyId)
          .then((replay) => {
            if (cancelled || ptyIdRef.current !== result.ptyId) return;
            buffer.reset();
            buffer.write(replay.data);
            setSnapshot(buffer.snapshot());
            if (!replay.alive || replay.exitCode !== null) handleExit(replay.exitCode);
          })
          .catch(() => {});
        if (shouldAutoFocusRef.current) containerRef.current?.focus();
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setFailure({
          title: START_FAILED_TITLE,
          description: error instanceof Error ? error.message : String(error),
        });
      });

    return () => {
      cancelled = true;
      unsubscribe();
      const ptyId = ptyIdRef.current;
      ptyIdRef.current = null;
      aliveRef.current = false;
      if (ptyId) void killTerminalSession(ptyId).catch(() => {});
    };
  }, [hasPath, resolvedTerminalId, workspaceId, cwd, sessionId, command]);

  useEffect(() => {
    return onSocketStatus((status) => {
      if (status !== 'open') return;
      const ptyId = ptyIdRef.current;
      if (!ptyId || exitedRef.current) return;
      const buffer = bufferRef.current!;
      void subscribeTerminalSession(ptyId)
        .then((result) => {
          if (ptyIdRef.current !== ptyId) return;
          buffer.reset();
          buffer.write(result.data);
          setSnapshot(buffer.snapshot());
          if (!result.alive || result.exitCode !== null) handleExitRef.current(result.exitCode);
        })
        .catch(() => {});
    });
  }, []);

  useEffect(() => {
    const element = containerRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const next = measureTerminal(element);
      if (next.cols === colsRef.current && next.rows === rowsRef.current) return;
      colsRef.current = next.cols;
      rowsRef.current = next.rows;
      const ptyId = ptyIdRef.current;
      if (ptyId && aliveRef.current) void resizeTerminalSession(ptyId, next.cols, next.rows).catch(() => {});
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (viewport) viewport.scrollTop = viewport.scrollHeight;
  }, [snapshot]);

  useEffect(() => {
    if (!active || !autoFocus) return;
    containerRef.current?.focus();
  }, [active, autoFocus, focusRequestKey]);

  useEffect(() => {
    const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform || navigator.userAgent);
    const isModifier = (event: globalThis.KeyboardEvent) =>
      event.key === (isMac ? 'Meta' : 'Control') || (isMac ? event.metaKey : event.ctrlKey);
    const handleModifierKeyDown = (event: globalThis.KeyboardEvent) => {
      if (isModifier(event)) setLinkModifierPressed(true);
    };
    const handleModifierKeyUp = (event: globalThis.KeyboardEvent) => {
      if (!isModifier(event)) setLinkModifierPressed(false);
    };
    const handleWindowBlur = () => setLinkModifierPressed(false);
    window.addEventListener('keydown', handleModifierKeyDown, true);
    window.addEventListener('keyup', handleModifierKeyUp, true);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('keydown', handleModifierKeyDown, true);
      window.removeEventListener('keyup', handleModifierKeyUp, true);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, []);

  const sendInput = (data: string) => {
    const ptyId = ptyIdRef.current;
    if (!ptyId || !aliveRef.current || readOnly) return;
    void writeTerminalSession(ptyId, data).then(
      () => setWriteError(null),
      (error: unknown) => setWriteError(error instanceof Error ? error.message : String(error)),
    );
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (readOnly || event.altKey || event.metaKey) return;
    if (event.ctrlKey) {
      const key = event.key.toLowerCase();
      if (key === 'c') {
        event.preventDefault();
        sendInput('\x03');
      } else if (key === 'l') {
        event.preventDefault();
        sendInput('\x0c');
      }
      return;
    }
    if (exitedRef.current || !ptyIdRef.current) return;
    let payload: string | null = null;
    if (event.key === 'Enter') payload = '\r';
    else if (event.key === 'Backspace') payload = '\x7f';
    else if (event.key === 'Tab') payload = '\t';
    else if (event.key === 'Escape') payload = '\x1b';
    else if (event.key.length === 1) payload = event.key;
    if (payload === null) return;
    event.preventDefault();
    sendInput(payload);
  };

  const handlePaste = (event: ClipboardEvent<HTMLDivElement>) => {
    if (readOnly) return;
    const text = event.clipboardData.getData('text');
    if (!text) return;
    event.preventDefault();
    sendInput(text.replace(/\r?\n/g, '\r'));
  };

  const handleMouseDown = (_event: MouseEvent<HTMLDivElement>) => {
    containerRef.current?.focus();
  };

  if (!hasPath) {
    if (isWorkspaceProvisioning === true && active) {
      return <TerminalMessage title={LOADING_MESSAGE} loading />;
    }
    return <TerminalMessage title={UNAVAILABLE_TITLE} description={UNAVAILABLE_DESCRIPTION} />;
  }

  const linkOpenModifier = active && linkModifierPressed ? 'pressed' : 'released';

  return (
    <>
      {failure ? <TerminalMessage title={failure.title} description={failure.description} /> : null}
      <div
        hidden={failure !== null}
        className="relative h-full w-full p-3"
        data-terminal-id={resolvedTerminalId}
        data-link-open-modifier={linkOpenModifier}
        style={{ backgroundColor: TERMINAL_BACKGROUND, fontFamily }}
      >
        <div
          ref={containerRef}
          className="h-full w-full"
          tabIndex={0}
          role="textbox"
          aria-label="Terminal"
          aria-multiline="true"
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onMouseDown={handleMouseDown}
          style={{ outline: 'none', cursor: 'text' }}
        >
          {writeError ? (
            <div
              role="alert"
              data-selectable="true"
              style={{ color: 'var(--terminal-ansi-red, #f06b73)', marginBottom: 4 }}
            >
              {writeError}
            </div>
          ) : null}
          <div
            className="xterm allow-transparency"
            style={{ height: '100%', width: '100%', color: TERMINAL_FOREGROUND }}
          >
            <div ref={viewportRef} className="xterm-viewport">
              <div className="xterm-screen">
                <div
                  className="xterm-rows"
                  style={{ fontFamily, fontSize: TERMINAL_FONT_SIZE_PX, lineHeight: TERMINAL_LINE_HEIGHT, whiteSpace: 'pre' }}
                >
                  {snapshot.lines.map((cells, lineIndex) => (
                    <div key={lineIndex}>
                      {renderLine(
                        cells,
                        lineIndex === snapshot.cursorRow && snapshot.cursorVisible && !exitedRef.current
                          ? snapshot.cursorCol
                          : null,
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

export default TerminalPane;

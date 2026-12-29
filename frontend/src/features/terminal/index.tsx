import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';
import {
  TERMINAL_DEFAULT_COLS,
  TERMINAL_DEFAULT_ROWS,
  TERMINAL_EVENT_EXIT,
  TERMINAL_EVENT_OUTPUT,
  TERMINAL_SCROLLBACK_LINES,
  clampTerminalSize,
  isTerminalExitEvent,
  isTerminalOutputEvent,
  type TerminalCloseResult,
  type TerminalCreateResult,
  type TerminalInputResult,
  type TerminalResizeResult,
} from '@shared/domain/terminal';
import { invoke, rpcErrorMessage, subscribe } from '../../lib/transport';
import { cx } from '../../lib/utils';
import { parseAnsiSpans } from './ansi';
import { applyTerminalOutput } from './lineBuffer';
import './terminal.css';

const CHARACTER_WIDTH_PX = 8;
const LINE_HEIGHT_PX = 19;
const SURFACE_PADDING_X = 28;
const SURFACE_PADDING_Y = 24;
const MIN_MEASURED_COLS = 20;
const MAX_MEASURED_COLS = 200;
const MIN_MEASURED_ROWS = 4;
const MAX_MEASURED_ROWS = 80;
const RESIZE_DEBOUNCE_MS = 120;
const BOTTOM_THRESHOLD_PX = 24;

const KEY_ENTER = '\r';
const KEY_BACKSPACE = '\x7f';
const KEY_TAB = '\t';
const KEY_CTRL_C = '\x03';
const KEY_CTRL_L = '\x0c';
const KEY_CTRL_U = '\x15';
const KEY_HISTORY_UP = '\x1b[A';
const KEY_HISTORY_DOWN = '\x1b[B';

export interface TerminalPaneProps {
  workspaceId?: string;
  cwd?: string;
  className?: string;
}

interface TerminalTab {
  id: string;
  title: string;
  cwd: string;
  cols: number;
  rows: number;
  lines: string[];
  currentLine: string;
  exited: boolean;
  exitCode: number | null;
}

interface PendingTerminalEvents {
  chunks: string[];
  exitCode: number | null;
}

function estimateTerminalSize(element: HTMLElement | null): { cols: number; rows: number } {
  if (!element) return { cols: TERMINAL_DEFAULT_COLS, rows: TERMINAL_DEFAULT_ROWS };
  const usableWidth = Math.max(0, element.clientWidth - SURFACE_PADDING_X);
  const usableHeight = Math.max(0, element.clientHeight - SURFACE_PADDING_Y);
  const cols = Math.min(MAX_MEASURED_COLS, Math.max(MIN_MEASURED_COLS, Math.floor(usableWidth / CHARACTER_WIDTH_PX)));
  const rows = Math.min(MAX_MEASURED_ROWS, Math.max(MIN_MEASURED_ROWS, Math.floor(usableHeight / LINE_HEIGHT_PX)));
  return clampTerminalSize(cols, rows);
}

function appendChunkToTab(tab: TerminalTab, chunk: string): TerminalTab {
  const next = applyTerminalOutput(
    { lines: tab.lines, currentLine: tab.currentLine },
    chunk,
    TERMINAL_SCROLLBACK_LINES,
  );
  if (next.lines === tab.lines && next.currentLine === tab.currentLine) return tab;
  return { ...tab, lines: next.lines, currentLine: next.currentLine };
}

function markTabExited(tab: TerminalTab, code: number): TerminalTab {
  if (tab.exited) return tab;
  const withNotice = appendChunkToTab(tab, `\r\n[process exited with code ${code}]\r\n`);
  return { ...withNotice, exited: true, exitCode: code };
}

const TerminalLine = memo(function TerminalLine({ line }: { line: string }) {
  const spans = useMemo(() => parseAnsiSpans(line), [line]);
  return (
    <div className="terminal-line">
      {spans.map((span, index) => (
        <span key={index} className={span.className || undefined}>
          {span.text}
        </span>
      ))}
    </div>
  );
});

interface TerminalScreenProps {
  tab: TerminalTab;
  onInput: (id: string, data: string) => void;
}

function TerminalScreen({ tab, onInput }: TerminalScreenProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const stickToBottomRef = useRef(true);

  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element || !stickToBottomRef.current) return;
    element.scrollTop = element.scrollHeight;
  }, [tab.lines, tab.currentLine, tab.id]);

  useEffect(() => {
    stickToBottomRef.current = true;
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
    if (!tab.exited) textareaRef.current?.focus();
  }, [tab.id, tab.exited]);

  const handleScroll = useCallback(() => {
    const element = scrollRef.current;
    if (!element) return;
    stickToBottomRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < BOTTOM_THRESHOLD_PX;
  }, []);

  const focusInput = useCallback(() => {
    textareaRef.current?.focus();
  }, []);

  const handleMouseUp = useCallback(() => {
    if (!window.getSelection()?.toString()) focusInput();
  }, [focusInput]);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLTextAreaElement>) => {
      if (tab.exited) return;
      const { key, ctrlKey, metaKey, altKey } = event;
      if (metaKey) return;
      if (ctrlKey) {
        if (altKey) return;
        const lower = key.toLowerCase();
        if (lower === 'c') {
          if (window.getSelection()?.toString()) return;
          event.preventDefault();
          onInput(tab.id, KEY_CTRL_C);
          return;
        }
        if (lower === 'l') {
          event.preventDefault();
          onInput(tab.id, KEY_CTRL_L);
          return;
        }
        if (lower === 'u') {
          event.preventDefault();
          onInput(tab.id, KEY_CTRL_U);
          return;
        }
        if (lower === 'v') return;
        if (key.length === 1) event.preventDefault();
        return;
      }
      if (altKey) return;
      if (key === 'Enter') {
        event.preventDefault();
        onInput(tab.id, KEY_ENTER);
        return;
      }
      if (key === 'Backspace') {
        event.preventDefault();
        onInput(tab.id, KEY_BACKSPACE);
        return;
      }
      if (key === 'Tab') {
        event.preventDefault();
        onInput(tab.id, KEY_TAB);
        return;
      }
      if (key === 'ArrowUp') {
        event.preventDefault();
        onInput(tab.id, KEY_HISTORY_UP);
        return;
      }
      if (key === 'ArrowDown') {
        event.preventDefault();
        onInput(tab.id, KEY_HISTORY_DOWN);
        return;
      }
      if (key.length === 1) {
        event.preventDefault();
        onInput(tab.id, key);
        return;
      }
      if (key.length > 1) event.preventDefault();
    },
    [onInput, tab.exited, tab.id],
  );

  const handlePaste = useCallback(
    (event: ClipboardEvent<HTMLTextAreaElement>) => {
      if (tab.exited) return;
      event.preventDefault();
      const text = event.clipboardData.getData('text');
      if (text.length === 0) return;
      onInput(tab.id, text.replace(/\r\n/g, '\n'));
    },
    [onInput, tab.exited, tab.id],
  );

  const currentSpans = parseAnsiSpans(tab.currentLine);

  return (
    <div className="terminal-surface" onMouseUp={handleMouseUp} data-terminal-id={tab.id}>
      <textarea
        ref={textareaRef}
        className="terminal-input-proxy"
        aria-label={`${tab.title} input`}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        value=""
        onChange={() => {}}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
      />
      <div
        ref={scrollRef}
        className="terminal-scroll"
        role="log"
        aria-label={`${tab.title} output`}
        onScroll={handleScroll}
      >
        {tab.lines.map((line, index) => (
          <TerminalLine key={index} line={line} />
        ))}
        <div className={cx('terminal-line', 'terminal-line--input')}>
          {currentSpans.map((span, index) => (
            <span key={index} className={span.className || undefined}>
              {span.text}
            </span>
          ))}
          {tab.exited ? null : <span className="terminal-cursor" aria-hidden="true" />}
        </div>
      </div>
    </div>
  );
}

export function TerminalPane({ workspaceId, cwd, className }: TerminalPaneProps) {
  const [tabs, setTabs] = useState<TerminalTab[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const tabsRef = useRef<TerminalTab[]>([]);
  const activeIdRef = useRef<string | null>(null);
  const tabIdsRef = useRef<Set<string>>(new Set());
  const pendingEventsRef = useRef<Map<string, PendingTerminalEvents>>(new Map());
  const creatingCountRef = useRef(0);
  const titleCounterRef = useRef(0);
  const mountedRef = useRef(false);
  const initialCreateRequestedRef = useRef(false);

  useEffect(() => {
    tabsRef.current = tabs;
  }, [tabs]);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const unsubscribeOutput = subscribe(TERMINAL_EVENT_OUTPUT, (payload) => {
      if (!isTerminalOutputEvent(payload)) return;
      if (tabIdsRef.current.has(payload.id)) {
        setTabs((current) => current.map((tab) => (tab.id === payload.id ? appendChunkToTab(tab, payload.data) : tab)));
        return;
      }
      if (creatingCountRef.current > 0) {
        const pending = pendingEventsRef.current.get(payload.id) ?? { chunks: [], exitCode: null };
        pending.chunks.push(payload.data);
        pendingEventsRef.current.set(payload.id, pending);
      }
    });

    const unsubscribeExit = subscribe(TERMINAL_EVENT_EXIT, (payload) => {
      if (!isTerminalExitEvent(payload)) return;
      if (tabIdsRef.current.has(payload.id)) {
        setTabs((current) => current.map((tab) => (tab.id === payload.id ? markTabExited(tab, payload.code) : tab)));
        return;
      }
      if (creatingCountRef.current > 0) {
        const pending = pendingEventsRef.current.get(payload.id) ?? { chunks: [], exitCode: null };
        pending.exitCode = payload.code;
        pendingEventsRef.current.set(payload.id, pending);
      }
    });

    return () => {
      unsubscribeOutput();
      unsubscribeExit();
    };
  }, []);

  const createTerminal = useCallback(async () => {
    const size = estimateTerminalSize(containerRef.current);
    creatingCountRef.current += 1;
    setCreating(true);
    try {
      const result = await invoke<TerminalCreateResult>('terminal.create', {
        workspaceId,
        cwd,
        cols: size.cols,
        rows: size.rows,
      });
      creatingCountRef.current = Math.max(0, creatingCountRef.current - 1);
      const pending = pendingEventsRef.current.get(result.id);
      pendingEventsRef.current.delete(result.id);
      if (!mountedRef.current) {
        invoke<TerminalCloseResult>('terminal.close', { id: result.id }).catch(() => {});
        return;
      }
      titleCounterRef.current += 1;
      tabIdsRef.current.add(result.id);
      let tab: TerminalTab = {
        id: result.id,
        title: `Terminal ${titleCounterRef.current}`,
        cwd: result.cwd,
        cols: result.cols,
        rows: result.rows,
        lines: [],
        currentLine: '',
        exited: false,
        exitCode: null,
      };
      if (pending) {
        for (const chunk of pending.chunks) tab = appendChunkToTab(tab, chunk);
        if (pending.exitCode !== null) tab = markTabExited(tab, pending.exitCode);
      }
      setTabs((current) => [...current, tab]);
      setActiveId(result.id);
      setError(null);
    } catch (err) {
      creatingCountRef.current = Math.max(0, creatingCountRef.current - 1);
      if (mountedRef.current) setError(rpcErrorMessage(err));
    } finally {
      if (mountedRef.current) setCreating(false);
    }
  }, [workspaceId, cwd]);

  useEffect(() => {
    if (initialCreateRequestedRef.current) return;
    initialCreateRequestedRef.current = true;
    void createTerminal();
  }, [createTerminal]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const applyMeasuredSize = (next: { cols: number; rows: number }) => {
      const activeTab = tabsRef.current.find((tab) => tab.id === activeIdRef.current);
      if (!activeTab || activeTab.exited) return;
      if (activeTab.cols === next.cols && activeTab.rows === next.rows) return;
      setTabs((current) =>
        current.map((tab) => (tab.id === activeTab.id ? { ...tab, cols: next.cols, rows: next.rows } : tab)),
      );
      invoke<TerminalResizeResult>('terminal.resize', {
        id: activeTab.id,
        cols: next.cols,
        rows: next.rows,
      }).catch(() => {});
    };

    const scheduleMeasure = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        applyMeasuredSize(estimateTerminalSize(element));
      }, RESIZE_DEBOUNCE_MS);
    };

    const observer = new ResizeObserver(scheduleMeasure);
    observer.observe(element);
    return () => {
      observer.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!activeId) return;
    const activeTab = tabsRef.current.find((tab) => tab.id === activeId);
    if (!activeTab || activeTab.exited) return;
    const size = estimateTerminalSize(containerRef.current);
    if (activeTab.cols === size.cols && activeTab.rows === size.rows) return;
    setTabs((current) => current.map((tab) => (tab.id === activeId ? { ...tab, cols: size.cols, rows: size.rows } : tab)));
    invoke<TerminalResizeResult>('terminal.resize', { id: activeId, cols: size.cols, rows: size.rows }).catch(() => {});
  }, [activeId]);

  const sendInput = useCallback((id: string, data: string) => {
    if (data.length === 0) return;
    invoke<TerminalInputResult>('terminal.input', { id, data }).catch((err) => {
      if (mountedRef.current) setError(rpcErrorMessage(err));
    });
  }, []);

  const closeTab = useCallback((id: string) => {
    const snapshot = tabsRef.current;
    const closingTab = snapshot.find((tab) => tab.id === id);
    const closingIndex = snapshot.findIndex((tab) => tab.id === id);
    const remaining = snapshot.filter((tab) => tab.id !== id);
    tabIdsRef.current.delete(id);
    pendingEventsRef.current.delete(id);
    setTabs((current) => current.filter((tab) => tab.id !== id));
    if (activeIdRef.current === id) {
      const next = remaining[Math.min(closingIndex, remaining.length - 1)] ?? null;
      setActiveId(next ? next.id : null);
    }
    if (closingTab && !closingTab.exited) {
      invoke<TerminalCloseResult>('terminal.close', { id }).catch(() => {});
    }
  }, []);

  const clearActiveTab = useCallback(() => {
    const id = activeIdRef.current;
    if (!id) return;
    setTabs((current) =>
      current.map((tab) => (tab.id === id ? { ...tab, lines: [], currentLine: '' } : tab)),
    );
  }, []);

  const restartTab = useCallback(
    (id: string) => {
      closeTab(id);
      void createTerminal();
    },
    [closeTab, createTerminal],
  );

  const activeTab = tabs.find((tab) => tab.id === activeId) ?? null;

  return (
    <div className={cx('terminal-pane', className)}>
      <div className="terminal-toolbar">
        <div className="terminal-tabs" role="tablist" aria-label="Terminal tabs">
          {tabs.map((tab) => (
            <div key={tab.id} className={cx('terminal-tab', tab.id === activeId && 'terminal-tab--active')}>
              <button
                type="button"
                role="tab"
                aria-selected={tab.id === activeId}
                className="terminal-tab__label"
                onClick={() => setActiveId(tab.id)}
              >
                <span className={cx('terminal-tab__dot', tab.exited && 'terminal-tab__dot--exited')} aria-hidden="true" />
                {tab.title}
              </button>
              <button
                type="button"
                className="terminal-tab__close"
                aria-label={`Close ${tab.title}`}
                title={`Close ${tab.title}`}
                onClick={() => closeTab(tab.id)}
              >
                &times;
              </button>
            </div>
          ))}
          <button
            type="button"
            className="terminal-tab-add"
            aria-label="New terminal"
            title="New terminal"
            disabled={creating}
            onClick={() => void createTerminal()}
          >
            +
          </button>
        </div>
        <div className="terminal-toolbar__actions">
          <button
            type="button"
            className="ui-btn ui-btn--ghost ui-btn--sm"
            disabled={!activeTab}
            onClick={clearActiveTab}
          >
            Clear
          </button>
        </div>
      </div>

      {error ? (
        <div className="terminal-error" role="alert">
          <span>{error}</span>
          <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="terminal-body" ref={containerRef}>
        {activeTab ? (
          <TerminalScreen key={activeTab.id} tab={activeTab} onInput={sendInput} />
        ) : (
          <div className="terminal-empty">
            <p className="terminal-empty__title">No open terminal</p>
            <p className="terminal-empty__hint">
              {creating ? 'Starting a terminal session...' : 'Open a terminal to run commands in this workspace.'}
            </p>
            <button type="button" className="ui-btn ui-btn--primary" disabled={creating} onClick={() => void createTerminal()}>
              New terminal
            </button>
          </div>
        )}
      </div>

      {activeTab?.exited ? (
        <div className="terminal-exit-banner" role="status">
          <span>Terminal exited with code {activeTab.exitCode ?? 0}.</span>
          <button type="button" className="ui-btn ui-btn--sm" onClick={() => restartTab(activeTab.id)}>
            Restart
          </button>
        </div>
      ) : null}

      <div className="terminal-statusbar">
        <span className="terminal-statusbar__cwd" title={activeTab?.cwd}>
          {activeTab ? activeTab.cwd : 'No active terminal'}
        </span>
        <span className="terminal-statusbar__meta">
          {activeTab ? `${activeTab.cols} x ${activeTab.rows}` : ''}
          {activeTab?.exited ? ` - exited (${activeTab.exitCode ?? 0})` : ''}
        </span>
      </div>
    </div>
  );
}

export default TerminalPane;

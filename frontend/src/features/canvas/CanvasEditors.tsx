import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  CANVAS_EDITOR_LANGUAGES,
  readBrowserState,
  readChartState,
  readDocumentState,
  readEditorState,
  readExcelState,
  readGistState,
  readPowerPointState,
  readTerminalState,
  readWordState,
  type BrowserCanvasState,
  type CanvasInstance,
  type ChartCanvasState,
  type DocumentCanvasState,
  type EditorCanvasState,
  type ExcelCanvasState,
  type GistCanvasState,
  type PowerPointCanvasState,
  type TerminalCanvasState,
  type WordCanvasState,
} from '@shared/domain/canvases';
import { WORKSPACE_COMMANDS } from '@shared/domain/workspaces';
import { wsInvoke } from '@/protocol/client';
import { canvasActions } from '@/stores/canvasStore';
import { Button, Select } from '@/components/ui';
import TerminalPane from '@/features/terminal';

const INPUT_CLASS =
  'w-full min-w-0 rounded-medium border border-default bg-default px-2 py-1 text-body-ui text-default placeholder:text-muted focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default';
const TEXTAREA_CLASS =
  'min-h-0 w-full flex-1 resize-none rounded-medium border border-default bg-default p-3 text-body-ui text-default placeholder:text-muted focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default';
const MONO_CLASS = 'font-mono text-[13px] leading-relaxed';

function usePersistedDraft<T>(
  canvas: CanvasInstance,
  normalize: (state: Record<string, unknown> | undefined) => T,
) {
  const [draft, setDraft] = useState<T>(() => normalize(canvas.state));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<T | null>(null);
  const instanceId = canvas.instanceId;

  const flush = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (!pending.current) return;
    const state = pending.current;
    pending.current = null;
    void canvasActions.saveCanvasState(instanceId, state as unknown as Record<string, unknown>);
  }, [instanceId]);

  useEffect(() => () => flush(), [flush]);

  const update = useCallback(
    (next: T, immediate = false) => {
      setDraft(next);
      pending.current = next;
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
      if (immediate) flush();
      else timer.current = setTimeout(flush, 400);
    },
    [flush],
  );

  return { draft, update, flush };
}

function EditorFrame({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
      {children}
      {footer ? <div className="shrink-0 text-caption text-muted">{footer}</div> : null}
    </div>
  );
}

function DocumentEditor({ canvas, variant }: { canvas: CanvasInstance; variant: 'document' | 'word' }) {
  const normalize = variant === 'word' ? readWordState : readDocumentState;
  const { draft, update, flush } = usePersistedDraft<DocumentCanvasState | WordCanvasState>(canvas, (state) => normalize(state));
  return (
    <EditorFrame footer="Changes save automatically.">
      <input
        aria-label="Document title"
        value={draft.title}
        placeholder="Document title"
        onChange={(event) => update({ ...draft, title: event.target.value })}
        onBlur={flush}
        className={`${INPUT_CLASS} shrink-0 text-title-small font-semibold`}
      />
      <textarea
        aria-label="Document content"
        value={draft.content}
        placeholder="Start writing…"
        onChange={(event) => update({ ...draft, content: event.target.value })}
        onBlur={flush}
        className={TEXTAREA_CLASS}
      />
    </EditorFrame>
  );
}

function CodeEditor({ canvas }: { canvas: CanvasInstance }) {
  const { draft, update, flush } = usePersistedDraft<EditorCanvasState>(canvas, readEditorState);
  const languageOptions = useMemo(
    () => CANVAS_EDITOR_LANGUAGES.map((language) => ({ value: language, label: language })),
    [],
  );
  return (
    <EditorFrame footer="Changes save automatically.">
      <div className="flex shrink-0 items-center gap-2">
        <span className="text-caption text-muted">Language</span>
        <Select
          aria-label="Language"
          size="small"
          value={draft.language}
          options={languageOptions}
          onChange={(value) => update({ ...draft, language: value }, true)}
          className="w-40"
        />
      </div>
      <textarea
        aria-label="Code"
        value={draft.content}
        spellCheck={false}
        placeholder="// Write code here…"
        onChange={(event) => update({ ...draft, content: event.target.value })}
        onBlur={flush}
        className={`${TEXTAREA_CLASS} ${MONO_CLASS}`}
      />
    </EditorFrame>
  );
}

function ChartPreview({ title, chartType, rows }: { title: string; chartType: 'bar' | 'line'; rows: ChartCanvasState['rows'] }) {
  if (rows.length === 0) {
    return <p className="m-0 py-8 text-center text-body-small text-muted">Add a data row to preview the chart.</p>;
  }
  const width = 480;
  const height = 200;
  const padding = 24;
  const values = rows.map((row) => row.value);
  const max = Math.max(1, ...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  const innerWidth = width - padding * 2;
  const innerHeight = height - padding * 2;
  const xStep = rows.length > 1 ? innerWidth / (rows.length - 1) : 0;
  const yOf = (value: number) => padding + innerHeight - ((value - min) / span) * innerHeight;

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center">
      <svg role="img" aria-label={`${title} chart`} viewBox={`0 0 ${width} ${height}`} className="h-auto w-full max-w-xl">
        <line x1={padding} y1={yOf(0)} x2={width - padding} y2={yOf(0)} stroke="currentColor" strokeOpacity="0.25" />
        {chartType === 'bar' ? (
          rows.map((row, index) => {
            const slot = innerWidth / rows.length;
            const barWidth = Math.max(4, slot * 0.6);
            const x = padding + slot * index + (slot - barWidth) / 2;
            const y = yOf(row.value);
            const barHeight = Math.max(1, yOf(0) - y);
            return (
              <rect key={`${row.label}-${index}`} x={x} y={row.value >= 0 ? y : yOf(0)} width={barWidth} height={barHeight} rx={3} fill="var(--background-color-accent-emphasis)">
                <title>{`${row.label}: ${row.value}`}</title>
              </rect>
            );
          })
        ) : (
          <polyline
            fill="none"
            stroke="var(--background-color-accent-emphasis)"
            strokeWidth={2}
            points={rows.map((row, index) => `${rows.length > 1 ? padding + xStep * index : width / 2},${yOf(row.value)}`).join(' ')}
          />
        )}
      </svg>
      <ul aria-label="Chart labels" className="m-0 mt-2 flex max-w-xl flex-wrap justify-center gap-x-3 gap-y-1 p-0 text-caption text-muted">
        {rows.map((row, index) => (
          <li key={`${row.label}-${index}`} className="list-none">
            {row.label || `Row ${index + 1}`}: {row.value}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ChartEditor({ canvas }: { canvas: CanvasInstance }) {
  const { draft, update, flush } = usePersistedDraft<ChartCanvasState>(canvas, readChartState);
  const chartTypeOptions = [
    { value: 'bar', label: 'Bar' },
    { value: 'line', label: 'Line' },
  ];

  const setRow = (index: number, patch: Partial<ChartCanvasState['rows'][number]>) => {
    update({ ...draft, rows: draft.rows.map((row, i) => (i === index ? { ...row, ...patch } : row)) });
  };

  return (
    <EditorFrame footer="Changes save automatically.">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <input
          aria-label="Chart title"
          value={draft.title}
          placeholder="Chart title"
          onChange={(event) => update({ ...draft, title: event.target.value })}
          onBlur={flush}
          className={`${INPUT_CLASS} max-w-xs flex-1`}
        />
        <Select
          aria-label="Chart type"
          size="small"
          value={draft.chartType}
          options={chartTypeOptions}
          onChange={(value) => update({ ...draft, chartType: value === 'line' ? 'line' : 'bar' }, true)}
          className="w-28"
        />
        <Button
          size="small"
          onClick={() => update({ ...draft, rows: [...draft.rows, { label: `Item ${draft.rows.length + 1}`, value: 0 }] })}
        >
          Add row
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 gap-3">
        <div className="flex w-56 shrink-0 flex-col gap-1 overflow-y-auto">
          {draft.rows.length === 0 ? (
            <p className="m-0 text-body-small text-muted">No data rows yet.</p>
          ) : (
            draft.rows.map((row, index) => (
              <div key={index} className="flex items-center gap-1">
                <input
                  aria-label={`Label ${index + 1}`}
                  value={row.label}
                  placeholder="Label"
                  onChange={(event) => setRow(index, { label: event.target.value })}
                  onBlur={flush}
                  className={INPUT_CLASS}
                />
                <input
                  aria-label={`Value ${index + 1}`}
                  type="number"
                  value={Number.isFinite(row.value) ? row.value : 0}
                  onChange={(event) => setRow(index, { value: Number(event.target.value) || 0 })}
                  onBlur={flush}
                  className={`${INPUT_CLASS} w-20`}
                />
                <button
                  type="button"
                  aria-label={`Remove row ${index + 1}`}
                  onClick={() => update({ ...draft, rows: draft.rows.filter((_, i) => i !== index) }, true)}
                  className="shrink-0 rounded-small px-1.5 text-caption text-muted hover:bg-muted hover:text-danger"
                >
                  ×
                </button>
              </div>
            ))
          )}
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col rounded-medium border border-muted p-3">
          <h3 className="m-0 text-body-ui font-semibold text-default">{draft.title || 'Chart'}</h3>
          <ChartPreview title={draft.title || 'Chart'} chartType={draft.chartType} rows={draft.rows} />
        </div>
      </div>
    </EditorFrame>
  );
}

function GistEditor({ canvas }: { canvas: CanvasInstance }) {
  const { draft, update, flush } = usePersistedDraft<GistCanvasState>(canvas, readGistState);
  const [copied, setCopied] = useState(false);

  const copyContent = async () => {
    try {
      await navigator.clipboard.writeText(draft.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <EditorFrame
      footer={
        <div className="flex items-center justify-between gap-2">
          <span>Draft saved locally. Copy it to share.</span>
          <Button size="small" onClick={() => void copyContent()} disabled={!draft.content}>
            {copied ? 'Copied' : 'Copy content'}
          </Button>
        </div>
      }
    >
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <input
          aria-label="Filename"
          value={draft.filename}
          placeholder="filename.txt"
          onChange={(event) => update({ ...draft, filename: event.target.value })}
          onBlur={flush}
          className={`${INPUT_CLASS} w-56`}
        />
        <input
          aria-label="Description"
          value={draft.description}
          placeholder="Description (optional)"
          onChange={(event) => update({ ...draft, description: event.target.value })}
          onBlur={flush}
          className={`${INPUT_CLASS} flex-1`}
        />
      </div>
      <textarea
        aria-label="Gist content"
        value={draft.content}
        spellCheck={false}
        placeholder="Paste or write your snippet…"
        onChange={(event) => update({ ...draft, content: event.target.value })}
        onBlur={flush}
        className={`${TEXTAREA_CLASS} ${MONO_CLASS}`}
      />
    </EditorFrame>
  );
}

function normalizeBrowserUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

function BrowserEditor({ canvas }: { canvas: CanvasInstance }) {
  const { draft, update } = usePersistedDraft<BrowserCanvasState>(canvas, readBrowserState);
  const [address, setAddress] = useState(draft.url);
  const [error, setError] = useState<string | null>(null);

  const navigate = (event: FormEvent) => {
    event.preventDefault();
    const normalized = normalizeBrowserUrl(address);
    if (!normalized) {
      setError('Enter a valid http or https URL.');
      return;
    }
    setError(null);
    setAddress(normalized);
    update({ url: normalized }, true);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <form onSubmit={navigate} className="flex shrink-0 items-center gap-2 border-b border-muted p-2">
        <input
          aria-label="Address"
          value={address}
          placeholder="https://"
          onChange={(event) => {
            setAddress(event.target.value);
            if (error) setError(null);
          }}
          className={INPUT_CLASS}
        />
        <Button type="submit" size="small">
          Go
        </Button>
        {draft.url ? (
          <Button size="small" onClick={() => window.open(draft.url, '_blank', 'noopener,noreferrer')}>
            Open in browser
          </Button>
        ) : null}
      </form>
      {error ? (
        <p role="alert" className="m-0 px-3 py-2 text-body-small text-danger">
          {error}
        </p>
      ) : null}
      {draft.url ? (
        <iframe key={draft.url} title={draft.url} src={draft.url} className="min-h-0 flex-1 border-0 bg-default" />
      ) : (
        <div className="flex min-h-0 flex-1 items-center justify-center p-6 text-center text-body-ui text-muted">
          Enter a URL above to preview a web page.
        </div>
      )}
    </div>
  );
}

interface WorkspaceOption {
  id: string;
  name: string;
  path?: string;
}

function TerminalEditor({ canvas }: { canvas: CanvasInstance }) {
  const { draft, update } = usePersistedDraft<TerminalCanvasState>(canvas, readTerminalState);
  const [workspaces, setWorkspaces] = useState<WorkspaceOption[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await wsInvoke<{ workspaces?: WorkspaceOption[] }>(WORKSPACE_COMMANDS.listWorkspaces, {});
        if (!cancelled) setWorkspaces(Array.isArray(response?.workspaces) ? response.workspaces : []);
      } catch (error) {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : 'Could not load workspaces.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const selected = workspaces.find((workspace) => workspace.id === draft.workspaceId);
  const options = [
    { value: '', label: 'Terminal default directory' },
    ...workspaces.map((workspace) => ({ value: workspace.id, label: workspace.name })),
  ];

  const selectWorkspace = (workspaceId: string) => {
    const workspace = workspaces.find((entry) => entry.id === workspaceId);
    update({ workspaceId, cwd: workspace?.path ?? '' }, true);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-muted px-2 py-1.5">
        <span className="text-caption text-muted">Workspace</span>
        <Select aria-label="Terminal workspace" size="small" value={draft.workspaceId} options={options} onChange={selectWorkspace} className="w-64" />
        {selected?.path ? <span className="min-w-0 truncate text-caption text-muted">{selected.path}</span> : null}
        {loadError ? <span className="text-caption text-danger">{loadError}</span> : null}
      </div>
      <div className="min-h-0 flex-1">
        <TerminalPane workspaceId={draft.workspaceId || undefined} cwd={draft.cwd || undefined} />
      </div>
    </div>
  );
}

function SheetEditor({ canvas }: { canvas: CanvasInstance }) {
  const { draft, update, flush } = usePersistedDraft<ExcelCanvasState>(canvas, readExcelState);
  const columnCount = Math.max(...draft.rows.map((row) => row.length), 0);
  const columnLabels = Array.from({ length: columnCount }, (_, index) => String.fromCharCode(65 + index));

  const setCell = (rowIndex: number, columnIndex: number, value: string) => {
    const rows = draft.rows.map((row, r) => (r === rowIndex ? row.map((cell, c) => (c === columnIndex ? value : cell)) : row));
    update({ ...draft, rows });
  };

  const addRow = () => {
    const width = Math.max(columnCount, 4);
    update({ ...draft, rows: [...draft.rows, Array.from({ length: width }, () => '')] }, true);
  };

  const addColumn = () => {
    update({ ...draft, rows: draft.rows.map((row) => [...row, '']) }, true);
  };

  return (
    <EditorFrame footer="Changes save automatically.">
      <div className="flex shrink-0 items-center gap-2">
        <input
          aria-label="Sheet name"
          value={draft.sheetName}
          onChange={(event) => update({ ...draft, sheetName: event.target.value })}
          onBlur={flush}
          className={`${INPUT_CLASS} w-48`}
        />
        <Button size="small" onClick={addRow}>Add row</Button>
        <Button size="small" onClick={addColumn}>Add column</Button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto rounded-medium border border-default">
        <table className="w-full border-collapse text-body-small">
          <thead>
            <tr>
              <th className="w-10 border-b border-r border-default bg-muted p-1 text-caption font-semibold text-muted" />
              {columnLabels.map((label) => (
                <th key={label} className="min-w-24 border-b border-r border-default bg-muted p-1 text-caption font-semibold text-muted">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {draft.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                <td className="border-b border-r border-default bg-muted p-1 text-center text-caption text-muted tabular-nums">{rowIndex + 1}</td>
                {columnLabels.map((_, columnIndex) => (
                  <td key={columnIndex} className="border-b border-r border-default p-0">
                    <input
                      aria-label={`${columnLabels[columnIndex]}${rowIndex + 1}`}
                      value={row[columnIndex] ?? ''}
                      onChange={(event) => setCell(rowIndex, columnIndex, event.target.value)}
                      onBlur={flush}
                      className="h-8 w-full min-w-24 border-0 bg-transparent px-1.5 text-body-small text-default outline-none focus:bg-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </EditorFrame>
  );
}

function createSlideId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? `slide-${crypto.randomUUID()}` : `slide-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

function PresentationEditor({ canvas }: { canvas: CanvasInstance }) {
  const { draft, update, flush } = usePersistedDraft<PowerPointCanvasState>(canvas, readPowerPointState);
  const [activeId, setActiveId] = useState(draft.slides[0]?.id ?? '');
  const activeIndex = Math.max(0, draft.slides.findIndex((slide) => slide.id === activeId));
  const activeSlide = draft.slides[activeIndex] ?? draft.slides[0];

  const setSlide = (id: string, patch: Partial<PowerPointCanvasState['slides'][number]>) => {
    update({ ...draft, slides: draft.slides.map((slide) => (slide.id === id ? { ...slide, ...patch } : slide)) });
  };

  const addSlide = () => {
    const slide = { id: createSlideId(), title: '', body: '' };
    setActiveId(slide.id);
    update({ ...draft, slides: [...draft.slides, slide] }, true);
  };

  const removeSlide = (id: string) => {
    if (draft.slides.length <= 1) return;
    const slides = draft.slides.filter((slide) => slide.id !== id);
    if (activeId === id) setActiveId(slides[0]?.id ?? '');
    update({ ...draft, slides }, true);
  };

  if (!activeSlide) return null;

  return (
    <EditorFrame footer="Changes save automatically.">
      <div className="flex min-h-0 flex-1 gap-3">
        <div className="flex w-44 shrink-0 flex-col gap-1 overflow-y-auto">
          {draft.slides.map((slide, index) => (
            <div key={slide.id} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveId(slide.id)}
                className={`min-w-0 flex-1 truncate rounded-medium px-2 py-1.5 text-left text-body-small ${
                  slide.id === activeSlide.id ? 'bg-muted font-semibold text-default' : 'text-muted hover:bg-muted hover:text-default'
                }`}
              >
                {index + 1}. {slide.title || 'Untitled slide'}
              </button>
              {draft.slides.length > 1 ? (
                <button
                  type="button"
                  aria-label={`Remove slide ${index + 1}`}
                  onClick={() => removeSlide(slide.id)}
                  className="shrink-0 rounded-small px-1.5 text-caption text-muted hover:bg-muted hover:text-danger"
                >
                  ×
                </button>
              ) : null}
            </div>
          ))}
          <Button size="small" onClick={addSlide}>Add slide</Button>
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
          <input
            aria-label="Slide title"
            value={activeSlide.title}
            placeholder="Slide title"
            onChange={(event) => setSlide(activeSlide.id, { title: event.target.value })}
            onBlur={flush}
            className={`${INPUT_CLASS} shrink-0 text-title-small font-semibold`}
          />
          <textarea
            aria-label="Slide body"
            value={activeSlide.body}
            placeholder="Slide body…"
            onChange={(event) => setSlide(activeSlide.id, { body: event.target.value })}
            onBlur={flush}
            className={TEXTAREA_CLASS}
          />
        </div>
      </div>
    </EditorFrame>
  );
}

export function CanvasSurface({ canvas }: { canvas: CanvasInstance }) {
  switch (canvas.canvasId) {
    case 'document':
      return <DocumentEditor key={canvas.instanceId} canvas={canvas} variant="document" />;
    case 'word':
      return <DocumentEditor key={canvas.instanceId} canvas={canvas} variant="word" />;
    case 'editor':
      return <CodeEditor key={canvas.instanceId} canvas={canvas} />;
    case 'chart':
      return <ChartEditor key={canvas.instanceId} canvas={canvas} />;
    case 'gist':
      return <GistEditor key={canvas.instanceId} canvas={canvas} />;
    case 'browser':
      return <BrowserEditor key={canvas.instanceId} canvas={canvas} />;
    case 'terminal':
      return <TerminalEditor key={canvas.instanceId} canvas={canvas} />;
    case 'excel':
      return <SheetEditor key={canvas.instanceId} canvas={canvas} />;
    case 'powerpoint':
      return <PresentationEditor key={canvas.instanceId} canvas={canvas} />;
    default:
      return (
        <div className="flex min-h-0 flex-1 items-center justify-center p-6 text-body-ui text-muted">
          This canvas type is not supported.
        </div>
      );
  }
}

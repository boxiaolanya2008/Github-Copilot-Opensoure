import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createBlankArtifact } from './blankArtifact';
import { loadOfficeDocument, saveOfficeDocument } from './officeDocumentStorage';
import type { PowerPointArtifact, PptxDeck, PptxShape, PptxSlide } from './types';

export interface PptxSlideCanvasProps {
  artifact?: PowerPointArtifact;
  artifactVersion?: number;
  contentBase64?: string;
  readOnly?: boolean;
  suppressLoadingIndicator?: boolean;
  onLoadingChange?: (loading: boolean) => void;
  onDeckChange?: (deck: PptxDeck) => void;
}

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

const RESIZE_HANDLES: ResizeHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const HANDLE_POSITION: Record<ResizeHandle, { left: string; top: string; cursor: string }> = {
  nw: { left: '0%', top: '0%', cursor: 'nwse-resize' },
  n: { left: '50%', top: '0%', cursor: 'ns-resize' },
  ne: { left: '100%', top: '0%', cursor: 'nesw-resize' },
  e: { left: '100%', top: '50%', cursor: 'ew-resize' },
  se: { left: '100%', top: '100%', cursor: 'nwse-resize' },
  s: { left: '50%', top: '100%', cursor: 'ns-resize' },
  sw: { left: '0%', top: '100%', cursor: 'nesw-resize' },
  w: { left: '0%', top: '50%', cursor: 'ew-resize' },
};

const SHAPE_LABEL: Record<PptxShape['shape'], string> = {
  rect: 'Add rectangle',
  roundRect: 'Add rounded rectangle',
  ellipse: 'Add ellipse',
  text: 'Add text box',
};

function cloneDeck(deck: PptxDeck): PptxDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide) => ({ ...slide, shapes: slide.shapes.map((shape) => ({ ...shape })) })),
  };
}

function reindexSlides(slides: PptxSlide[]): PptxSlide[] {
  return slides.map((slide, index) => ({ ...slide, index }));
}

function parseHex(color: string | undefined, fallback: string): string {
  return color && /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : fallback;
}

interface DragState {
  kind: 'move' | 'resize';
  slideIndex: number;
  shapeId: string;
  handle?: ResizeHandle;
  startX: number;
  startY: number;
  origin: PptxShape;
  widthPx: number;
  heightPx: number;
}

export function PptxSlideCanvas({
  artifact,
  artifactVersion,
  contentBase64,
  readOnly = false,
  suppressLoadingIndicator = false,
  onLoadingChange,
  onDeckChange,
}: PptxSlideCanvasProps) {
  const source = artifact ?? createBlankArtifact('powerpoint');
  const [deck, setDeck] = useState<PptxDeck>(() =>
    cloneDeck(loadOfficeDocument<PptxDeck>('powerpoint', source.deck.id) ?? source.deck),
  );
  const [slideIndex, setSlideIndex] = useState(0);
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState<{ shapeId: string; draft: string } | null>(null);
  const [undoStack, setUndoStack] = useState<PptxDeck[]>([]);
  const [redoStack, setRedoStack] = useState<PptxDeck[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const deckRef = useRef(deck);
  deckRef.current = deck;
  const sourceKey = `${source.id}:${artifactVersion ?? source.metadata.version ?? 0}:${contentBase64 ? contentBase64.length : 0}`;

  useEffect(() => {
    setDeck(cloneDeck(loadOfficeDocument<PptxDeck>('powerpoint', source.deck.id) ?? source.deck));
    setSlideIndex(0);
    setSelectedShapeId(null);
    setEditingText(null);
    setUndoStack([]);
    setRedoStack([]);
    setError(null);
    setSaveError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceKey]);

  useEffect(() => {
    if (deck.slides.length === 0) return;
    saveOfficeDocument('powerpoint', deck.id, deck);
  }, [deck]);

  useEffect(() => {
    onLoadingChange?.(loading);
  }, [loading, onLoadingChange]);

  useEffect(() => {
    if (!loading) return;
    const frame = requestAnimationFrame(() => setLoading(false));
    return () => cancelAnimationFrame(frame);
  }, [loading, sourceKey]);

  const activeSlide = deck.slides[slideIndex] ?? deck.slides[0];
  const selectedShape = useMemo(
    () => activeSlide?.shapes.find((shape) => shape.id === selectedShapeId) ?? null,
    [activeSlide, selectedShapeId],
  );

  const commitDeck = useCallback(
    (next: PptxDeck) => {
      if (readOnly) return;
      setUndoStack((stack) => [...stack.slice(-49), cloneDeck(deckRef.current)]);
      setRedoStack([]);
      deckRef.current = next;
      setDeck(next);
      setSaving(false);
      setSaveError(saveOfficeDocument('powerpoint', next.id, next) ? null : 'Could not save this presentation.');
      onDeckChange?.(next);
    },
    [onDeckChange, readOnly],
  );

  const updateSlide = useCallback(
    (targetIndex: number, updater: (slide: PptxSlide) => PptxSlide) => {
      const base = cloneDeck(deckRef.current);
      base.slides = base.slides.map((slide, index) => (index === targetIndex ? updater(slide) : slide));
      commitDeck(base);
    },
    [commitDeck],
  );

  const undo = useCallback(() => {
    if (readOnly || undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setRedoStack((stack) => [...stack, cloneDeck(deckRef.current)]);
    setUndoStack((stack) => stack.slice(0, -1));
    deckRef.current = previous;
    setDeck(previous);
  }, [readOnly, undoStack]);

  const redo = useCallback(() => {
    if (readOnly || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((stack) => [...stack, cloneDeck(deckRef.current)]);
    setRedoStack((stack) => stack.slice(0, -1));
    deckRef.current = next;
    setDeck(next);
  }, [readOnly, redoStack]);

  const addShape = useCallback(
    (kind: PptxShape['shape']) => {
      if (readOnly || !activeSlide) return;
      const width = kind === 'text' ? Math.round(deck.widthPx * 0.4) : Math.round(deck.widthPx * 0.25);
      const height = kind === 'text' ? Math.round(deck.heightPx * 0.12) : Math.round(deck.heightPx * 0.22);
      const shape: PptxShape = {
        id: `shape-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: kind === 'text' ? 'text' : 'shape',
        shape: kind,
        x: Math.round((deck.widthPx - width) / 2),
        y: Math.round((deck.heightPx - height) / 2),
        cx: width,
        cy: height,
        text: kind === 'text' ? 'Text' : '',
        fill: kind === 'text' ? undefined : '#DDF4FF',
        line: kind === 'text' ? undefined : '#54AEFF',
        fontSize: kind === 'text' ? 24 : 18,
        color: '#1F2328',
        align: 'center',
      };
      updateSlide(slideIndex, (slide) => ({ ...slide, shapes: [...slide.shapes, shape] }));
      setSelectedShapeId(shape.id);
    },
    [activeSlide, deck.heightPx, deck.widthPx, readOnly, slideIndex, updateSlide],
  );

  const deleteSelected = useCallback(() => {
    if (readOnly || !selectedShapeId) return;
    updateSlide(slideIndex, (slide) => ({ ...slide, shapes: slide.shapes.filter((shape) => shape.id !== selectedShapeId) }));
    setSelectedShapeId(null);
  }, [readOnly, selectedShapeId, slideIndex, updateSlide]);

  const reorderSelected = useCallback(
    (target: 'front' | 'back') => {
      if (readOnly || !selectedShapeId) return;
      updateSlide(slideIndex, (slide) => {
        const index = slide.shapes.findIndex((shape) => shape.id === selectedShapeId);
        if (index < 0) return slide;
        const shapes = slide.shapes.slice();
        const [shape] = shapes.splice(index, 1);
        if (target === 'front') shapes.push(shape);
        else shapes.unshift(shape);
        return { ...slide, shapes };
      });
    },
    [readOnly, selectedShapeId, slideIndex, updateSlide],
  );

  const toggleTextStyle = useCallback(
    (mark: 'bold' | 'italic' | 'underline') => {
      if (readOnly || !selectedShapeId || !activeSlide) return;
      updateSlide(slideIndex, (slide) => ({
        ...slide,
        shapes: slide.shapes.map((shape) => (shape.id === selectedShapeId ? { ...shape, [mark]: !shape[mark] } : shape)),
      }));
    },
    [activeSlide, readOnly, selectedShapeId, slideIndex, updateSlide],
  );

  const commitShapeText = useCallback(() => {
    if (!editingText) return;
    const { shapeId, draft } = editingText;
    setEditingText(null);
    updateSlide(slideIndex, (slide) => ({
      ...slide,
      shapes: slide.shapes.map((shape) => (shape.id === shapeId ? { ...shape, text: draft } : shape)),
    }));
  }, [editingText, slideIndex, updateSlide]);

  const moveSlide = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (readOnly || fromIndex === toIndex) return;
      const target = Math.max(0, Math.min(deck.slides.length - 1, toIndex));
      const base = cloneDeck(deckRef.current);
      const next = base.slides.slice();
      const [moved] = next.splice(fromIndex, 1);
      next.splice(target, 0, moved);
      commitDeck({ ...base, slides: reindexSlides(next) });
      setSlideIndex(target);
      setSelectedShapeId(null);
    },
    [commitDeck, deck.slides.length, readOnly],
  );

  const startDrag = useCallback(
    (event: React.PointerEvent, shape: PptxShape, kind: DragState['kind'], handle?: ResizeHandle) => {
      if (readOnly) return;
      event.stopPropagation();
      event.preventDefault();
      setSelectedShapeId(shape.id);
      setEditingText((current) => (current && current.shapeId !== shape.id ? null : current));
      const stage = stageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      dragRef.current = {
        kind,
        slideIndex,
        shapeId: shape.id,
        handle,
        startX: event.clientX,
        startY: event.clientY,
        origin: { ...shape },
        widthPx: rect.width || deck.widthPx,
        heightPx: rect.height || deck.heightPx,
      };
      (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    },
    [deck.heightPx, deck.widthPx, readOnly, slideIndex],
  );

  const handleDragMove = useCallback((event: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = ((event.clientX - drag.startX) / drag.widthPx) * deckRef.current.widthPx;
    const dy = ((event.clientY - drag.startY) / drag.heightPx) * deckRef.current.heightPx;
    const base = cloneDeck(deckRef.current);
    const slide = base.slides[drag.slideIndex];
    if (!slide) return;
    const shape = slide.shapes.find((item) => item.id === drag.shapeId);
    if (!shape) return;
    if (drag.kind === 'move') {
      shape.x = Math.round(drag.origin.x + dx);
      shape.y = Math.round(drag.origin.y + dy);
    } else if (drag.handle) {
      const minSize = 24;
      let { x, y, cx, cy } = drag.origin;
      let right = x + cx;
      let bottom = y + cy;
      if (drag.handle.includes('w')) x = Math.round(drag.origin.x + dx);
      if (drag.handle.includes('e')) right = Math.round(drag.origin.x + cx + dx);
      if (drag.handle.includes('n')) y = Math.round(drag.origin.y + dy);
      if (drag.handle.includes('s')) bottom = Math.round(drag.origin.y + cy + dy);
      if (right - x < minSize) {
        if (drag.handle.includes('w')) x = right - minSize;
        else right = x + minSize;
      }
      if (bottom - y < minSize) {
        if (drag.handle.includes('n')) y = bottom - minSize;
        else bottom = y + minSize;
      }
      shape.x = x;
      shape.y = y;
      shape.cx = right - x;
      shape.cy = bottom - y;
    }
    setDeck(base);
  }, []);

  const handleDragEnd = useCallback(() => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    const finalDeck = cloneDeck(deckRef.current);
    const finalShape = finalDeck.slides[drag.slideIndex]?.shapes.find((shape) => shape.id === drag.shapeId);
    if (
      !finalShape ||
      (finalShape.x === drag.origin.x &&
        finalShape.y === drag.origin.y &&
        finalShape.cx === drag.origin.cx &&
        finalShape.cy === drag.origin.cy)
    ) {
      return;
    }
    const previous = cloneDeck(deckRef.current);
    const previousSlide = previous.slides[drag.slideIndex];
    if (!previousSlide) return;
    previousSlide.shapes = previousSlide.shapes.map((shape) =>
      shape.id === drag.shapeId ? { ...drag.origin } : shape,
    );
    setUndoStack((stack) => [...stack.slice(-49), previous]);
    setRedoStack([]);
    setSaving(false);
    setSaveError(saveOfficeDocument('powerpoint', finalDeck.id, finalDeck) ? null : 'Could not save this presentation.');
    onDeckChange?.(finalDeck);
  }, [onDeckChange]);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const meta = event.metaKey || event.ctrlKey;
      if (meta && (event.key === 'z' || event.key === 'Z')) {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (meta && (event.key === 'y' || event.key === 'Y')) {
        event.preventDefault();
        redo();
        return;
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (selectedShapeId) {
          event.preventDefault();
          deleteSelected();
        }
        return;
      }
      if (event.key === 'Escape') {
        setSelectedShapeId(null);
        setEditingText(null);
        return;
      }
      if (!selectedShapeId) {
        if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
          event.preventDefault();
          setSlideIndex((index) => Math.min(deck.slides.length - 1, index + 1));
          setSelectedShapeId(null);
        } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
          event.preventDefault();
          setSlideIndex((index) => Math.max(0, index - 1));
          setSelectedShapeId(null);
        }
        return;
      }
      const step = event.shiftKey ? 16 : 4;
      const delta: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      const move = delta[event.key];
      if (!move || readOnly) return;
      event.preventDefault();
      updateSlide(slideIndex, (slide) => ({
        ...slide,
        shapes: slide.shapes.map((shape) =>
          shape.id === selectedShapeId ? { ...shape, x: shape.x + move[0], y: shape.y + move[1] } : shape,
        ),
      }));
    },
    [deck.slides.length, deleteSelected, readOnly, redo, selectedShapeId, slideIndex, undo, updateSlide],
  );

  if (loading && !suppressLoadingIndicator) {
    return (
      <div className="flex h-full items-center justify-center bg-default text-muted">
        <span className="sr-only">Rendering presentation</span>
        <div className="text-body-small text-muted" aria-hidden="true">
          Loading presentation…
        </div>
      </div>
    );
  }

  if (error) {
    return <div className="flex h-full items-center justify-center bg-default p-6 text-center text-muted">{error}</div>;
  }

  if (!activeSlide) {
    return (
      <div className="flex h-full items-center justify-center bg-default p-6 text-center text-muted">
        This presentation has no slides.
      </div>
    );
  }

  const aspectRatio = deck.heightPx > 0 ? `${deck.widthPx} / ${deck.heightPx}` : '16 / 9';

  return (
    <section
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="flex h-full min-h-0 bg-default outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
      data-testid="pptx-canvas"
      aria-label={readOnly ? 'Slide preview' : 'Slide editor'}
    >
      <nav
        className="flex w-44 shrink-0 flex-col gap-2 overflow-y-auto border-r border-muted bg-muted p-2"
        aria-label="Slides"
      >
        {deck.slides.map((slide, index) => {
          const active = index === slideIndex;
          return (
            <div key={slide.id} className="group relative flex items-stretch gap-1">
              <button
                type="button"
                data-slide-index={index}
                onClick={() => {
                  setEditingText(null);
                  setSelectedShapeId(null);
                  setSlideIndex(index);
                }}
                aria-current={active ? 'true' : undefined}
                className="relative block min-w-0 flex-1 rounded-medium border p-1 text-left"
                style={{
                  borderColor: active ? 'var(--outline-color-focus-default)' : 'var(--borderColor-muted)',
                  background: 'var(--bgColor-default)',
                }}
              >
                <span className="mb-1 block px-0.5 text-body-small tabular-nums text-muted">{index + 1}</span>
                <span
                  className="block w-full overflow-hidden rounded-small border border-muted"
                  style={{ aspectRatio, background: slide.background ?? '#FFFFFF' }}
                >
                  <svg viewBox={`0 0 ${deck.widthPx} ${deck.heightPx}`} className="h-full w-full" role="img" aria-label={`Slide ${index + 1}`}>
                    {slide.shapes.map((shape) => {
                      const fill = parseHex(shape.fill, shape.kind === 'text' ? 'transparent' : '#E6EDF3');
                      const stroke = parseHex(shape.line, 'transparent');
                      if (shape.shape === 'ellipse') {
                        return (
                          <ellipse
                            key={shape.id}
                            cx={shape.x + shape.cx / 2}
                            cy={shape.y + shape.cy / 2}
                            rx={shape.cx / 2}
                            ry={shape.cy / 2}
                            fill={fill}
                            stroke={stroke}
                          />
                        );
                      }
                      if (shape.shape === 'text') {
                        return (
                          <text
                            key={shape.id}
                            x={shape.x}
                            y={shape.y + (shape.cy + (shape.fontSize ?? 18)) / 2}
                            fontSize={shape.fontSize ?? 18}
                            fontWeight={shape.bold ? 700 : 400}
                            fill={parseHex(shape.color, '#1F2328')}
                          >
                            {shape.text.split('\n')[0]}
                          </text>
                        );
                      }
                      return (
                        <rect
                          key={shape.id}
                          x={shape.x}
                          y={shape.y}
                          width={shape.cx}
                          height={shape.cy}
                          rx={shape.shape === 'roundRect' ? Math.min(shape.cx, shape.cy) * 0.12 : 0}
                          fill={fill}
                          stroke={stroke}
                        />
                      );
                    })}
                  </svg>
                </span>
              </button>
              {readOnly ? null : (
                <div className="flex flex-col justify-center gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                  <button
                    type="button"
                    aria-label="Move slide up"
                    disabled={index === 0}
                    onClick={() => moveSlide(index, index - 1)}
                    className="rounded-small border border-muted bg-default px-1 text-caption text-muted hover:bg-muted disabled:opacity-40"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label="Move slide down"
                    disabled={index === deck.slides.length - 1}
                    onClick={() => moveSlide(index, index + 1)}
                    className="rounded-small border border-muted bg-default px-1 text-caption text-muted hover:bg-muted disabled:opacity-40"
                  >
                    ↓
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </nav>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {readOnly ? null : (
          <div className="flex min-h-10 flex-wrap items-center gap-1 border-b border-muted bg-default px-3 py-1.5">
            {(['text', 'rect', 'roundRect', 'ellipse'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => addShape(kind)}
                className="rounded-medium border border-muted px-2 py-1 text-body-small text-default outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default"
              >
                {SHAPE_LABEL[kind]}
              </button>
            ))}
            <span className="mx-1 h-5 w-px shrink-0 bg-muted" aria-hidden="true" />
            {(['bold', 'italic', 'underline'] as const).map((mark) => (
              <button
                key={mark}
                type="button"
                aria-label={mark[0].toUpperCase() + mark.slice(1)}
                aria-pressed={!!selectedShape?.[mark]}
                disabled={!selectedShape}
                onClick={() => toggleTextStyle(mark)}
                className="rounded-medium border border-muted px-2 py-1 text-body-small text-default outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50"
              >
                {mark[0].toUpperCase() + mark.slice(1)}
              </button>
            ))}
            <span className="mx-1 h-5 w-px shrink-0 bg-muted" aria-hidden="true" />
            <button
              type="button"
              aria-label="Bring to front"
              disabled={!selectedShape}
              onClick={() => reorderSelected('front')}
              className="rounded-medium border border-muted px-2 py-1 text-body-small text-default outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50"
            >
              Bring to front
            </button>
            <button
              type="button"
              aria-label="Send to back"
              disabled={!selectedShape}
              onClick={() => reorderSelected('back')}
              className="rounded-medium border border-muted px-2 py-1 text-body-small text-default outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50"
            >
              Send to back
            </button>
            <button
              type="button"
              aria-label="Delete shape"
              disabled={!selectedShape}
              onClick={deleteSelected}
              className="rounded-medium border border-muted px-2 py-1 text-body-small text-danger outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50"
            >
              Delete
            </button>
          </div>
        )}
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-muted p-6">
          <div
            className="relative max-h-full w-full max-w-5xl overflow-hidden rounded-large border border-muted bg-default shadow-small"
            style={{ aspectRatio }}
            data-testid="pptx-slide"
            ref={stageRef}
            onPointerMove={handleDragMove}
            onPointerUp={handleDragEnd}
            onPointerCancel={handleDragEnd}
            onPointerDown={(event) => {
              if (event.target === event.currentTarget) {
                setSelectedShapeId(null);
                setEditingText(null);
              }
            }}
          >
            <div className="pointer-events-none absolute inset-0" style={{ background: activeSlide.background ?? '#FFFFFF' }} />
            {activeSlide.shapes.map((shape) => {
              const selected = shape.id === selectedShapeId && !readOnly;
              const isTextEditing = editingText?.shapeId === shape.id;
              const left = `${(shape.x / deck.widthPx) * 100}%`;
              const top = `${(shape.y / deck.heightPx) * 100}%`;
              const width = `${(shape.cx / deck.widthPx) * 100}%`;
              const height = `${(shape.cy / deck.heightPx) * 100}%`;
              const borderRadius = shape.shape === 'ellipse' ? '50%' : shape.shape === 'roundRect' ? '12px' : undefined;
              const alignItems = shape.align === 'left' ? 'flex-start' : shape.align === 'right' ? 'flex-end' : 'center';
              const textAlign = shape.align ?? 'center';
              return (
                <div
                  key={shape.id}
                  role="button"
                  tabIndex={-1}
                  aria-label={`${shape.kind === 'text' ? 'Text' : 'Shape'} ${shape.text || 'rectangle'}`}
                  onPointerDown={(event) => {
                    if (isTextEditing) return;
                    startDrag(event, shape, 'move');
                  }}
                  onDoubleClick={(event) => {
                    if (readOnly || shape.kind !== 'text') return;
                    event.stopPropagation();
                    setSelectedShapeId(shape.id);
                    setEditingText({ shapeId: shape.id, draft: shape.text });
                  }}
                  style={{
                    position: 'absolute',
                    left,
                    top,
                    width,
                    height,
                    background: shape.kind === 'text' ? 'transparent' : parseHex(shape.fill, '#E6EDF3'),
                    border: shape.kind === 'text' ? 'none' : `1.5px solid ${parseHex(shape.line, '#C4CDD5')}`,
                    borderRadius,
                    color: parseHex(shape.color, '#1F2328'),
                    display: 'flex',
                    alignItems,
                    justifyContent: shape.align === 'left' ? 'flex-start' : shape.align === 'right' ? 'flex-end' : 'center',
                    padding: shape.kind === 'text' ? 0 : 8,
                    cursor: readOnly ? 'default' : isTextEditing ? 'text' : 'move',
                    boxSizing: 'border-box',
                    outline: selected ? '2px solid var(--outline-color-focus-default)' : 'none',
                    fontSize: shape.fontSize ?? 18,
                    fontWeight: shape.bold ? 700 : 400,
                    fontStyle: shape.italic ? 'italic' : 'normal',
                    textDecoration: shape.underline ? 'underline' : 'none',
                    lineHeight: 1.25,
                    overflow: 'hidden',
                    userSelect: isTextEditing ? 'text' : 'none',
                  }}
                >
                  {isTextEditing ? (
                    <textarea
                      autoFocus
                      aria-label="Shape text editor"
                      value={editingText.draft}
                      onChange={(event) => setEditingText({ shapeId: shape.id, draft: event.target.value })}
                      onBlur={commitShapeText}
                      onPointerDown={(event) => event.stopPropagation()}
                      onKeyDown={(event) => {
                        event.stopPropagation();
                        if (event.key === 'Escape') {
                          event.preventDefault();
                          setEditingText(null);
                        } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                          event.preventDefault();
                          commitShapeText();
                        }
                      }}
                      className="h-full w-full resize-none bg-transparent outline-none"
                      style={{ color: 'inherit', fontSize: 'inherit', fontWeight: 'inherit', fontStyle: 'inherit', textAlign }}
                    />
                  ) : (
                    <span style={{ textAlign, whiteSpace: 'pre-wrap', width: shape.kind === 'text' ? '100%' : undefined }}>
                      {shape.text}
                    </span>
                  )}
                  {selected
                    ? RESIZE_HANDLES.map((handle) => (
                        <span
                          key={handle}
                          aria-hidden="true"
                          onPointerDown={(event) => startDrag(event, shape, 'resize', handle)}
                          style={{
                            position: 'absolute',
                            left: HANDLE_POSITION[handle].left,
                            top: HANDLE_POSITION[handle].top,
                            width: 8,
                            height: 8,
                            marginLeft: -4,
                            marginTop: -4,
                            background: 'var(--bgColor-default)',
                            border: '1.5px solid var(--outline-color-focus-default)',
                            borderRadius: 2,
                            cursor: HANDLE_POSITION[handle].cursor,
                            pointerEvents: 'auto',
                          }}
                        />
                      ))
                    : null}
                </div>
              );
            })}
          </div>
        </div>
        {activeSlide.notes ? (
          <div className="max-h-40 shrink-0 overflow-y-auto border-t border-muted bg-default px-6 py-3">
            <h3 className="mb-1 text-body-small font-semibold text-muted">Speaker notes</h3>
            {readOnly ? (
              <p className="whitespace-pre-wrap text-body-small text-default">{activeSlide.notes}</p>
            ) : (
              <textarea
                aria-label="Speaker notes"
                value={activeSlide.notes}
                onChange={(event) => {
                  const value = event.target.value;
                  updateSlide(slideIndex, (slide) => ({ ...slide, notes: value }));
                }}
                className="w-full resize-none bg-transparent text-body-small text-default outline-none"
                rows={2}
              />
            )}
          </div>
        ) : null}
        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-muted px-4 py-2 text-body-small text-muted">
          <span className="tabular-nums">
            Slide {slideIndex + 1} of {deck.slides.length}
          </span>
          <div className="flex items-center gap-3">
            {saving ? (
              <span className="flex items-center gap-1 text-muted">
                <span className="sr-only">Saving edit</span>
                Saving…
              </span>
            ) : null}
            {error || saveError ? (
              <span className="text-danger" role="alert">
                {error ?? saveError}
              </span>
            ) : null}
            {readOnly ? null : (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={undo}
                  disabled={undoStack.length === 0 || saving}
                  aria-label="Undo"
                  className="rounded-medium border border-muted px-2 py-1 outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Undo
                </button>
                <button
                  type="button"
                  onClick={redo}
                  disabled={redoStack.length === 0 || saving}
                  aria-label="Redo"
                  className="rounded-medium border border-muted px-2 py-1 outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Redo
                </button>
              </div>
            )}
          </div>
        </footer>
      </div>
    </section>
  );
}

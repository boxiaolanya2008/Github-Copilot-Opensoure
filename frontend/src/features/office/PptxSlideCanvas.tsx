import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { createDemoId, createDemoPptxState } from './officeDemoData';
import type {
  PptxCanvasState,
  PptxShape,
  PptxSlide,
  PptxSlideCanvasProps,
  PptxTextAlign,
} from './types';

const SLIDE_WIDTH = 960;
const SLIDE_HEIGHT = 540;
const THUMBNAIL_WIDTH = 144;
const THUMBNAIL_SCALE = THUMBNAIL_WIDTH / SLIDE_WIDTH;
const FONT_SIZE_OPTIONS = [14, 18, 24, 28, 32, 40, 48, 54, 60, 72];
const DEFAULT_TEXT_COLOR = '#1f2328';

function shapeStyle(shape: PptxShape): CSSProperties {
  return {
    left: `${shape.x}%`,
    top: `${shape.y}%`,
    width: `${shape.width}%`,
    height: `${shape.height}%`,
    fontSize: `${shape.fontSize}px`,
    fontWeight: shape.bold ? 700 : 400,
    fontStyle: shape.italic ? 'italic' : 'normal',
    color: shape.color ?? DEFAULT_TEXT_COLOR,
    backgroundColor: shape.fill ?? 'transparent',
    textAlign: shape.align ?? 'left',
  };
}

function ptLabel(fontSizePx: number): string {
  return `${Math.round(fontSizePx * 0.75)} pt`;
}

function createSlideShapes(layout: PptxSlide['layout']): PptxShape[] {
  if (layout === 'blank') {
    return [];
  }
  if (layout === 'title') {
    return [
      {
        id: createDemoId('shape'),
        kind: 'title',
        x: 8,
        y: 22,
        width: 84,
        height: 22,
        fontSize: 48,
        bold: true,
        color: DEFAULT_TEXT_COLOR,
        text: 'Slide title',
        align: 'left',
      },
      {
        id: createDemoId('shape'),
        kind: 'body',
        x: 8,
        y: 48,
        width: 84,
        height: 14,
        fontSize: 24,
        color: '#59636e',
        text: 'Subtitle',
        align: 'left',
      },
    ];
  }
  return [
    {
      id: createDemoId('shape'),
      kind: 'title',
      x: 8,
      y: 8,
      width: 84,
      height: 14,
      fontSize: 40,
      bold: true,
      color: DEFAULT_TEXT_COLOR,
      text: 'Slide title',
      align: 'left',
    },
    {
      id: createDemoId('shape'),
      kind: 'body',
      x: 8,
      y: 28,
      width: 84,
      height: 56,
      fontSize: 26,
      color: DEFAULT_TEXT_COLOR,
      text: 'Add your text here',
      align: 'left',
    },
  ];
}

function SlideThumbnail({ slide }: { slide: PptxSlide }) {
  return (
    <div className="pptx-thumbnail-surface" aria-hidden="true">
      <div
        className="pptx-thumbnail-slide"
        style={{
          width: SLIDE_WIDTH,
          height: SLIDE_HEIGHT,
          transform: `scale(${THUMBNAIL_SCALE})`,
        }}
      >
        {slide.shapes.map((shape) => (
          <div key={shape.id} className="pptx-shape pptx-shape--static" style={shapeStyle(shape)}>
            {shape.text}
          </div>
        ))}
      </div>
    </div>
  );
}

export function PptxSlideCanvas({
  title,
  state,
  defaultState,
  onStateChange,
  readOnly = false,
}: PptxSlideCanvasProps) {
  const [innerState, setInnerState] = useState<PptxCanvasState>(
    () => state ?? defaultState ?? createDemoPptxState(),
  );
  const stateRef = useRef(innerState);
  stateRef.current = innerState;

  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null);
  const [editingShapeId, setEditingShapeId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState('');
  const [scale, setScale] = useState(0.6);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const slideRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (state) {
      setInnerState(state);
      stateRef.current = state;
    }
  }, [state]);

  const activeSlide =
    innerState.slides.find((slide) => slide.id === innerState.activeSlideId) ?? innerState.slides[0];
  const selectedShape =
    activeSlide?.shapes.find((shape) => shape.id === selectedShapeId) ?? null;

  useEffect(() => {
    setSelectedShapeId(null);
    setEditingShapeId(null);
  }, [innerState.activeSlideId]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }
    const updateScale = () => {
      const width = viewport.clientWidth;
      if (width > 0) {
        setScale(width / SLIDE_WIDTH);
      }
    };
    updateScale();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateScale);
      return () => window.removeEventListener('resize', updateScale);
    }
    const observer = new ResizeObserver(updateScale);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  const commitState = (next: PptxCanvasState) => {
    stateRef.current = next;
    setInnerState(next);
    onStateChange?.(next);
  };

  const updateActiveSlide = (mutate: (slide: PptxSlide) => PptxSlide) => {
    const current = stateRef.current;
    const active =
      current.slides.find((slide) => slide.id === current.activeSlideId) ?? current.slides[0];
    if (!active) {
      return;
    }
    commitState({
      ...current,
      slides: current.slides.map((slide) => (slide.id === active.id ? mutate(slide) : slide)),
    });
  };

  const updateShape = (shapeId: string, patch: Partial<PptxShape>) => {
    updateActiveSlide((slide) => ({
      ...slide,
      shapes: slide.shapes.map((shape) => (shape.id === shapeId ? { ...shape, ...patch } : shape)),
    }));
  };

  const addSlide = () => {
    if (readOnly) {
      return;
    }
    const current = stateRef.current;
    const slide: PptxSlide = {
      id: createDemoId('slide'),
      title: `Slide ${current.slides.length + 1}`,
      layout: 'title-content',
      shapes: createSlideShapes('title-content'),
    };
    const activeIndex = current.slides.findIndex((item) => item.id === current.activeSlideId);
    const insertIndex = activeIndex >= 0 ? activeIndex + 1 : current.slides.length;
    const slides = [...current.slides];
    slides.splice(insertIndex, 0, slide);
    commitState({ slides, activeSlideId: slide.id });
  };

  const duplicateSlide = () => {
    if (readOnly || !activeSlide) {
      return;
    }
    const current = stateRef.current;
    const copy: PptxSlide = {
      ...activeSlide,
      id: createDemoId('slide'),
      title: `${activeSlide.title} copy`,
      shapes: activeSlide.shapes.map((shape) => ({ ...shape, id: createDemoId('shape') })),
    };
    const activeIndex = current.slides.findIndex((slide) => slide.id === activeSlide.id);
    const slides = [...current.slides];
    slides.splice(activeIndex + 1, 0, copy);
    commitState({ slides, activeSlideId: copy.id });
  };

  const deleteSlide = () => {
    if (readOnly || !activeSlide || stateRef.current.slides.length <= 1) {
      return;
    }
    const current = stateRef.current;
    const activeIndex = current.slides.findIndex((slide) => slide.id === activeSlide.id);
    const slides = current.slides.filter((slide) => slide.id !== activeSlide.id);
    const nextSlide = slides[Math.min(activeIndex, slides.length - 1)];
    commitState({ slides, activeSlideId: nextSlide.id });
  };

  const selectSlide = (slideId: string) => {
    if (slideId === innerState.activeSlideId) {
      return;
    }
    commitState({ ...stateRef.current, activeSlideId: slideId });
  };

  const updateSlideTitle = (nextTitle: string) => {
    if (readOnly) {
      return;
    }
    updateActiveSlide((slide) => ({ ...slide, title: nextTitle }));
  };

  const updateSlideNotes = (nextNotes: string) => {
    if (readOnly) {
      return;
    }
    updateActiveSlide((slide) => ({ ...slide, notes: nextNotes }));
  };

  const addTextBox = () => {
    if (readOnly || !activeSlide) {
      return;
    }
    const shape: PptxShape = {
      id: createDemoId('shape'),
      kind: 'text',
      x: 22,
      y: 40,
      width: 44,
      height: 14,
      fontSize: 28,
      color: DEFAULT_TEXT_COLOR,
      text: 'New text box',
      align: 'left',
    };
    updateActiveSlide((slide) => ({ ...slide, shapes: [...slide.shapes, shape] }));
    setSelectedShapeId(shape.id);
    frameRef.current?.focus({ preventScroll: true });
  };

  const deleteSelectedShape = () => {
    if (readOnly || !selectedShapeId || !activeSlide) {
      return;
    }
    updateActiveSlide((slide) => ({
      ...slide,
      shapes: slide.shapes.filter((shape) => shape.id !== selectedShapeId),
    }));
    setSelectedShapeId(null);
    setEditingShapeId(null);
  };

  const moveShapeOrder = (direction: 'forward' | 'backward') => {
    if (readOnly || !selectedShapeId || !activeSlide) {
      return;
    }
    updateActiveSlide((slide) => {
      const index = slide.shapes.findIndex((shape) => shape.id === selectedShapeId);
      if (index < 0) {
        return slide;
      }
      const targetIndex =
        direction === 'forward' ? Math.min(slide.shapes.length - 1, index + 1) : Math.max(0, index - 1);
      if (targetIndex === index) {
        return slide;
      }
      const shapes = [...slide.shapes];
      const [moved] = shapes.splice(index, 1);
      shapes.splice(targetIndex, 0, moved);
      return { ...slide, shapes };
    });
  };

  const alignSelectedShape = (align: PptxTextAlign) => {
    if (readOnly || !selectedShapeId) {
      return;
    }
    updateShape(selectedShapeId, { align });
  };

  const changeFontSize = (fontSize: number) => {
    if (readOnly || !selectedShapeId) {
      return;
    }
    updateShape(selectedShapeId, { fontSize: Math.min(120, Math.max(10, fontSize)) });
  };

  const startEditingShape = (shape: PptxShape) => {
    if (readOnly) {
      return;
    }
    setSelectedShapeId(shape.id);
    setEditingShapeId(shape.id);
    setDraftText(shape.text);
  };

  const commitShapeText = (shapeId: string) => {
    if (editingShapeId !== shapeId) {
      return;
    }
    updateShape(shapeId, { text: draftText });
    setEditingShapeId(null);
  };

  const handleShapePointerDown = (event: PointerEvent<HTMLDivElement>, shape: PptxShape) => {
    if (editingShapeId === shape.id) {
      return;
    }
    event.stopPropagation();
    setSelectedShapeId(shape.id);
    frameRef.current?.focus({ preventScroll: true });
    if (readOnly || event.button !== 0) {
      return;
    }
    const slideElement = slideRef.current;
    if (!slideElement) {
      return;
    }
    const rect = slideElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    event.preventDefault();
    const startClientX = event.clientX;
    const startClientY = event.clientY;
    const startX = shape.x;
    const startY = shape.y;

    const handleMove = (moveEvent: globalThis.PointerEvent) => {
      const rawX = startX + ((moveEvent.clientX - startClientX) / rect.width) * 100;
      const rawY = startY + ((moveEvent.clientY - startClientY) / rect.height) * 100;
      const nextX = Math.min(Math.max(0, rawX), 100 - shape.width);
      const nextY = Math.min(Math.max(0, rawY), 100 - shape.height);
      updateShape(shape.id, {
        x: Math.round(nextX * 10) / 10,
        y: Math.round(nextY * 10) / 10,
      });
    };
    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  const handleCanvasKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (editingShapeId) {
      return;
    }
    if (event.key === 'Escape') {
      setSelectedShapeId(null);
      return;
    }
    if (!selectedShape || readOnly) {
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      deleteSelectedShape();
      return;
    }
    const step = event.shiftKey ? 5 : 1;
    const nudge = (deltaX: number, deltaY: number) => {
      event.preventDefault();
      const nextX = Math.min(Math.max(0, selectedShape.x + deltaX), 100 - selectedShape.width);
      const nextY = Math.min(Math.max(0, selectedShape.y + deltaY), 100 - selectedShape.height);
      updateShape(selectedShape.id, { x: nextX, y: nextY });
    };
    if (event.key === 'ArrowLeft') nudge(-step, 0);
    if (event.key === 'ArrowRight') nudge(step, 0);
    if (event.key === 'ArrowUp') nudge(0, -step);
    if (event.key === 'ArrowDown') nudge(0, step);
  };

  const fontOptions = selectedShape && !FONT_SIZE_OPTIONS.includes(selectedShape.fontSize)
    ? [...FONT_SIZE_OPTIONS, selectedShape.fontSize].sort((left, right) => left - right)
    : FONT_SIZE_OPTIONS;

  return (
    <section className="office-canvas pptx-canvas" aria-label={title ?? 'Presentation'}>
      <header className="office-canvas-header">
        <span className="office-canvas-title">{title ?? 'Presentation'}</span>
        <span className="office-canvas-meta">
          {innerState.slides.length} {innerState.slides.length === 1 ? 'slide' : 'slides'}
          {selectedShape ? ` · ${Math.round(selectedShape.fontSize * 0.75)} pt` : ''}
        </span>
      </header>

      <div className="pptx-toolbar" role="toolbar" aria-label="Slide and shape actions">
        <div className="pptx-toolbar-group">
          <button type="button" className="office-button" disabled={readOnly} onClick={addSlide}>
            Add slide
          </button>
          <button
            type="button"
            className="office-button"
            disabled={readOnly || !activeSlide}
            onClick={duplicateSlide}
          >
            Duplicate
          </button>
          <button
            type="button"
            className="office-button"
            disabled={readOnly || !activeSlide || innerState.slides.length <= 1}
            onClick={deleteSlide}
          >
            Delete slide
          </button>
        </div>
        <div className="pptx-toolbar-group">
          <button
            type="button"
            className="office-button"
            disabled={readOnly || !activeSlide}
            onClick={addTextBox}
          >
            Add text box
          </button>
        </div>
        <div className="pptx-toolbar-group">
          <button
            type="button"
            className={
              selectedShape?.bold
                ? 'office-button office-button--toggle is-active'
                : 'office-button office-button--toggle'
            }
            aria-pressed={Boolean(selectedShape?.bold)}
            disabled={readOnly || !selectedShape}
            onClick={() => selectedShape && updateShape(selectedShape.id, { bold: !selectedShape.bold })}
          >
            B
          </button>
          <button
            type="button"
            className={
              selectedShape?.italic
                ? 'office-button office-button--toggle is-active'
                : 'office-button office-button--toggle'
            }
            aria-pressed={Boolean(selectedShape?.italic)}
            disabled={readOnly || !selectedShape}
            onClick={() =>
              selectedShape && updateShape(selectedShape.id, { italic: !selectedShape.italic })
            }
          >
            I
          </button>
          <select
            className="office-select"
            aria-label="Font size"
            disabled={readOnly || !selectedShape}
            value={selectedShape?.fontSize ?? ''}
            onChange={(event) => changeFontSize(Number(event.target.value))}
          >
            {!selectedShape ? <option value="">Font size</option> : null}
            {fontOptions.map((size) => (
              <option key={size} value={size}>
                {ptLabel(size)}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="office-button office-button--toggle"
            aria-label="Decrease font size"
            disabled={readOnly || !selectedShape}
            onClick={() => selectedShape && changeFontSize(selectedShape.fontSize - 2)}
          >
            A-
          </button>
          <button
            type="button"
            className="office-button office-button--toggle"
            aria-label="Increase font size"
            disabled={readOnly || !selectedShape}
            onClick={() => selectedShape && changeFontSize(selectedShape.fontSize + 2)}
          >
            A+
          </button>
        </div>
        <div className="pptx-toolbar-group">
          <button
            type="button"
            className={
              selectedShape?.align === 'left'
                ? 'office-button office-button--toggle is-active'
                : 'office-button office-button--toggle'
            }
            aria-label="Align left"
            disabled={readOnly || !selectedShape}
            onClick={() => alignSelectedShape('left')}
          >
            Left
          </button>
          <button
            type="button"
            className={
              selectedShape?.align === 'center'
                ? 'office-button office-button--toggle is-active'
                : 'office-button office-button--toggle'
            }
            aria-label="Align center"
            disabled={readOnly || !selectedShape}
            onClick={() => alignSelectedShape('center')}
          >
            Center
          </button>
          <button
            type="button"
            className={
              selectedShape?.align === 'right'
                ? 'office-button office-button--toggle is-active'
                : 'office-button office-button--toggle'
            }
            aria-label="Align right"
            disabled={readOnly || !selectedShape}
            onClick={() => alignSelectedShape('right')}
          >
            Right
          </button>
        </div>
        <div className="pptx-toolbar-group">
          <button
            type="button"
            className="office-button"
            disabled={readOnly || !selectedShape}
            onClick={() => moveShapeOrder('backward')}
          >
            Send backward
          </button>
          <button
            type="button"
            className="office-button"
            disabled={readOnly || !selectedShape}
            onClick={() => moveShapeOrder('forward')}
          >
            Bring forward
          </button>
          <button
            type="button"
            className="office-button office-button--danger"
            disabled={readOnly || !selectedShape}
            onClick={deleteSelectedShape}
          >
            Delete shape
          </button>
        </div>
      </div>

      <div className="pptx-workspace">
        <aside className="pptx-thumbnails" aria-label="Slides">
          {innerState.slides.map((slide, index) => (
            <div key={slide.id} className="pptx-thumbnail-item">
              <button
                type="button"
                className={
                  slide.id === innerState.activeSlideId
                    ? 'pptx-thumbnail-button is-active'
                    : 'pptx-thumbnail-button'
                }
                aria-label={`Slide ${index + 1}: ${slide.title}`}
                aria-current={slide.id === innerState.activeSlideId}
                onClick={() => selectSlide(slide.id)}
              >
                <span className="pptx-thumbnail-index">{index + 1}</span>
                <SlideThumbnail slide={slide} />
              </button>
            </div>
          ))}
        </aside>

        <div className="pptx-main">
          <div
            ref={frameRef}
            className="pptx-stage-frame"
            tabIndex={0}
            onKeyDown={handleCanvasKeyDown}
            aria-label="Slide canvas"
          >
            <div ref={viewportRef} className="pptx-slide-viewport">
              {activeSlide ? (
                <div
                  ref={slideRef}
                  className="pptx-slide"
                  style={{
                    width: SLIDE_WIDTH,
                    height: SLIDE_HEIGHT,
                    transform: `scale(${scale})`,
                  }}
                  onMouseDown={(event) => {
                    if (event.target === event.currentTarget) {
                      if (editingShapeId) {
                        commitShapeText(editingShapeId);
                      }
                      setSelectedShapeId(null);
                      frameRef.current?.focus({ preventScroll: true });
                    }
                  }}
                >
                  {activeSlide.shapes.map((shape) => {
                    const isSelected = shape.id === selectedShapeId;
                    const isEditing = shape.id === editingShapeId;
                    const classes = [
                      'pptx-shape',
                      isSelected ? 'is-selected' : '',
                      isEditing ? 'is-editing' : '',
                      shape.kind === 'body' ? 'pptx-shape--body' : '',
                    ]
                      .filter(Boolean)
                      .join(' ');
                    return (
                      <div
                        key={shape.id}
                        className={classes}
                        style={shapeStyle(shape)}
                        onPointerDown={(event) => handleShapePointerDown(event, shape)}
                        onDoubleClick={(event) => {
                          event.stopPropagation();
                          startEditingShape(shape);
                        }}
                      >
                        {isEditing ? (
                          <textarea
                            className="pptx-shape-editor"
                            aria-label="Edit shape text"
                            value={draftText}
                            autoFocus
                            onChange={(event) => setDraftText(event.target.value)}
                            onBlur={() => commitShapeText(shape.id)}
                            onKeyDown={(event) => {
                              if (event.key === 'Escape') {
                                event.preventDefault();
                                setEditingShapeId(null);
                                frameRef.current?.focus({ preventScroll: true });
                              } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                                event.preventDefault();
                                commitShapeText(shape.id);
                                frameRef.current?.focus({ preventScroll: true });
                              }
                            }}
                            onPointerDown={(event) => event.stopPropagation()}
                          />
                        ) : (
                          shape.text
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="office-empty-state">This deck has no slides yet.</div>
              )}
            </div>
          </div>

          {activeSlide ? (
            <div className="pptx-slide-meta">
              <label className="pptx-field">
                <span>Slide name</span>
                <input
                  className="office-input"
                  value={activeSlide.title}
                  readOnly={readOnly}
                  onChange={(event) => updateSlideTitle(event.target.value)}
                />
              </label>
              <label className="pptx-field pptx-field--notes">
                <span>Speaker notes</span>
                <textarea
                  className="pptx-notes"
                  rows={2}
                  value={activeSlide.notes ?? ''}
                  placeholder="Add speaker notes for this slide"
                  readOnly={readOnly}
                  onChange={(event) => updateSlideNotes(event.target.value)}
                />
              </label>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

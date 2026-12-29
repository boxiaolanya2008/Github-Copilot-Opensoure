import type { DragEvent } from 'react';
import { spaceWidgetCatalogEntry, type SpaceWidget, type SpaceWidgetConfig } from '@shared/domain/spaces';
import { SpaceWidgetBody } from './SpaceWidgetBody';

export type WidgetMoveDirection = 'up' | 'down' | 'left' | 'right';

export interface SpaceWidgetCardProps {
  widget: SpaceWidget;
  columnCount: number;
  columnSize: number;
  dragging: boolean;
  dropIndicator: 'before' | 'after' | null;
  onDragStart: (event: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  onDragOverCard: (event: DragEvent<HTMLElement>) => void;
  onDropCard: (event: DragEvent<HTMLElement>) => void;
  onMove: (direction: WidgetMoveDirection) => void;
  onRemove: () => void;
  onConfigChange: (patch: SpaceWidgetConfig, options?: { immediate?: boolean }) => void;
}

export function SpaceWidgetCard({
  widget,
  columnCount,
  columnSize,
  dragging,
  dropIndicator,
  onDragStart,
  onDragEnd,
  onDragOverCard,
  onDropCard,
  onMove,
  onRemove,
  onConfigChange,
}: SpaceWidgetCardProps) {
  const meta = spaceWidgetCatalogEntry(widget.kind);
  const className = [
    'space-widget-card',
    `space-widget-size-${meta.size}`,
    dragging ? 'is-dragging' : '',
    dropIndicator ? `is-drop-${dropIndicator}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <article
      className={className}
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOverCard}
      onDrop={onDropCard}
      data-widget-id={widget.id}
      data-widget-kind={widget.kind}
      aria-label={`${widget.title} widget`}
    >
      <header className="space-widget-header">
        <span className="space-widget-drag" aria-hidden="true" title="Drag to reorder">
          ⋮⋮
        </span>
        <span className="space-widget-icon" aria-hidden="true">
          {meta.icon}
        </span>
        <h3 className="space-widget-title">{widget.title}</h3>
        <div className="space-widget-actions">
          <button
            type="button"
            className="space-widget-mini-btn"
            aria-label={`Move ${widget.title} up`}
            title="Move up"
            disabled={widget.order === 0}
            onClick={() => onMove('up')}
          >
            ↑
          </button>
          <button
            type="button"
            className="space-widget-mini-btn"
            aria-label={`Move ${widget.title} down`}
            title="Move down"
            disabled={widget.order >= columnSize - 1}
            onClick={() => onMove('down')}
          >
            ↓
          </button>
          <button
            type="button"
            className="space-widget-mini-btn"
            aria-label={`Move ${widget.title} left`}
            title="Move to previous column"
            disabled={widget.column <= 0}
            onClick={() => onMove('left')}
          >
            ←
          </button>
          <button
            type="button"
            className="space-widget-mini-btn"
            aria-label={`Move ${widget.title} right`}
            title="Move to next column"
            disabled={widget.column >= columnCount - 1}
            onClick={() => onMove('right')}
          >
            →
          </button>
          <button
            type="button"
            className="space-widget-mini-btn is-danger"
            aria-label={`Remove ${widget.title}`}
            title="Remove widget"
            onClick={onRemove}
          >
            ×
          </button>
        </div>
      </header>
      <div className="space-widget-body">
        <SpaceWidgetBody widget={widget} onConfigChange={onConfigChange} />
      </div>
    </article>
  );
}

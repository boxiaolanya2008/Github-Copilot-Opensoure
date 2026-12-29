import { useMemo, useState, type DragEvent } from 'react';
import type { Space, SpaceWidget, SpaceWidgetCatalogEntry, SpaceWidgetKind } from '@shared/domain/spaces';
import { SpaceWidgetCard, type WidgetMoveDirection } from './SpaceWidgetCard';
import { SpaceWidgetSourceInstallDialog } from './SpaceWidgetSourceInstallDialog';
import { addWidget, dropWidget, moveWidget, removeWidget, updateWidgetConfig } from './spacesStore';

export interface SpaceCanvasProps {
  space: Space;
  catalog: SpaceWidgetCatalogEntry[];
  saving: boolean;
}

interface DropTarget {
  column: number;
  overWidgetId: string | null;
  after: boolean;
}

function widgetsInColumn(widgets: SpaceWidget[], column: number): SpaceWidget[] {
  return widgets.filter((widget) => widget.column === column).sort((left, right) => left.order - right.order);
}

function computeDropIndex(space: Space, draggingId: string, column: number, overWidgetId: string | null, after: boolean): number {
  const columnWidgets = widgetsInColumn(space.widgets, column);
  let index: number;
  if (overWidgetId) {
    const hoverIndex = columnWidgets.findIndex((widget) => widget.id === overWidgetId);
    index = hoverIndex < 0 ? columnWidgets.length : hoverIndex + (after ? 1 : 0);
  } else {
    index = columnWidgets.length;
  }
  const dragged = space.widgets.find((widget) => widget.id === draggingId);
  if (dragged && dragged.column === column) {
    const draggedIndex = columnWidgets.findIndex((widget) => widget.id === draggingId);
    if (draggedIndex >= 0 && draggedIndex < index) index -= 1;
  }
  return Math.max(0, index);
}

export function SpaceCanvas({ space, catalog, saving }: SpaceCanvasProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const [dialogColumn, setDialogColumn] = useState<number | null>(null);

  const columnIndices = useMemo(
    () => Array.from({ length: space.layout.columns }, (_, index) => index),
    [space.layout.columns],
  );

  const isWidgetDragging = draggingId !== null;

  const clearDrag = () => {
    setDraggingId(null);
    setDropTarget(null);
  };

  const handleWidgetDragStart = (event: DragEvent<HTMLElement>, widget: SpaceWidget) => {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', widget.id);
    setDraggingId(widget.id);
  };

  const handleWidgetDragOver = (event: DragEvent<HTMLElement>, widget: SpaceWidget) => {
    if (!draggingId) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    const rect = event.currentTarget.getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;
    setDropTarget({ column: widget.column, overWidgetId: widget.id, after });
  };

  const handleWidgetDrop = (event: DragEvent<HTMLElement>, widget: SpaceWidget) => {
    event.preventDefault();
    event.stopPropagation();
    const sourceId = draggingId ?? event.dataTransfer.getData('text/plain');
    if (!sourceId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;
    const index = computeDropIndex(space, sourceId, widget.column, widget.id, after);
    dropWidget(space.id, sourceId, widget.column, index);
    clearDrag();
  };

  const handleColumnDragOver = (event: DragEvent<HTMLElement>, column: number) => {
    if (!draggingId) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDropTarget({ column, overWidgetId: null, after: false });
  };

  const handleColumnDrop = (event: DragEvent<HTMLElement>, column: number) => {
    event.preventDefault();
    const sourceId = draggingId ?? event.dataTransfer.getData('text/plain');
    if (!sourceId) return;
    const index = computeDropIndex(space, sourceId, column, null, false);
    dropWidget(space.id, sourceId, column, index);
    clearDrag();
  };

  const handleInstall = (kind: SpaceWidgetKind, column: number) => {
    addWidget(space.id, kind, column);
  };

  const handleMove = (widgetId: string, direction: WidgetMoveDirection) => {
    moveWidget(space.id, widgetId, direction);
  };

  const handleRemove = (widgetId: string) => {
    removeWidget(space.id, widgetId);
  };

  const handleConfigChange = (widgetId: string, patch: Record<string, unknown>, options?: { immediate?: boolean }) => {
    updateWidgetConfig(space.id, widgetId, patch, options);
  };

  return (
    <div className="space-canvas" aria-busy={saving || undefined}>
      {space.widgets.length === 0 ? (
        <div className="space-canvas-empty">
          <h2>Build your space</h2>
          <p>Add widgets to track notes, tasks, metrics and activity for this space.</p>
          <button type="button" className="space-widget-btn is-primary" onClick={() => setDialogColumn(0)}>
            Add widget
          </button>
        </div>
      ) : (
        <div
          className="space-grid"
          style={{ gridTemplateColumns: `repeat(${space.layout.columns}, minmax(0, 1fr))` }}
          data-columns={space.layout.columns}
        >
          {columnIndices.map((column) => {
            const columnWidgets = widgetsInColumn(space.widgets, column);
            const columnActive = dropTarget?.column === column && dropTarget.overWidgetId === null;
            return (
              <section
                key={column}
                className={`space-column${columnActive ? ' is-drop-target' : ''}`}
                aria-label={`Column ${column + 1}`}
                onDragOver={(event) => handleColumnDragOver(event, column)}
                onDragLeave={(event) => {
                  if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
                  if (dropTarget?.column === column && dropTarget.overWidgetId === null) setDropTarget(null);
                }}
                onDrop={(event) => handleColumnDrop(event, column)}
              >
                <header className="space-column-header">
                  <span>Column {column + 1}</span>
                  <span className="space-column-count">{columnWidgets.length}</span>
                </header>
                <div className="space-column-widgets">
                  {columnWidgets.map((widget) => (
                    <SpaceWidgetCard
                      key={widget.id}
                      widget={widget}
                      columnCount={space.layout.columns}
                      columnSize={columnWidgets.length}
                      dragging={draggingId === widget.id}
                      dropIndicator={
                        dropTarget && dropTarget.overWidgetId === widget.id && dropTarget.column === widget.column
                          ? dropTarget.after
                            ? 'after'
                            : 'before'
                          : null
                      }
                      onDragStart={(event) => handleWidgetDragStart(event, widget)}
                      onDragEnd={clearDrag}
                      onDragOverCard={(event) => handleWidgetDragOver(event, widget)}
                      onDropCard={(event) => handleWidgetDrop(event, widget)}
                      onMove={(direction) => handleMove(widget.id, direction)}
                      onRemove={() => handleRemove(widget.id)}
                      onConfigChange={(patch, options) => handleConfigChange(widget.id, patch, options)}
                    />
                  ))}
                  {columnWidgets.length === 0 ? (
                    <div className="space-column-dropzone">{isWidgetDragging ? 'Drop widget here' : 'No widgets in this column'}</div>
                  ) : null}
                </div>
                <button type="button" className="space-column-add" onClick={() => setDialogColumn(column)}>
                  + Add widget
                </button>
              </section>
            );
          })}
        </div>
      )}

      <SpaceWidgetSourceInstallDialog
        open={dialogColumn !== null}
        spaceName={space.name}
        catalog={catalog}
        columns={space.layout.columns}
        defaultColumn={dialogColumn ?? 0}
        onClose={() => setDialogColumn(null)}
        onInstall={handleInstall}
      />
    </div>
  );
}

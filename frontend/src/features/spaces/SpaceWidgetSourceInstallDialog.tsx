import { useEffect, useState } from 'react';
import type { SpaceWidgetCatalogEntry, SpaceWidgetKind } from '@shared/domain/spaces';

export interface SpaceWidgetSourceInstallDialogProps {
  open: boolean;
  spaceName: string;
  catalog: SpaceWidgetCatalogEntry[];
  columns: number;
  defaultColumn: number;
  onClose: () => void;
  onInstall: (kind: SpaceWidgetKind, column: number) => void;
}

const SIZE_LABELS: Record<SpaceWidgetCatalogEntry['size'], string> = {
  small: 'Small',
  medium: 'Medium',
  wide: 'Wide',
};

export function SpaceWidgetSourceInstallDialog({
  open,
  spaceName,
  catalog,
  columns,
  defaultColumn,
  onClose,
  onInstall,
}: SpaceWidgetSourceInstallDialogProps) {
  const [selectedKind, setSelectedKind] = useState<SpaceWidgetKind | null>(null);
  const [column, setColumn] = useState(defaultColumn);

  useEffect(() => {
    if (!open) return;
    setSelectedKind(null);
    setColumn(Math.min(columns - 1, Math.max(0, defaultColumn)));
  }, [open, defaultColumn, columns]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const columnOptions = Array.from({ length: columns }, (_, index) => index);
  const selectedEntry = catalog.find((entry) => entry.kind === selectedKind) ?? null;

  return (
    <div
      className="space-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="space-dialog" role="dialog" aria-modal="true" aria-labelledby="space-install-dialog-title">
        <header className="space-dialog-header">
          <h2 id="space-install-dialog-title">Add widget</h2>
          <button type="button" className="space-widget-mini-btn" aria-label="Close add widget dialog" onClick={onClose}>
            ×
          </button>
        </header>
        <p className="space-dialog-subtitle">Choose a widget source to install on {spaceName}.</p>

        <div className="space-dialog-grid" role="listbox" aria-label="Widget sources">
          {catalog.length === 0 ? (
            <p className="space-widget-empty">Widget catalog is unavailable.</p>
          ) : (
            catalog.map((entry) => {
              const selected = entry.kind === selectedKind;
              return (
                <button
                  key={entry.kind}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`space-dialog-option${selected ? ' is-selected' : ''}`}
                  onClick={() => setSelectedKind(entry.kind)}
                  onDoubleClick={() => {
                    onInstall(entry.kind, column);
                    onClose();
                  }}
                >
                  <span className="space-dialog-option-icon" aria-hidden="true">
                    {entry.icon}
                  </span>
                  <span className="space-dialog-option-text">
                    <span className="space-dialog-option-title">
                      {entry.title}
                      <span className="space-dialog-option-size">{SIZE_LABELS[entry.size]}</span>
                    </span>
                    <span className="space-dialog-option-description">{entry.description}</span>
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="space-dialog-column-picker">
          <label htmlFor="space-install-column">Place in column</label>
          <select
            id="space-install-column"
            className="space-widget-select"
            value={column}
            onChange={(event) => setColumn(Number(event.target.value))}
          >
            {columnOptions.map((index) => (
              <option key={index} value={index}>
                Column {index + 1}
              </option>
            ))}
          </select>
        </div>

        <footer className="space-dialog-footer">
          <button type="button" className="space-widget-btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="space-widget-btn is-primary"
            disabled={!selectedEntry}
            onClick={() => {
              if (!selectedEntry) return;
              onInstall(selectedEntry.kind, column);
              onClose();
            }}
          >
            Add widget
          </button>
        </footer>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { SettingsButton } from '../settings/SettingsControls';
import { filterCatalogModels, selectAllModels, toggleModelSelection } from './catalogSelection';

export interface ModelCatalogDialogProps {
  open: boolean;
  models: readonly string[];
  onCancel: () => void;
  onConfirm: (selected: string[]) => void;
}

export function ModelCatalogDialog({ open, models, onCancel, onConfirm }: ModelCatalogDialogProps) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelected(selectAllModels(models));
  }, [open, models]);

  const filtered = useMemo(() => filterCatalogModels(models, query), [models, query]);
  const allFilteredSelected = filtered.length > 0 && filtered.every((model) => selected.includes(model));

  const handleSelectAll = () => {
    setSelected((current) => selectAllModels([...models.filter((model) => current.includes(model) || filtered.includes(model))]));
  };

  const handleClearAll = () => {
    const visible = new Set(filtered);
    setSelected((current) => current.filter((model) => !visible.has(model)));
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
      title="Browse catalog"
      width="large"
      footer={
        <>
          <SettingsButton data-testid="model-catalog-cancel" variant="invisible" onClick={onCancel}>
            Cancel
          </SettingsButton>
          <SettingsButton data-testid="model-catalog-confirm" variant="primary" onClick={() => onConfirm(selected)}>
            Add selected models
          </SettingsButton>
        </>
      }
    >
      <div className="flex flex-col gap-3" data-testid="model-catalog-dialog">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search models…"
          aria-label="Search models"
          data-testid="model-catalog-search"
          className="h-8 w-full rounded-medium border border-control-rest bg-default px-3 text-body-medium text-default placeholder:text-control-placeholder focus:outline-borderColor-accent-emphasis focus:outline-2 focus:-outline-offset-1"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-body-small text-muted" data-testid="model-catalog-count">
            {selected.length} of {models.length} selected
          </span>
          <div className="flex items-center gap-2">
            <SettingsButton data-testid="model-catalog-select-all" onClick={handleSelectAll} disabled={allFilteredSelected}>
              Select all
            </SettingsButton>
            <SettingsButton data-testid="model-catalog-clear-all" onClick={handleClearAll} disabled={selected.length === 0}>
              Clear all
            </SettingsButton>
          </div>
        </div>
        {filtered.length === 0 ? (
          <p className="py-4 text-body-ui text-muted">No models match the filter.</p>
        ) : (
          <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
            {filtered.map((model) => (
              <li key={model}>
                <label className="flex min-w-0 cursor-default items-center gap-2 rounded-medium px-2 py-1 hover:bg-control-transparent-hover">
                  <input
                    type="checkbox"
                    checked={selected.includes(model)}
                    onChange={() => setSelected((current) => toggleModelSelection(current, model))}
                    data-testid="model-catalog-item"
                    className="size-4 shrink-0"
                  />
                  <span className="min-w-0 truncate text-body-ui text-default">{model}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  );
}

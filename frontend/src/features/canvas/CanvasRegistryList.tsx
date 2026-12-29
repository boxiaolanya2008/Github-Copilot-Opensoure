import { useEffect, useMemo, useState } from 'react';
import type { CanvasRecord } from '@shared/domain/canvases';
import { cx } from '@/lib/utils';
import { loadCanvasRegistry, openCanvas, useCanvasStore } from '@/stores/canvasStore';
import { CanvasIcon } from './CanvasIcon';
import { CanvasEmptyState, CanvasErrorState, CanvasLoadingState } from './CanvasStates';

export interface CanvasRegistryListProps {
  spaceId?: string;
  onOpened?: (canvas: CanvasRecord) => void;
  className?: string;
}

export function CanvasRegistryList({ spaceId, onOpened, className }: CanvasRegistryListProps) {
  const registry = useCanvasStore((state) => state.registry);
  const registryLoading = useCanvasStore((state) => state.registryLoading);
  const registryError = useCanvasStore((state) => state.registryError);
  const opening = useCanvasStore((state) => state.opening);
  const openError = useCanvasStore((state) => state.error);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (registry.length === 0 && !registryLoading && !registryError) void loadCanvasRegistry();
  }, [registry.length, registryLoading, registryError]);

  const visibleTypes = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (normalized.length === 0) return registry;
    return registry.filter((descriptor) =>
      [descriptor.kind, descriptor.title, descriptor.description].some((field) => field.toLowerCase().includes(normalized)),
    );
  }, [registry, query]);

  const handleOpen = async (kind: string) => {
    const canvas = await openCanvas({ spaceId, kind });
    if (canvas) onOpened?.(canvas);
  };

  return (
    <section className={cx('canvas-registry', className)} aria-label="Canvas types">
      <div className="canvas-registry-toolbar">
        <input
          className="ui-input canvas-toolbar-grow"
          aria-label="Search canvas types"
          placeholder="Search canvas types…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button
          type="button"
          className="ui-btn ui-btn--sm"
          disabled={registryLoading}
          onClick={() => void loadCanvasRegistry()}
        >
          Refresh
        </button>
      </div>

      {registryError ? (
        <CanvasErrorState
          title="Canvas types unavailable"
          message={registryError}
          onRetry={() => void loadCanvasRegistry()}
        />
      ) : registryLoading && registry.length === 0 ? (
        <CanvasLoadingState label="Loading canvas types…" />
      ) : visibleTypes.length === 0 ? (
        <CanvasEmptyState
          title={registry.length === 0 ? 'No canvas types' : 'No matching canvas types'}
          description={
            registry.length === 0
              ? 'No canvas types are registered on the server.'
              : 'Try a different search term.'
          }
        />
      ) : (
        <div className="canvas-registry-grid">
          {visibleTypes.map((descriptor) => (
            <button
              key={descriptor.kind}
              type="button"
              className="canvas-registry-card"
              data-canvas-kind={descriptor.kind}
              disabled={opening}
              onClick={() => void handleOpen(descriptor.kind)}
            >
              <CanvasIcon icon={descriptor.icon} round />
              <span className="canvas-registry-card-body">
                <span className="canvas-registry-card-title">{descriptor.title}</span>
                <span className="canvas-registry-card-description">{descriptor.description}</span>
                {descriptor.fileExtensions && descriptor.fileExtensions.length > 0 ? (
                  <span className="canvas-registry-card-ext">
                    {descriptor.fileExtensions.map((extension) => (
                      <span className="ui-badge" key={extension}>
                        .{extension}
                      </span>
                    ))}
                  </span>
                ) : null}
              </span>
            </button>
          ))}
        </div>
      )}

      {openError ? (
        <div className="ui-banner ui-banner--danger" role="alert">
          {openError}
        </div>
      ) : null}
    </section>
  );
}

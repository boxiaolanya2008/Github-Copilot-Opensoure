import { useEffect, useMemo } from 'react';
import { resolveBuiltinArtwork, type CanvasRegistryEntry } from '@shared/domain/canvases';
import { canvasActions, canvasStore, useCanvasStore } from '@/stores/canvasStore';

export interface CanvasRegistryListProps {
  scope?: CanvasRegistryEntry['scope'];
  extensionId?: string;
  onOpen?: (entry: CanvasRegistryEntry) => void;
  className?: string;
}

export function CanvasRegistryList({ scope, extensionId, onOpen, className }: CanvasRegistryListProps) {
  const registry = useCanvasStore((state) => state.registry);

  useEffect(() => {
    if (!canvasStore.getState().registryLoaded) void canvasActions.refreshRegistry();
  }, []);

  const entries = useMemo(
    () =>
      registry.filter((entry) => {
        if (scope && entry.scope !== scope) return false;
        if (extensionId && entry.extensionId !== extensionId) return false;
        return true;
      }),
    [registry, scope, extensionId],
  );

  const openEntry = (entry: CanvasRegistryEntry) => {
    if (onOpen) {
      onOpen(entry);
      return;
    }
    void canvasActions.openCanvas({
      canvasId: entry.canvasId,
      extensionId: entry.extensionId,
      title: entry.displayName,
      url: entry.url,
      scope: entry.scope,
    });
  };

  return (
    <ul className={className ?? 'm-0 flex list-none flex-col gap-1 p-0'} data-canvas-registry="">
      {entries.map((entry) => {
        const artwork =
          resolveBuiltinArtwork({ scope: entry.scope, canvasId: entry.canvasId, extensionId: entry.extensionId }) ??
          (entry.icon ? { icon: entry.icon, iconTreatment: 'contained' as const } : undefined);
        return (
          <li key={`${entry.extensionId}:${entry.canvasId}`} className="contents">
            <button
              type="button"
              data-canvas-registry-entry={`${entry.extensionId}:${entry.canvasId}`}
              onClick={() => openEntry(entry)}
              className="flex w-full min-w-0 items-center gap-2 rounded-medium border border-muted bg-default px-3 py-2 text-left text-body-ui text-default hover:bg-muted focus-visible:outline-2 focus-visible:outline-focus-default"
            >
              {artwork ? (
                <img
                  src={artwork.icon}
                  alt=""
                  draggable={false}
                  className={`shrink-0 ${artwork.iconTreatment === 'contained' ? 'size-6 rounded-small object-contain' : 'size-6 rounded-small object-cover'}`}
                />
              ) : null}
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate font-semibold">{entry.displayName}</span>
                {entry.description ? <span className="truncate text-caption text-muted">{entry.description}</span> : null}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export default CanvasRegistryList;

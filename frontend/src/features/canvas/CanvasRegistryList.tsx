import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { appCanvasPath, resolveBuiltinArtwork, type CanvasRegistryEntry } from '@shared/domain/canvases';
import { canvasActions, canvasStore, useCanvasStore } from '@/stores/canvasStore';

export interface CanvasRegistryListProps {
  scope?: CanvasRegistryEntry['scope'];
  extensionId?: string;
  onOpen?: (entry: CanvasRegistryEntry) => void;
  className?: string;
}

export function CanvasRegistryList({ scope, extensionId, onOpen, className }: CanvasRegistryListProps) {
  const navigate = useNavigate();
  const registry = useCanvasStore((state) => state.registry);
  const [openingKey, setOpeningKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  const openEntry = async (entry: CanvasRegistryEntry) => {
    if (onOpen) {
      onOpen(entry);
      return;
    }
    const key = `${entry.extensionId}:${entry.canvasId}`;
    setOpeningKey(key);
    setError(null);
    try {
      const instance = await canvasActions.openCanvas({
        canvasId: entry.canvasId,
        extensionId: entry.extensionId,
        title: entry.displayName,
        scope: entry.scope,
      });
      navigate(appCanvasPath(instance.instanceId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open this canvas.');
    } finally {
      setOpeningKey(null);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {error ? (
        <p role="alert" className="m-0 text-body-small text-danger">
          {error}
        </p>
      ) : null}
      <ul className={className ?? 'm-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2 lg:grid-cols-3'}>
        {entries.map((entry) => {
          const artwork =
            resolveBuiltinArtwork({ scope: entry.scope, canvasId: entry.canvasId, extensionId: entry.extensionId }) ??
            (entry.icon ? { icon: entry.icon, iconTreatment: 'contained' as const } : undefined);
          const key = `${entry.extensionId}:${entry.canvasId}`;
          return (
            <li key={key} className="contents">
              <button
                type="button"
                data-canvas-registry-entry={key}
                disabled={openingKey === key}
                onClick={() => void openEntry(entry)}
                className="flex w-full min-w-0 items-start gap-2 rounded-medium border border-muted bg-default px-3 py-2 text-left text-body-ui text-default hover:bg-muted disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-focus-default"
              >
                {artwork ? (
                  <img
                    src={artwork.icon}
                    alt=""
                    width={24}
                    height={24}
                    draggable={false}
                    className={artwork.iconTreatment === 'contained' ? 'shrink-0 object-contain' : 'shrink-0 object-cover rounded-small'}
                  />
                ) : null}
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate font-semibold">{entry.displayName}</span>
                  {entry.description ? <span className="text-caption text-muted">{entry.description}</span> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default CanvasRegistryList;

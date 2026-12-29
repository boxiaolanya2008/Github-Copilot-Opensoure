import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  appCanvasPath,
  canvasTypeDefinition,
  resolveBuiltinArtwork,
  type CanvasInstance,
} from '@shared/domain/canvases';
import { canvasActions, canvasStore, useCanvasStore } from '@/stores/canvasStore';
import { Button, ConfirmDialog, Spinner } from '@/components/ui';
import { CanvasRegistryList } from './CanvasRegistryList';

function relativeTime(iso: string | undefined): string {
  if (!iso) return '';
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return '';
  const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function CanvasRowIcon({ canvas }: { canvas: CanvasInstance }) {
  const artwork = resolveBuiltinArtwork({ scope: 'builtin', canvasId: canvas.canvasId });
  if (!artwork) {
    return (
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 16 16" fill="currentColor" className="shrink-0 text-muted">
        <path d="M4.75 3.5a.25.25 0 0 0-.25.25v9.5c0 .138.112.25.25.25h6.5a.25.25 0 0 0 .25-.25v-9.5a.25.25 0 0 0-.25-.25h-6.5ZM3 3.75C3 2.784 3.784 2 4.75 2h6.5c.966 0 1.75.784 1.75 1.75v9.5A1.75 1.75 0 0 1 11.25 15h-6.5A1.75 1.75 0 0 1 3 13.25v-9.5Z" />
      </svg>
    );
  }
  return (
    <img
      src={artwork.icon}
      alt=""
      width={20}
      height={20}
      draggable={false}
      className={artwork.iconTreatment === 'contained' ? 'shrink-0 object-contain' : 'shrink-0 object-cover rounded-small'}
    />
  );
}

export function CanvasGalleryPage() {
  const navigate = useNavigate();
  const registry = useCanvasStore((state) => state.registry);
  const instances = useCanvasStore((state) => state.instances);
  const instanceOrder = useCanvasStore((state) => state.instanceOrder);
  const loading = useCanvasStore((state) => state.loading);
  const registryLoaded = useCanvasStore((state) => state.registryLoaded);
  const error = useCanvasStore((state) => state.error);
  const [deleteTarget, setDeleteTarget] = useState<CanvasInstance | null>(null);

  useEffect(() => {
    if (!canvasStore.getState().registryLoaded) void canvasActions.refreshRegistry();
    void canvasActions.refreshInstances();
  }, []);

  const openInstances = useMemo(
    () =>
      instanceOrder
        .map((id) => instances[id])
        .filter((instance): instance is CanvasInstance => Boolean(instance) && !instance.closedAt)
        .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)),
    [instanceOrder, instances],
  );

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-auto" data-canvas-gallery="">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-6">
        <header className="flex flex-col gap-1">
          <h1 className="m-0 text-title-large font-semibold text-default">Canvases</h1>
          <p className="m-0 text-body-ui text-muted">
            Create a canvas to write documents, edit code, build charts, browse the web, or run a terminal. Changes are saved automatically.
          </p>
        </header>

        {error ? (
          <p role="alert" className="m-0 rounded-medium border border-default px-3 py-2 text-body-small text-danger">
            {error}
          </p>
        ) : null}

        <section className="flex flex-col gap-3">
          <h2 className="m-0 text-title-small font-semibold text-default">New canvas</h2>
          {!registryLoaded && registry.length === 0 ? (
            <div className="flex items-center gap-2 text-body-small text-muted">
              <Spinner size="small" />
              <span>Loading canvas types…</span>
            </div>
          ) : registry.length === 0 ? (
            <p className="m-0 text-body-small text-muted">No canvas types are available.</p>
          ) : (
            <CanvasRegistryList />
          )}
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="m-0 text-title-small font-semibold text-default">Open canvases</h2>
            {loading ? <Spinner size="small" /> : null}
          </div>
          {openInstances.length === 0 ? (
            <div className="rounded-large border border-dashed border-default p-8 text-center text-body-ui text-muted" data-canvas-gallery-empty="">
              No open canvases yet. Pick a type above to create one.
            </div>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-1 p-0" aria-label="Open canvases">
              {openInstances.map((instance) => (
                <li
                  key={instance.instanceId}
                  data-canvas-gallery-item={instance.instanceId}
                  className="flex min-w-0 items-center gap-3 rounded-medium border border-muted bg-default px-3 py-2"
                >
                  <CanvasRowIcon canvas={instance} />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <Link to={appCanvasPath(instance.instanceId)} className="truncate text-body-ui font-semibold text-default hover:text-accent">
                      {instance.title}
                    </Link>
                    <span className="truncate text-caption text-muted">
                      {canvasTypeDefinition(instance.canvasId)?.displayName ?? instance.canvasId}
                      {instance.updatedAt ? ` · Updated ${relativeTime(instance.updatedAt)}` : ''}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button size="small" onClick={() => navigate(appCanvasPath(instance.instanceId))}>
                      Open
                    </Button>
                    <Button size="small" variant="danger" onClick={() => setDeleteTarget(instance)}>
                      Delete
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={deleteTarget ? `Delete ${deleteTarget.title}?` : 'Delete canvas?'}
        destructive
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={() => {
          if (deleteTarget) void canvasActions.deleteCanvas(deleteTarget.instanceId);
          setDeleteTarget(null);
        }}
      >
        This permanently removes the canvas and its saved content.
      </ConfirmDialog>
    </div>
  );
}

export default CanvasGalleryPage;

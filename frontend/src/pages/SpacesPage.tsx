import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  MAX_SPACE_COLUMNS,
  MAX_SPACE_DESCRIPTION_LENGTH,
  MAX_SPACE_NAME_LENGTH,
  MIN_SPACE_COLUMNS,
  type Space,
} from '@shared/domain/spaces';
import { SpaceCanvas } from '@/features/spaces/SpaceCanvas';
import { SpaceList } from '@/features/spaces/SpaceList';
import {
  clearSpacesError,
  createSpace,
  deleteSpace,
  loadCatalog,
  loadSpaces,
  refreshSpace,
  renameSpace,
  setSpaceColumns,
  updateSpaceDescription,
  useSpacesStore,
} from '@/features/spaces/spacesStore';
import '@/features/spaces/spaces.css';

function SpaceNameField({ space }: { space: Space }) {
  const [draft, setDraft] = useState(space.name);

  useEffect(() => {
    setDraft(space.name);
  }, [space.id, space.name]);

  const commit = () => {
    const next = draft.trim();
    if (!next) {
      setDraft(space.name);
      return;
    }
    if (next !== space.name) void renameSpace(space.id, next);
  };

  return (
    <input
      className="space-name-input"
      aria-label="Space name"
      maxLength={MAX_SPACE_NAME_LENGTH}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.currentTarget.blur();
        } else if (event.key === 'Escape') {
          setDraft(space.name);
          event.currentTarget.blur();
        }
      }}
    />
  );
}

function SpaceDescriptionField({ space }: { space: Space }) {
  const [draft, setDraft] = useState(space.description);

  useEffect(() => {
    setDraft(space.description);
  }, [space.id, space.description]);

  const commit = () => {
    const next = draft.trim();
    if (next === space.description) return;
    void updateSpaceDescription(space.id, next);
  };

  return (
    <input
      className="space-description-input"
      aria-label="Space description"
      placeholder="Add a short description"
      maxLength={MAX_SPACE_DESCRIPTION_LENGTH}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.currentTarget.blur();
        } else if (event.key === 'Escape') {
          setDraft(space.description);
          event.currentTarget.blur();
        }
      }}
    />
  );
}

export default function SpacesPage() {
  const { spaceId } = useParams<{ spaceId?: string }>();
  const navigate = useNavigate();

  const spaces = useSpacesStore((state) => state.spaces);
  const catalog = useSpacesStore((state) => state.catalog);
  const listStatus = useSpacesStore((state) => state.listStatus);
  const listError = useSpacesStore((state) => state.listError);
  const actionError = useSpacesStore((state) => state.actionError);
  const creating = useSpacesStore((state) => state.creating);
  const savingSpaceIds = useSpacesStore((state) => state.savingSpaceIds);
  const deletingSpaceIds = useSpacesStore((state) => state.deletingSpaceIds);
  const refreshingSpaceIds = useSpacesStore((state) => state.refreshingSpaceIds);
  const savedAtBySpace = useSpacesStore((state) => state.savedAtBySpace);

  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    void loadSpaces();
    void loadCatalog();
  }, []);

  useEffect(() => {
    if (listStatus !== 'ready' || spaceId || spaces.length === 0) return;
    navigate(`/spaces/${spaces[0].id}`, { replace: true });
  }, [listStatus, spaceId, spaces, navigate]);

  useEffect(() => {
    setConfirmingDelete(false);
  }, [spaceId]);

  const activeSpace = spaceId ? spaces.find((space) => space.id === spaceId) ?? null : null;
  const initialLoading = (listStatus === 'idle' || listStatus === 'loading') && spaces.length === 0;

  const handleCreate = async (name: string, description: string): Promise<Space | null> => {
    const created = await createSpace(name, description);
    if (created) navigate(`/spaces/${created.id}`);
    return created;
  };

  const handleDelete = async (space: Space) => {
    const ok = await deleteSpace(space.id);
    if (!ok) return;
    setConfirmingDelete(false);
    const remaining = spaces.filter((item) => item.id !== space.id);
    navigate(remaining.length > 0 ? `/spaces/${remaining[0].id}` : '/spaces', { replace: true });
  };

  const handleColumnsChange = (space: Space, delta: number) => {
    const next = Math.min(MAX_SPACE_COLUMNS, Math.max(MIN_SPACE_COLUMNS, space.layout.columns + delta));
    if (next === space.layout.columns) return;
    setSpaceColumns(space.id, next);
  };

  const saving = activeSpace ? savingSpaceIds.includes(activeSpace.id) : false;
  const refreshing = activeSpace ? refreshingSpaceIds.includes(activeSpace.id) : false;
  const deleting = activeSpace ? deletingSpaceIds.includes(activeSpace.id) : false;
  const savedAt = activeSpace ? savedAtBySpace[activeSpace.id] : undefined;

  return (
    <div className="spaces-page">
      <SpaceList
        spaces={spaces}
        activeSpaceId={activeSpace?.id ?? null}
        loading={listStatus === 'loading'}
        creating={creating}
        onCreate={handleCreate}
      />

      <section className="spaces-main" aria-label="Space canvas">
        {actionError ? (
          <div className="space-banner is-error" role="alert">
            <span>{actionError}</span>
            <button type="button" className="space-widget-btn" onClick={clearSpacesError}>
              Dismiss
            </button>
          </div>
        ) : null}

        {initialLoading ? (
          <div className="spaces-state" role="status">
            <span className="spaces-spinner" aria-hidden="true" />
            <p>Loading spaces…</p>
          </div>
        ) : listStatus === 'error' && spaces.length === 0 ? (
          <div className="spaces-state is-error" role="alert">
            <h2>Couldn’t load spaces</h2>
            <p>{listError ?? 'The backend did not respond.'}</p>
            <button type="button" className="space-widget-btn is-primary" onClick={() => void loadSpaces()}>
              Retry
            </button>
          </div>
        ) : !activeSpace ? (
          <div className="spaces-state">
            {spaces.length === 0 ? (
              <>
                <h2>No spaces yet</h2>
                <p>Create your first space from the sidebar to start arranging widgets.</p>
              </>
            ) : spaceId ? (
              <>
                <h2>Space not found</h2>
                <p>The space you opened no longer exists or could not be loaded.</p>
                <button
                  type="button"
                  className="space-widget-btn is-primary"
                  onClick={() => navigate(`/spaces/${spaces[0].id}`, { replace: true })}
                >
                  Open {spaces[0].name}
                </button>
              </>
            ) : (
              <p>Select a space from the sidebar.</p>
            )}
          </div>
        ) : (
          <>
            <header className="space-header">
              <div className="space-header-main">
                <SpaceNameField space={activeSpace} />
                <SpaceDescriptionField space={activeSpace} />
              </div>
              <div className="space-header-actions">
                <div className="space-columns-control" role="group" aria-label="Canvas columns">
                  <button
                    type="button"
                    className="space-widget-mini-btn"
                    aria-label="Remove column"
                    disabled={activeSpace.layout.columns <= MIN_SPACE_COLUMNS}
                    onClick={() => handleColumnsChange(activeSpace, -1)}
                  >
                    −
                  </button>
                  <span className="space-columns-value">
                    {activeSpace.layout.columns} {activeSpace.layout.columns === 1 ? 'column' : 'columns'}
                  </span>
                  <button
                    type="button"
                    className="space-widget-mini-btn"
                    aria-label="Add column"
                    disabled={activeSpace.layout.columns >= MAX_SPACE_COLUMNS}
                    onClick={() => handleColumnsChange(activeSpace, 1)}
                  >
                    +
                  </button>
                </div>
                <span className="space-save-status" role="status">
                  {saving ? 'Saving…' : savedAt ? `Saved ${new Date(savedAt).toLocaleTimeString()}` : 'Saved'}
                </span>
                <button
                  type="button"
                  className="space-widget-btn"
                  disabled={refreshing}
                  title="Reload space from backend"
                  onClick={() => void refreshSpace(activeSpace.id)}
                >
                  {refreshing ? 'Refreshing…' : 'Refresh'}
                </button>
                {confirmingDelete ? null : (
                  <button
                    type="button"
                    className="space-widget-btn is-danger"
                    onClick={() => setConfirmingDelete(true)}
                  >
                    Delete space
                  </button>
                )}
              </div>
              {confirmingDelete ? (
                <div className="space-delete-confirm" role="alertdialog" aria-label="Confirm delete space">
                  <span>
                    Delete “{activeSpace.name}” and all its widgets? This cannot be undone.
                  </span>
                  <div className="space-delete-confirm-actions">
                    <button type="button" className="space-widget-btn" onClick={() => setConfirmingDelete(false)}>
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="space-widget-btn is-danger-solid"
                      disabled={deleting}
                      onClick={() => void handleDelete(activeSpace)}
                    >
                      {deleting ? 'Deleting…' : 'Delete space'}
                    </button>
                  </div>
                </div>
              ) : null}
            </header>
            <SpaceCanvas space={activeSpace} catalog={catalog} saving={saving} />
          </>
        )}
      </section>
    </div>
  );
}

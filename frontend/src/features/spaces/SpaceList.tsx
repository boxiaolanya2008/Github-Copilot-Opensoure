import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { MAX_SPACE_DESCRIPTION_LENGTH, MAX_SPACE_NAME_LENGTH, type Space } from '@shared/domain/spaces';
import { pluralize } from '@/lib/utils';

export interface SpaceListProps {
  spaces: Space[];
  activeSpaceId: string | null;
  loading: boolean;
  creating: boolean;
  onCreate: (name: string, description: string) => Promise<Space | null>;
}

export function SpaceList({ spaces, activeSpaceId, loading, creating, onCreate }: SpaceListProps) {
  const [query, setQuery] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const visibleSpaces = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return spaces;
    return spaces.filter(
      (space) => space.name.toLowerCase().includes(needle) || space.description.toLowerCase().includes(needle),
    );
  }, [spaces, query]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || creating) return;
    const created = await onCreate(name.trim(), description.trim());
    if (created) {
      setName('');
      setDescription('');
      setComposerOpen(false);
    }
  };

  return (
    <aside className="space-list" aria-label="Spaces">
      <div className="space-list-header">
        <h1 className="space-list-title">Spaces</h1>
        <button
          type="button"
          className="space-widget-btn is-primary"
          onClick={() => setComposerOpen((open) => !open)}
          aria-expanded={composerOpen}
        >
          {composerOpen ? 'Close' : 'New space'}
        </button>
      </div>

      {composerOpen ? (
        <form className="space-list-composer" onSubmit={submit}>
          <input
            type="text"
            className="space-input"
            placeholder="Space name"
            aria-label="New space name"
            maxLength={MAX_SPACE_NAME_LENGTH}
            value={name}
            autoFocus
            onChange={(event) => setName(event.target.value)}
          />
          <input
            type="text"
            className="space-input"
            placeholder="Description (optional)"
            aria-label="New space description"
            maxLength={MAX_SPACE_DESCRIPTION_LENGTH}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
          <div className="space-list-composer-actions">
            <button
              type="button"
              className="space-widget-btn"
              onClick={() => {
                setComposerOpen(false);
                setName('');
                setDescription('');
              }}
            >
              Cancel
            </button>
            <button type="submit" className="space-widget-btn is-primary" disabled={!name.trim() || creating}>
              {creating ? 'Creating…' : 'Create space'}
            </button>
          </div>
        </form>
      ) : null}

      {spaces.length > 0 ? (
        <input
          type="search"
          className="space-input space-list-search"
          placeholder="Search spaces"
          aria-label="Search spaces"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      ) : null}

      <nav className="space-list-items">
        {loading && spaces.length === 0 ? (
          <div className="space-list-skeleton" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        ) : visibleSpaces.length === 0 ? (
          <p className="space-list-empty">
            {spaces.length === 0 ? 'No spaces yet. Create your first space to get started.' : 'No spaces match your search.'}
          </p>
        ) : (
          visibleSpaces.map((space) => (
            <Link
              key={space.id}
              to={`/spaces/${space.id}`}
              className={`space-list-item${space.id === activeSpaceId ? ' is-active' : ''}`}
              aria-current={space.id === activeSpaceId ? 'page' : undefined}
            >
              <span className="space-list-item-name">{space.name}</span>
              {space.description ? <span className="space-list-item-description">{space.description}</span> : null}
              <span className="space-list-item-meta">{pluralize(space.widgets.length, 'widget')}</span>
            </Link>
          ))
        )}
      </nav>
    </aside>
  );
}

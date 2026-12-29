import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { autonomyLabel, cloudProjectRoute, type CloudProject } from '@shared/domain/cloudProjects';

const ICON_GLYPHS: Record<string, string> = {
  cloud: '☁',
  rocket: '▲',
  bug: '●',
  shield: '⛨',
  sparkles: '✦',
  terminal: '⌘',
};

export interface CloudProjectListProps {
  projects: CloudProject[];
  selectedId: string | null;
  loading: boolean;
  loaded: boolean;
  error: string | null;
  onRetry: () => void;
  onCreate: () => void;
}

export function CloudProjectList({ projects, selectedId, loading, loaded, error, onRetry, onCreate }: CloudProjectListProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return projects;
    return projects.filter((project) => {
      const haystack = `${project.settings.name} ${project.repo} ${project.agent}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [projects, query]);

  return (
    <aside className="cloud-projects-sidebar" aria-label="Cloud project list">
      <div className="cloud-projects-sidebar-header">
        <div>
          <h1 className="cloud-projects-sidebar-title">Cloud projects</h1>
          <p className="cloud-projects-sidebar-subtitle">{projects.length} project{projects.length === 1 ? '' : 's'}</p>
        </div>
        <button type="button" className="ui-btn ui-btn--primary ui-btn--sm" onClick={onCreate} disabled={loading && !loaded}>
          New project
        </button>
      </div>

      <div className="cloud-projects-search">
        <input
          className="ui-input"
          type="search"
          value={query}
          placeholder="Search projects, repositories or agents"
          aria-label="Search cloud projects"
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      <div className="cloud-projects-list-scroll">
        {loading && !loaded ? (
          <div className="cloud-projects-skeletons" aria-label="Loading cloud projects">
            <div className="ui-skeleton" />
            <div className="ui-skeleton" />
            <div className="ui-skeleton" />
          </div>
        ) : error ? (
          <div className="ui-error" role="alert">
            <span>Couldn't load cloud projects</span>
            <span className="cloud-projects-error-detail">{error}</span>
            <button type="button" className="ui-btn ui-btn--sm" onClick={onRetry}>
              Try again
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="ui-empty">
            {projects.length === 0 ? (
              <>
                <span>No cloud projects yet</span>
                <span className="cloud-projects-empty-detail">
                  Pick repositories and start a project that works on them in the cloud.
                </span>
                <button type="button" className="ui-btn ui-btn--primary ui-btn--sm" onClick={onCreate}>
                  Set up your first project
                </button>
              </>
            ) : (
              <span>No projects match "{query.trim()}".</span>
            )}
          </div>
        ) : (
          <ul className="cloud-projects-list">
            {filtered.map((project) => {
              const active = project.id === selectedId;
              const glyph = ICON_GLYPHS[project.settings.appearance.icon] ?? '☁';
              return (
                <li key={project.id}>
                  <Link
                    to={cloudProjectRoute(project.repo, project.agent)}
                    className={`cloud-projects-list-item${active ? ' is-active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                  >
                    <span className={`cloud-projects-item-icon is-${project.settings.appearance.color}`} aria-hidden="true">
                      {glyph}
                    </span>
                    <span className="cloud-projects-item-body">
                      <span className="cloud-projects-item-name">{project.settings.name}</span>
                      <span className="cloud-projects-item-meta">
                        {project.repo} · {project.agent}
                      </span>
                      <span className="cloud-projects-item-badges">
                        <span className="ui-badge">{autonomyLabel(project.settings.autonomy)}</span>
                        {project.goals.metrics.length > 0 ? (
                          <span className="ui-badge ui-badge--accent">
                            {project.goals.metrics.length} metric{project.goals.metrics.length === 1 ? '' : 's'}
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}

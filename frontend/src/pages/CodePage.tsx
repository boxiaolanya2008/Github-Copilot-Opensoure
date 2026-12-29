import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { splitRepositorySplat } from '@shared/domain/repositories';
import {
  clearRepositorySearch,
  loadRepositories,
  repoKey,
  searchRepositoryCode,
  useRepositoryStore,
} from '@/stores/repositoryStore';
import { RepoCodeExplorer } from '@/features/repositories/RepoCodeExplorer';
import { RepositoryEmpty, RepositoryError, RepositoryLoading } from '@/features/repositories/StateViews';
import { repoBaseHref, repoSearchHref } from '@/features/repositories/paths';
import { pluralize } from '@/lib/utils';
import '@/features/repositories/repositories.css';

const ALL_REPOSITORIES = 'all';

export default function CodePage() {
  const params = useParams();
  const segments = splitRepositorySplat(params['*']);

  if (segments.length >= 2) {
    const owner = segments[0];
    const name = segments[1];
    const path = segments.slice(2).join('/');
    return (
      <div className="page stack repo-code-global">
        <nav className="repo-crumbs" aria-label="Breadcrumb">
          <Link to="/code">Code</Link>
          <span className="repo-crumb-sep" aria-hidden="true">
            /
          </span>
          <Link to={repoBaseHref(owner, name)}>
            {owner}/{name}
          </Link>
          {path ? (
            <>
              <span className="repo-crumb-sep" aria-hidden="true">
                /
              </span>
              <span>{path.split('/').pop()}</span>
            </>
          ) : null}
        </nav>
        <RepoCodeExplorer owner={owner} name={name} path={path} />
      </div>
    );
  }

  return <GlobalCodeSearch initialQuery={segments[0] ?? ''} />;
}

function GlobalCodeSearch({ initialQuery }: { initialQuery: string }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState(() => searchParams.get('q') ?? initialQuery);
  const [scope, setScope] = useState(ALL_REPOSITORIES);
  const [hasSearched, setHasSearched] = useState(false);

  const repositories = useRepositoryStore((state) => state.list);
  const listLoading = useRepositoryStore((state) => state.listLoading);
  const listError = useRepositoryStore((state) => state.listError);
  const results = useRepositoryStore((state) => state.searchResults);
  const searchLoading = useRepositoryStore((state) => state.searchLoading);
  const searchError = useRepositoryStore((state) => state.searchError);
  const searchedQuery = useRepositoryStore((state) => state.searchQuery);

  useEffect(() => {
    void loadRepositories();
  }, []);

  const runSearch = (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    if (!trimmed) {
      clearRepositorySearch();
      setHasSearched(false);
      setSearchParams({}, { replace: true });
      return;
    }
    setHasSearched(true);
    setSearchParams({ q: trimmed }, { replace: true });
    const [owner, name] = scope === ALL_REPOSITORIES ? [undefined, undefined] : scope.split('/');
    void searchRepositoryCode(trimmed, owner, name);
  };

  useEffect(() => {
    const preset = searchParams.get('q') ?? initialQuery;
    if (preset.trim()) runSearch(preset);
  }, []);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    runSearch(query);
  };

  return (
    <div className="page stack repo-code-search">
      <header className="page-header">
        <div>
          <h1>Code</h1>
          <p className="page-subtitle">Search files and browse repositories across the workspace.</p>
        </div>
      </header>

      <form className="repo-search-form" onSubmit={handleSubmit} role="search">
        <input
          type="search"
          className="ui-input repo-search-input"
          placeholder="Search code, file names and paths..."
          aria-label="Search code"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <select
          className="ui-select repo-search-scope"
          aria-label="Repository scope"
          value={scope}
          onChange={(event) => setScope(event.target.value)}
        >
          <option value={ALL_REPOSITORIES}>All repositories</option>
          {repositories.map((item) => (
            <option key={item.id} value={repoKey(item.owner, item.name)}>
              {item.owner}/{item.name}
            </option>
          ))}
        </select>
        <button type="submit" className="ui-btn ui-btn--primary" disabled={query.trim().length === 0}>
          {searchLoading ? 'Searching...' : 'Search'}
        </button>
      </form>

      {searchLoading ? (
        <RepositoryLoading label="Searching repositories..." />
      ) : searchError ? (
        <RepositoryError
          title="Code search failed"
          description={searchError}
          onRetry={() => runSearch(searchedQuery || query)}
        />
      ) : hasSearched && results.length === 0 ? (
        <RepositoryEmpty
          title={`No code matches "${searchedQuery || query.trim()}"`}
          description="Try a different query or repository scope."
        />
      ) : hasSearched ? (
        <section className="repo-search-results">
          <header className="repo-section-head">
            <h2 className="repo-section-title">Results</h2>
            <span className="subtle">
              {pluralize(results.length, 'match', 'matches')} for <span className="mono">{searchedQuery}</span>
            </span>
          </header>
          <ul className="repo-search-list">
            {results.map((hit) => (
              <li className="repo-search-hit" key={`${hit.owner}/${hit.name}:${hit.path}:${hit.line}:${hit.excerpt}`}>
                <div className="repo-search-hit-head">
                  <Link className="ui-badge" to={repoBaseHref(hit.owner, hit.name)}>
                    {hit.owner}/{hit.name}
                  </Link>
                  <Link className="mono repo-search-hit-path" to={repoSearchHref(hit.owner, hit.name, hit.path, hit.line)}>
                    {hit.path}
                    {hit.line > 1 ? `:${hit.line}` : ''}
                  </Link>
                  <span className="subtle">{hit.language}</span>
                </div>
                <code className="repo-search-hit-excerpt">{hit.excerpt}</code>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <section className="repo-browse-section stack">
          <header className="repo-section-head">
            <h2 className="repo-section-title">Browse repositories</h2>
            <span className="subtle">Open a repository to browse its files, branches and history.</span>
          </header>
          {listError && repositories.length === 0 ? (
            <RepositoryError
              title="Repositories could not be loaded"
              description={listError}
              onRetry={() => void loadRepositories(true)}
            />
          ) : listLoading && repositories.length === 0 ? (
            <RepositoryLoading label="Loading repositories..." />
          ) : repositories.length === 0 ? (
            <RepositoryEmpty
              title="No repositories yet"
              description="Create or add a repository from a repository page."
              action={
                <Link className="ui-btn ui-btn--sm" to="/commits">
                  Open commits
                </Link>
              }
            />
          ) : (
            <div className="grid-cards">
              {repositories.map((repository) => (
                <Link
                  key={repository.id}
                  className="ui-card ui-card--interactive repo-browse-card"
                  to={repoBaseHref(repository.owner, repository.name)}
                >
                  <div className="repo-browse-card-title">
                    <strong>
                      {repository.owner}/{repository.name}
                    </strong>
                    <span className="ui-badge">{repository.private ? 'Private' : 'Public'}</span>
                  </div>
                  <p className="repo-browse-card-description">
                    {repository.description || 'No description provided.'}
                  </p>
                  <div className="repo-browse-card-meta">
                    <span>{repository.language}</span>
                    <span>{repository.stars} stars</span>
                    <span className="mono">{repository.defaultBranch}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

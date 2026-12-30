import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, Dialog } from '@/components/ui';
import { PULL_REQUEST_FILTER_PRESETS, type PullRequestSummary } from '@shared/domain/pullRequests';
import { ChecksPill } from './ChecksPill';
import { BranchIcon, CommentIcon, PlusIcon, SearchIcon } from './icons';
import { PullRequestStatusIcon } from './PullRequestStatusIcon';
import { createPullRequest } from './api';
import { SignInPrompt } from './SignInPrompt';
import { errorMessage, loadPullRequests, usePullRequestsState } from './store';

const STATE_TABS: Array<{ value: 'open' | 'closed' | 'merged' | 'all'; label: string }> = [
  { value: 'open', label: 'Open' },
  { value: 'closed', label: 'Closed' },
  { value: 'merged', label: 'Merged' },
  { value: 'all', label: 'All' },
];

function parseRepo(raw: string): { owner: string; repo: string } | null {
  const trimmed = raw
    .trim()
    .replace(/^https?:\/\/[^/]+\//i, '')
    .replace(/\/+$/, '')
    .replace(/\.git$/i, '');
  const [owner, repo] = trimmed.split('/');
  if (!owner || !repo) return null;
  return { owner, repo };
}

export function PullRequestListView() {
  const params = useParams<{ owner?: string; repo?: string }>();
  const routeOwner = params.owner ?? '';
  const routeRepo = params.repo ?? '';
  const state = usePullRequestsState();
  const navigate = useNavigate();
  const [createOpen, setCreateOpen] = useState(false);
  const [searchDraft, setSearchDraft] = useState(state.query);

  useEffect(() => {
    void loadPullRequests({ owner: routeOwner, repo: routeRepo });
  }, [routeOwner, routeRepo]);

  const activeScoped = Boolean(routeOwner && routeRepo);
  const activeName = (() => {
    if (activeScoped) return `${routeOwner}/${routeRepo}`;
    const preset = PULL_REQUEST_FILTER_PRESETS.find((item) => item.query === state.query);
    if (preset) return preset.name;
    if (state.filterState === 'open' && !state.query) return 'Open pull requests';
    return 'Pull requests';
  })();

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    void loadPullRequests({ query: searchDraft.trim() });
  };

  const applyPreset = (query: string) => {
    setSearchDraft(query);
    const isMerged = query.includes('is:merged');
    void loadPullRequests({ query, filterState: isMerged ? 'all' : 'open' });
  };

  const applyState = (next: 'open' | 'closed' | 'merged' | 'all') => {
    void loadPullRequests({ filterState: next });
  };

  return (
    <div
      className="flex h-full min-h-0 min-w-0 flex-1 flex-col"
      data-testid="pr-list-page"
      data-my-work-detail-pane
      data-content-leading-inset=""
    >
      <header
        className="flex min-h-12 shrink-0 items-center gap-2 border-b border-muted bg-default py-2 pr-4 pl-[max(var(--content-leading-inset),16px)]"
        data-testid="pr-list-header"
        data-work-item-header
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
          <h1 className="min-w-0 truncate text-title-medium font-semibold text-default">Pull requests</h1>
          <span className="shrink-0 text-caption tabular-nums text-muted">{state.total}</span>
          {activeScoped ? (
            <span className="ml-2 truncate font-mono text-body-small text-muted">{activeName}</span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1.5" data-testid="pr-list-header-actions">
          <Button
            variant="primary"
            size="small"
            leadingVisual={<PlusIcon size={14} />}
            onClick={() => setCreateOpen(true)}
          >
            Create pull request
          </Button>
          <div aria-hidden="true" className="hidden shrink-0" data-window-caption-spacer="" />
        </div>
      </header>

      <div className="flex shrink-0 flex-col gap-2 border-b border-muted bg-default px-4 py-2" data-testid="pr-list-toolbar">
        <div className="flex flex-wrap items-center gap-2" data-testid="pr-list-toolbar-row">
          <form
            onSubmit={submitSearch}
            className="relative flex min-w-48 flex-1 basis-48 items-center"
            data-testid="pr-list-search-form"
          >
            <SearchIcon size={14} className="pointer-events-none absolute left-2 text-muted" />
            <input
              value={searchDraft}
              onChange={(event) => setSearchDraft(event.target.value)}
              placeholder="Search pull requests…"
              aria-label="Search pull requests"
              data-testid="pr-list-search-input"
              className="h-7 w-full rounded-medium border border-muted bg-muted pl-7 pr-2 text-body-ui text-default outline-none placeholder:text-muted focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
            />
          </form>
          <div
            className="flex max-w-full shrink-0 flex-wrap items-center gap-0.5 rounded-medium border border-muted p-0.5"
            role="tablist"
            aria-label="Pull request state"
            data-testid="pr-list-state-tabs"
          >
            {STATE_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={state.filterState === tab.value && !state.query}
                data-testid={`pr-state-tab-${tab.value}`}
                onClick={() => applyState(tab.value)}
                className={`h-6 rounded-small px-2 text-caption font-medium ${
                  state.filterState === tab.value && !state.query ? 'bg-muted text-default' : 'text-muted hover:text-default'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5" data-testid="pr-list-presets">
          {PULL_REQUEST_FILTER_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              data-testid={`pr-list-preset-${preset.name.toLowerCase().replace(/\s+/g, '-')}`}
              onClick={() => applyPreset(preset.query)}
              className={`inline-flex h-6 items-center rounded-full border border-muted px-2 text-caption ${
                state.query === preset.query ? 'bg-muted text-default' : 'text-muted hover:text-default'
              }`}
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto" data-testid="pr-list-content">
        {state.listLoading && state.items.length === 0 ? (
          <div className="flex h-full items-center justify-center px-6 py-8 text-caption text-muted">Loading…</div>
        ) : state.listError ? (
          state.listErrorCode === 'github_unauthorized' ? (
            <SignInPrompt onRetry={() => void loadPullRequests()} />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-6 py-8 text-center">
              <p className="text-body-medium font-medium text-default">
                {state.listErrorCode === 'github_rate_limited' ? 'GitHub rate limit reached' : "Couldn't load pull requests"}
              </p>
              <p className="max-w-full text-body-small text-muted" data-selectable="true">
                {state.listError}
              </p>
              {state.listErrorCode === 'github_rate_limited' ? (
                <p className="text-caption text-muted">Wait a few minutes before trying again.</p>
              ) : null}
              <button
                type="button"
                className="h-7 rounded-medium border border-muted px-3 text-body-small text-default hover:bg-muted"
                onClick={() => void loadPullRequests()}
              >
                Try again
              </button>
            </div>
          )
        ) : state.items.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-1.5 px-6 py-8 text-center">
            <p className="text-body-ui text-muted">
              {state.query ? `No items match "${activeName}".` : 'No pull requests'}
            </p>
            <p className="text-caption text-muted">
              {state.query
                ? 'Try a different search or filter.'
                : activeScoped
                  ? 'This repository has no pull requests for this filter.'
                  : 'Pull requests from your GitHub repositories will appear here.'}
            </p>
          </div>
        ) : (
          <ul className="flex flex-col" aria-label="Pull requests">
            {state.items.map((item) => (
              <PullRequestRow key={`${item.repoFullName}#${item.number}`} item={item} />
            ))}
          </ul>
        )}
      </div>

      {createOpen ? (
        <CreatePullRequestDialog
          defaultOwner={routeOwner}
          defaultRepo={routeRepo}
          onClose={() => setCreateOpen(false)}
          onCreated={(created) => {
            setCreateOpen(false);
            navigate(`/${created.owner}/${created.repo}/pulls/${created.number}`);
          }}
        />
      ) : null}
    </div>
  );
}

function PullRequestRow({ item }: { item: PullRequestSummary }) {
  const detailPath = item.owner !== 'unknown' && item.repo !== 'unknown' ? `/${item.owner}/${item.repo}/pulls/${item.number}` : `/pulls/${item.number}`;
  return (
    <li className="border-b border-muted">
      <Link
        to={detailPath}
        className="flex w-full items-start gap-2 px-4 py-2.5 text-left transition-colors hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
      >
        <span className="mt-0.5 flex shrink-0">
          <PullRequestStatusIcon state={item.state} size={16} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex min-w-0 items-start justify-between gap-2">
            <span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
              <span className="truncate text-body-ui font-medium text-default">{item.title}</span>
              <span className="shrink-0 text-caption tabular-nums text-muted">#{item.number}</span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <ChecksPill checks={item.checks} />
              {item.commentsCount > 0 ? (
                <span className="inline-flex items-center gap-1 text-caption tabular-nums text-muted" aria-label={`${item.commentsCount} comments`}>
                  <CommentIcon size={12} />
                  {item.commentsCount}
                </span>
              ) : null}
            </span>
          </span>
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-caption text-muted">
            <span className="truncate font-mono">{item.repoFullName}</span>
            {item.headRef || item.baseRef ? (
              <span className="inline-flex min-w-0 items-center gap-1">
                <BranchIcon size={12} className="shrink-0" />
                <span className="truncate">{item.headRef}</span>
                <span>→</span>
                <span className="truncate">{item.baseRef}</span>
              </span>
            ) : null}
            <span>opened by {item.authorLogin}</span>
            {item.state === 'draft' ? (
              <span className="rounded-full border border-muted px-1.5 text-[11px] leading-4 text-muted">Draft</span>
            ) : null}
            {item.labels.map((label) => (
              <span
                key={label.name}
                className="rounded-full border border-muted px-1.5 text-[11px] leading-4 text-muted"
              >
                {label.name}
              </span>
            ))}
          </span>
        </span>
      </Link>
    </li>
  );
}

interface CreatePullRequestDialogProps {
  defaultOwner: string;
  defaultRepo: string;
  onClose: () => void;
  onCreated: (created: { number: number; owner: string; repo: string }) => void;
}

function CreatePullRequestDialog({ defaultOwner, defaultRepo, onClose, onCreated }: CreatePullRequestDialogProps) {
  const [repository, setRepository] = useState(defaultOwner && defaultRepo ? `${defaultOwner}/${defaultRepo}` : '');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [headRef, setHeadRef] = useState('');
  const [baseRef, setBaseRef] = useState('main');
  const [draft, setDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseRepo(repository);
    if (!parsed) {
      setError('Repository must use the owner/repo format.');
      return;
    }
    if (!title.trim()) {
      setError('Pull request title is required.');
      return;
    }
    if (!headRef.trim()) {
      setError('Choose a branch to compare against the base branch.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await createPullRequest({
        owner: parsed.owner,
        repo: parsed.repo,
        title: title.trim(),
        body,
        headRef: headRef.trim(),
        baseRef: baseRef.trim() || 'main',
        draft,
      });
      onCreated({ number: created.number, owner: created.owner, repo: created.repo });
    } catch (err) {
      setError(errorMessage(err));
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !submitting) onClose();
      }}
      title={draft ? 'Create draft pull request' : 'Create pull request'}
      width="large"
      footer={
        <>
          <Button variant="default" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="create-pull-request-form" disabled={submitting}>
            {submitting ? 'Creating…' : draft ? 'Create draft pull request' : 'Create pull request'}
          </Button>
        </>
      }
    >
      <form id="create-pull-request-form" onSubmit={submit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-body-small text-default">
          <span className="font-medium">Repository</span>
          <input
            value={repository}
            onChange={(event) => setRepository(event.target.value)}
            placeholder="owner/repo"
            className="h-8 rounded-medium border border-muted bg-default px-2 text-body-ui outline-none focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
          />
        </label>
        <label className="flex flex-col gap-1 text-body-small text-default">
          <span className="font-medium">Title</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Pull request title"
            autoFocus
            className="h-8 rounded-medium border border-muted bg-default px-2 text-body-ui outline-none focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
          />
        </label>
        <label className="flex flex-col gap-1 text-body-small text-default">
          <span className="font-medium">Description</span>
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Add a description"
            rows={5}
            className="resize-y rounded-medium border border-muted bg-default px-2 py-1.5 text-body-ui outline-none focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-body-small text-default">
            <span className="font-medium">Base branch</span>
            <input
              value={baseRef}
              onChange={(event) => setBaseRef(event.target.value)}
              className="h-8 rounded-medium border border-muted bg-default px-2 font-mono text-body-small outline-none focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
            />
          </label>
          <label className="flex flex-col gap-1 text-body-small text-default">
            <span className="font-medium">Compare branch</span>
            <input
              value={headRef}
              onChange={(event) => setHeadRef(event.target.value)}
              placeholder="branch name"
              className="h-8 rounded-medium border border-muted bg-default px-2 font-mono text-body-small outline-none focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default"
            />
          </label>
        </div>
        <label className="flex items-center gap-2 text-body-small text-default">
          <input type="checkbox" checked={draft} onChange={(event) => setDraft(event.target.checked)} />
          Create draft
        </label>
        {error ? (
          <p className="rounded-medium border border-muted bg-danger-muted px-2 py-1.5 text-body-small text-danger">{error}</p>
        ) : null}
      </form>
    </Dialog>
  );
}

export default PullRequestListView;

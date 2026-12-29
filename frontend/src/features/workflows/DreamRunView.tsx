import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  describeDreamRunStatus,
  describeDreamScope,
  dreamChangeKindLabel,
  type DreamMemoryChange,
  type DreamRun,
} from '@shared/domain/workflows';
import { cx, formatDate, timeAgo } from '@/lib/utils';
import { getDreamMemoryChanges, listDreamSummaries } from './workflowApi';

interface DreamRunViewProps {
  accountId: string;
  scope: string;
  runId: string;
}

type ChangeFilter = 'all' | 'added' | 'updated' | 'removed';

function changeTone(kind: string): string {
  if (kind === 'added') return 'text-success';
  if (kind === 'removed') return 'text-danger';
  return 'text-attention';
}

function MemoryChangeRow({ change }: { change: DreamMemoryChange }) {
  const [copied, setCopied] = useState(false);
  const copyId = () => {
    void navigator.clipboard?.writeText(change.memoryId).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <div className="group/memory min-w-0 border-b border-muted last:border-b-0">
      <div className="flex min-h-9 items-center gap-2.5 py-1.5 pr-2 pl-3">
        <span className={cx('shrink-0 text-body-small font-medium', changeTone(change.changeKind))}>{dreamChangeKindLabel(change.changeKind)}</span>
        <span data-memory-heading className="min-w-0 flex-1 text-body-medium leading-body-medium font-medium text-default [overflow-wrap:anywhere]">
          {change.title || 'Untitled memory'}
        </span>
        <span className="min-w-0 max-w-56 truncate font-mono text-caption text-muted">{change.memoryId}</span>
        <button
          type="button"
          className="shrink-0 rounded-medium px-2 py-1 text-caption text-muted opacity-0 transition-opacity group-hover/memory:pointer-events-auto group-hover/memory:opacity-100"
          onClick={copyId}
        >
          {copied ? 'Memory ID copied' : 'Copy memory ID'}
        </button>
      </div>
      <div className="flex flex-col gap-2 border-t border-muted py-3 pr-4 pl-10.5">
        {change.previousText ? (
          <div className="flex flex-col gap-1">
            <span className="text-caption text-muted">Previous text</span>
            <p className="whitespace-pre-wrap text-body-small text-muted">{change.previousText}</p>
          </div>
        ) : change.changeKind !== 'added' ? (
          <span className="text-caption text-muted">Previous text unavailable</span>
        ) : null}
        {change.updatedText ? (
          <div className="flex flex-col gap-1">
            <span className="text-caption text-muted">Updated text</span>
            <p className="whitespace-pre-wrap text-body-small text-default">{change.updatedText}</p>
          </div>
        ) : change.changeKind !== 'removed' ? (
          <span className="text-caption text-muted">Updated text unavailable</span>
        ) : null}
        {change.previousFile || change.updatedFile ? (
          <span className="min-w-0 truncate text-caption text-muted">{change.updatedFile || change.previousFile}</span>
        ) : null}
      </div>
    </div>
  );
}

export function DreamRunView({ accountId, scope, runId }: DreamRunViewProps) {
  const [run, setRun] = useState<DreamRun | null>(null);
  const [changes, setChanges] = useState<DreamMemoryChange[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [changesLoading, setChangesLoading] = useState(false);
  const [changesError, setChangesError] = useState<string | null>(null);
  const [filter, setFilter] = useState<ChangeFilter>('all');
  const [moreError, setMoreError] = useState<string | null>(null);

  const loadRun = async () => {
    setLoading(true);
    setError(null);
    setChangesError(null);
    try {
      const runs = await listDreamSummaries({ accountId, scope });
      const found = runs.find((item) => item.id === runId) ?? null;
      setRun(found);
      if (!found) {
        setChanges([]);
        setNextCursor(null);
        return;
      }
      setChangesLoading(true);
      try {
        const page = await getDreamMemoryChanges(runId);
        setChanges(page.changes);
        setNextCursor(page.nextCursor);
        setChangesError(null);
      } catch (err) {
        setChangesError(err instanceof Error ? err.message : String(err));
      } finally {
        setChangesLoading(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRun();
  }, [accountId, scope, runId]);

  const loadMore = async () => {
    if (!nextCursor) return;
    setChangesLoading(true);
    setMoreError(null);
    try {
      const page = await getDreamMemoryChanges(runId, nextCursor);
      setChanges((current) => [...current, ...page.changes]);
      setNextCursor(page.nextCursor);
    } catch (err) {
      setMoreError(err instanceof Error ? err.message : String(err));
    } finally {
      setChangesLoading(false);
    }
  };

  const filteredChanges = useMemo(() => {
    if (filter === 'all') return changes;
    return changes.filter((change) => change.changeKind === filter);
  }, [changes, filter]);

  if (loading && !run) {
    return (
      <div className="flex h-full items-center justify-center text-body-ui text-muted">
        <span>Loading dreaming run...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <span className="text-body-large font-semibold text-default">Dreaming run unavailable</span>
        <span className="max-w-sm text-body-small text-muted">Couldn&apos;t load this dreaming run. Check your account and repository access, then refresh.</span>
        <button type="button" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default" onClick={() => void loadRun()}>
          Refresh
        </button>
      </div>
    );
  }

  if (!run) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <span className="text-body-large font-semibold text-default">Dreaming isn&apos;t available for this account or run.</span>
        <Link to="/workflows" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted">
          Back to Automations
        </Link>
      </div>
    );
  }

  const outcomeCopy =
    run.outcome === 'proposed_changes'
      ? { title: 'Changes proposed', detail: 'Review the proposed changes in the pull request.' }
      : run.outcome === 'no_changes'
        ? { title: 'No changes made', detail: "This run didn't need to make any changes." }
        : { title: 'Run complete', detail: "This run finished without a pull request." };

  const emptyChangesCopy =
    run.status === 'failed'
      ? 'This run failed before it reported memory changes.'
      : run.status === 'running'
        ? "This run hasn't reported memory changes yet."
        : "This run didn't report its memory changes.";

  return (
    <div data-testid="dream-run-view" className="@container flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-muted px-4 py-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-body-small text-muted">
            <Link to="/workflows" className="hover:underline">
              Automations
            </Link>
            <span aria-hidden="true">/</span>
            <span>Dreaming</span>
            <span aria-hidden="true">/</span>
            <span>{describeDreamScope(run.scope)}</span>
          </div>
          <h1 className="min-w-0 truncate text-title-medium font-semibold text-default">{run.label} · Dreaming run</h1>
          <span className="text-body-small text-muted">
            {describeDreamRunStatus(run.status)} · {formatDate(run.startedAt)}
            {run.repository ? ` · ${run.repository.owner}/${run.repository.name}` : ''}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {run.pullRequestUrl ? (
            <a
              href={run.pullRequestUrl}
              target="_blank"
              rel="noreferrer"
              className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted"
            >
              View pull request
            </a>
          ) : null}
          <button type="button" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted" onClick={() => void loadRun()}>
            Refresh
          </button>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-6 @max-[32rem]:p-4">
        <section className="flex min-w-0 flex-col gap-1 rounded-medium border border-muted p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-body-ui font-semibold text-default">{outcomeCopy.title}</h2>
            <span className="text-body-small text-muted">{timeAgo(run.startedAt)}</span>
          </div>
          <p className="whitespace-pre-wrap text-body-small text-muted">{outcomeCopy.detail}</p>
          {run.summary ? (
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-body-small text-muted">Run summary:</span>
              <p className="whitespace-pre-wrap text-body-medium text-default">{run.summary}</p>
            </div>
          ) : (
            <p className="whitespace-pre-wrap text-body-small text-muted">
              {run.status === 'running' ? 'This run is still in progress. Any changes already captured appear below.' : 'No summary was reported for this run.'}
            </p>
          )}
          {run.partial ? (
            <p className="text-body-small text-muted">
              Some changes may be missing or incomplete, and the list can change as you load more.
            </p>
          ) : null}
        </section>

        <section data-testid="dream-run-content" className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-body-ui font-semibold text-default">Memory changes</h2>
            <div className="flex items-center gap-2">
              <select
                aria-label="Filter memory changes"
                className="w-48 max-w-full rounded-medium border border-default bg-default px-2 py-1.5 text-body-ui text-default"
                value={filter}
                onChange={(event) => setFilter(event.target.value as ChangeFilter)}
              >
                <option value="all">All</option>
                <option value="added">Added</option>
                <option value="updated">Updated</option>
                <option value="removed">Removed</option>
              </select>
            </div>
          </div>
          {changesError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-medium border border-muted px-3 py-2">
              <span className="min-w-0 break-words text-body-small text-danger">{changesError}</span>
              <button type="button" className="rounded-medium border border-default px-2 py-1 text-body-small text-default" onClick={() => void loadRun()}>
                Restart
              </button>
            </div>
          ) : changesLoading && changes.length === 0 ? (
            <p className="text-body-small text-muted">Loading memory details...</p>
          ) : filteredChanges.length === 0 ? (
            <div data-memory-empty className="flex flex-col gap-1 rounded-medium border border-muted px-3 py-3">
              <span className="text-body-ui text-default">{emptyChangesCopy}</span>
              <span className="text-body-small text-muted">No captured memory changes.</span>
            </div>
          ) : (
            <div className="flex min-w-0 flex-col divide-y divide-muted rounded-medium border border-muted">
              {filteredChanges.map((change) => (
                <MemoryChangeRow key={change.id} change={change} />
              ))}
            </div>
          )}
          {moreError ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="min-w-0 break-words text-body-small text-danger">{moreError}</span>
              <button type="button" className="rounded-medium border border-default px-2 py-1 text-body-small text-default" onClick={() => void loadMore()}>
                Retry
              </button>
            </div>
          ) : null}
          {nextCursor ? (
            <button
              type="button"
              className="w-fit rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted"
              onClick={() => void loadMore()}
              disabled={changesLoading}
            >
              {changesLoading ? 'Loading more changes...' : 'Load more changes'}
            </button>
          ) : null}
        </section>
      </div>
    </div>
  );
}

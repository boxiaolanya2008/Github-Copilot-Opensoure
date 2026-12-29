import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_GIT_WORKSPACE,
  GIT_METHODS,
  GIT_UPDATED_EVENT,
  type GitCheckoutResult,
  type GitCommit,
  type GitCommitResult,
  type GitDiscardResult,
  type GitLogResult,
  type GitStatusResult,
} from '@shared/domain/git';
import { invoke, rpcErrorMessage, subscribe } from '@/lib/transport';
import { cx, timeAgo } from '@/lib/utils';
import { DiffFileList } from './DiffFileList';
import { DiffViewer } from './DiffViewer';
import { DiffStat } from './DiffStat';
import './diff.css';

export interface GitWorkspacePanelProps {
  workspaceId?: string;
  className?: string;
}

export function GitWorkspacePanel({ workspaceId: workspaceIdProp, className }: GitWorkspacePanelProps) {
  const workspaceId = workspaceIdProp?.trim() || DEFAULT_GIT_WORKSPACE;

  const [status, setStatus] = useState<GitStatusResult | null>(null);
  const [branches, setBranches] = useState<string[]>([]);
  const [commits, setCommits] = useState<GitCommit[]>([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [targetBranch, setTargetBranch] = useState('');
  const [commitMessage, setCommitMessage] = useState('');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [commitBusy, setCommitBusy] = useState(false);
  const [discardBusy, setDiscardBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [reloadToken, setReloadToken] = useState(0);
  const refresh = useCallback(() => setReloadToken((token) => token + 1), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([
      invoke<GitStatusResult>(GIT_METHODS.status, { workspaceId }),
      invoke<string[]>(GIT_METHODS.branches, { workspaceId }),
      invoke<GitLogResult>(GIT_METHODS.log, { workspaceId, limit: 20 }),
    ])
      .then(([statusResult, branchList, logResult]) => {
        if (cancelled) return;
        setStatus(statusResult);
        setBranches(branchList);
        setCommits(logResult.commits);
        setSelectedPath((current) => {
          if (current && statusResult.files.some((file) => file.path === current)) return current;
          return statusResult.files[0]?.path ?? null;
        });
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(rpcErrorMessage(err));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, reloadToken]);

  const currentBranch = status?.branch ?? '';

  useEffect(() => {
    if (currentBranch) setTargetBranch(currentBranch);
  }, [currentBranch]);

  useEffect(() => {
    return subscribe(GIT_UPDATED_EVENT, (payload) => {
      const event = payload as { workspaceId?: string } | null;
      if (event?.workspaceId && event.workspaceId !== workspaceId) return;
      setReloadToken((token) => token + 1);
    });
  }, [workspaceId]);

  useEffect(() => {
    setSelectedPath(null);
    setCommitMessage('');
    setActionError(null);
    setNotice(null);
  }, [workspaceId]);

  const handleCheckout = async () => {
    if (!status || !targetBranch || targetBranch === status.branch) return;
    setCheckoutBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const result = await invoke<GitCheckoutResult>(GIT_METHODS.checkout, { workspaceId, branch: targetBranch });
      setNotice(`Switched to branch ${result.branch}`);
      setSelectedPath(result.files[0]?.path ?? null);
      setReloadToken((token) => token + 1);
    } catch (err) {
      setActionError(rpcErrorMessage(err));
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleCommit = async () => {
    const message = commitMessage.trim();
    if (!message || !status || status.clean) return;
    setCommitBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const result = await invoke<GitCommitResult>(GIT_METHODS.commit, { workspaceId, message });
      setNotice(`Committed ${result.commit.sha} on ${result.commit.branch}`);
      setCommitMessage('');
      setSelectedPath(result.remaining[0]?.path ?? null);
      setReloadToken((token) => token + 1);
    } catch (err) {
      setActionError(rpcErrorMessage(err));
    } finally {
      setCommitBusy(false);
    }
  };

  const handleDiscard = async () => {
    if (!selectedPath) return;
    const confirmed = window.confirm(`Discard changes to ${selectedPath}?`);
    if (!confirmed) return;
    setDiscardBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const result = await invoke<GitDiscardResult>(GIT_METHODS.discard, { workspaceId, path: selectedPath });
      setNotice(`Discarded changes to ${result.path}`);
      setSelectedPath((current) => {
        if (current && result.remaining.some((file) => file.path === current)) return current;
        return result.remaining[0]?.path ?? null;
      });
      setReloadToken((token) => token + 1);
    } catch (err) {
      setActionError(rpcErrorMessage(err));
    } finally {
      setDiscardBusy(false);
    }
  };

  const changeCount = status?.files.length ?? 0;

  return (
    <div className={cx('git-panel', className)} data-workspace-id={workspaceId}>
      <div className="git-panel-toolbar">
        <div className="git-branch-control">
          <label className="git-branch-label" htmlFor={`git-branch-${workspaceId}`}>
            Branch
          </label>
          <select
            id={`git-branch-${workspaceId}`}
            className="ui-select git-branch-select"
            value={targetBranch}
            onChange={(event) => setTargetBranch(event.target.value)}
            disabled={loading || checkoutBusy || !status}
          >
            {branches.map((branch) => (
              <option key={branch} value={branch}>
                {branch}
                {branch === status?.branch ? ' (current)' : ''}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="ui-btn ui-btn--sm"
            onClick={handleCheckout}
            disabled={loading || checkoutBusy || !status || targetBranch === status.branch}
          >
            {checkoutBusy ? 'Checking out…' : 'Checkout'}
          </button>
        </div>
        <div className="git-panel-summary">
          {status && (
            <>
              <span className="git-branch-pill">{status.branch}</span>
              <span className="git-summary-text">
                {status.clean ? 'Working tree clean' : `${changeCount} changed file${changeCount === 1 ? '' : 's'}`}
              </span>
              <DiffStat additions={status.additions} deletions={status.deletions} size="ui" />
            </>
          )}
          <button
            type="button"
            className="ui-btn ui-btn--sm ui-btn--ghost"
            onClick={handleDiscard}
            disabled={!selectedPath || discardBusy || loading}
          >
            {discardBusy ? 'Discarding…' : 'Discard file'}
          </button>
          <button type="button" className="ui-btn ui-btn--sm ui-btn--ghost" onClick={refresh}>
            Refresh
          </button>
        </div>
      </div>

      {actionError && (
        <div className="git-action-message is-error" role="alert">
          {actionError}
        </div>
      )}
      {notice && (
        <div className="git-action-message is-success" role="status">
          {notice}
        </div>
      )}

      {error ? (
        <div className="git-panel-state is-error" role="alert">
          <p className="diff-message-title">Could not load workspace git state</p>
          <p className="diff-message-detail">{error}</p>
          <button type="button" className="ui-btn ui-btn--sm" onClick={refresh}>
            Retry
          </button>
        </div>
      ) : loading && !status ? (
        <div className="git-panel-state" role="status" aria-label="Loading git workspace">
          <div className="diff-skeleton">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="diff-skeleton-row" style={{ width: `${40 + ((index * 23) % 45)}%` }} />
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="git-panel-body">
            <aside className="git-panel-files">
              <DiffFileList
                files={status?.files ?? []}
                selectedPath={selectedPath}
                onSelect={setSelectedPath}
                onRetry={refresh}
              />
            </aside>
            <div className="git-panel-diff">
              <DiffViewer
                workspaceId={workspaceId}
                path={selectedPath ?? undefined}
                showFileList={false}
                onPathChange={setSelectedPath}
              />
            </div>
          </div>

          <section className="git-commit-box" aria-label="Create commit">
            <label className="git-commit-label" htmlFor={`git-commit-message-${workspaceId}`}>
              Commit message
            </label>
            <textarea
              id={`git-commit-message-${workspaceId}`}
              className="ui-textarea git-commit-input"
              rows={2}
              placeholder="Describe your changes"
              value={commitMessage}
              onChange={(event) => setCommitMessage(event.target.value)}
              disabled={commitBusy}
            />
            <div className="git-commit-actions">
              <span className="git-commit-hint">
                {status?.clean ? 'No changes to commit' : `${changeCount} file${changeCount === 1 ? '' : 's'} will be committed to ${status?.branch}`}
              </span>
              <button
                type="button"
                className="ui-btn ui-btn--primary ui-btn--sm"
                onClick={handleCommit}
                disabled={commitBusy || !status || status.clean || !commitMessage.trim()}
              >
                {commitBusy ? 'Committing…' : 'Commit'}
              </button>
            </div>
          </section>

          <section className="git-history" aria-label="Commit history">
            <h3 className="git-history-title">Recent commits</h3>
            {commits.length === 0 ? (
              <p className="git-history-empty">No commits yet in this workspace.</p>
            ) : (
              <ul className="git-history-list">
                {commits.map((commit) => (
                  <li key={`${commit.sha}-${commit.date}`} className="git-history-item">
                    <span className="git-commit-sha">{commit.sha}</span>
                    <div className="git-commit-main">
                      <span className="git-commit-message">{commit.message}</span>
                      <span className="git-commit-meta">
                        {commit.author} · {timeAgo(commit.date)} · <span className="git-commit-branch">{commit.branch}</span>
                        {commit.files.length > 0 ? ` · ${commit.files.length} file${commit.files.length === 1 ? '' : 's'}` : ''}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

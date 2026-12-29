import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { rpcErrorMessage, subscribe } from '@/lib/transport';
import { formatDateTime } from '@/lib/utils';
import { WORK_ITEM_EVENTS, type IssueDetail } from '@shared/domain/workItems';
import { closeIssue, commentOnIssue, getIssue, reopenIssue, updateIssue } from '../features/workItems/api';
import { IssueComments } from '../features/workItems/IssueComments';
import { IssueStateBadge } from '../features/workItems/IssueStateBadge';
import { LabelChip } from '../features/workItems/LabelChip';
import { initials, splitCommaList } from '../features/workItems/format';
import '../features/workItems/workItems.css';

interface EditDraft {
  title: string;
  body: string;
  labels: string;
  assignees: string;
}

export default function IssueDetailPage() {
  const routeParams = useParams<{ number?: string; owner?: string; repo?: string }>();
  const [searchParams] = useSearchParams();
  const number = Number(routeParams.number);
  const scopedRepo = routeParams.owner && routeParams.repo ? `${routeParams.owner}/${routeParams.repo}` : undefined;
  const queryRepo = searchParams.get('repo') ?? undefined;
  const repo = scopedRepo ?? queryRepo;

  const [detail, setDetail] = useState<IssueDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [stateBusy, setStateBusy] = useState(false);
  const [posting, setPosting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<EditDraft>({ title: '', body: '', labels: '', assignees: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!Number.isSafeInteger(number) || number <= 0) {
      setLoading(false);
      setError('This issue number is not valid.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const next = await getIssue({ number, repo });
      setDetail(next);
    } catch (err) {
      setError(rpcErrorMessage(err));
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, [number, repo]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(
    () =>
      subscribe(WORK_ITEM_EVENTS.issuesChanged, () => {
        void load();
      }),
    [load],
  );

  const issue = detail?.issue;

  const startEditing = () => {
    if (!issue) return;
    setDraft({
      title: issue.title,
      body: issue.body,
      labels: issue.labels.join(', '),
      assignees: issue.assignees.join(', '),
    });
    setActionError(null);
    setEditing(true);
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (!issue) return;
    const title = draft.title.trim();
    if (!title) {
      setActionError('Issue title cannot be empty.');
      return;
    }
    setSaving(true);
    setActionError(null);
    try {
      await updateIssue({
        number: issue.number,
        repo: issue.repoId,
        patch: {
          title,
          body: draft.body,
          labels: splitCommaList(draft.labels),
          assignees: splitCommaList(draft.assignees),
        },
      });
      setEditing(false);
      await load();
    } catch (err) {
      setActionError(rpcErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleState = async () => {
    if (!issue) return;
    setStateBusy(true);
    setActionError(null);
    try {
      const locator = { number: issue.number, repo: issue.repoId };
      if (issue.state === 'open') await closeIssue(locator);
      else await reopenIssue(locator);
      await load();
    } catch (err) {
      setActionError(rpcErrorMessage(err));
    } finally {
      setStateBusy(false);
    }
  };

  const handleComment = async (body: string) => {
    if (!issue) return;
    setPosting(true);
    setActionError(null);
    try {
      await commentOnIssue({ number: issue.number, repo: issue.repoId }, body);
      await load();
    } catch (err) {
      setActionError(rpcErrorMessage(err));
      throw err;
    } finally {
      setPosting(false);
    }
  };

  const backPath = scopedRepo ? `/${scopedRepo}/issues` : '/issues';

  if (loading && !detail) {
    return (
      <div className="page wi-detail-page">
        <div className="wi-detail-skeleton" aria-hidden="true">
          <span className="ui-skeleton wi-skeleton-title" />
          <span className="ui-skeleton wi-skeleton-meta" />
          <span className="ui-skeleton wi-skeleton-block" />
        </div>
      </div>
    );
  }

  if (!detail || !issue) {
    return (
      <div className="page wi-detail-page">
        <Link to={backPath} className="wi-back-link">
          ← Back to issues
        </Link>
        <div className="ui-error">
          <strong>Issue unavailable</strong>
          <span>{error ?? 'Issue details are unavailable.'}</span>
          <div className="row">
            <button type="button" className="ui-btn" onClick={() => void load()}>
              Retry
            </button>
            <Link to={backPath} className="ui-btn">
              Back to issues
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page wi-detail-page">
      <Link to={backPath} className="wi-back-link">
        ← Back to issues
      </Link>

      <header className="wi-detail-header">
        <div className="wi-detail-title-row">
          <h1>{issue.title}</h1>
          <span className="wi-detail-number muted">#{issue.number}</span>
        </div>
        <div className="wi-detail-meta">
          <IssueStateBadge state={issue.state} />
          <span className="muted">
            {issue.author} opened this issue {formatDateTime(issue.createdAt)} · {issue.repoId}
          </span>
        </div>
        <div className="wi-detail-actions">
          <button type="button" className="ui-btn" onClick={() => (editing ? setEditing(false) : startEditing())} disabled={saving || stateBusy}>
            {editing ? 'Cancel edit' : 'Edit'}
          </button>
          <button
            type="button"
            className={`ui-btn${issue.state === 'open' ? '' : ' ui-btn--primary'}`}
            onClick={() => void handleToggleState()}
            disabled={stateBusy || saving}
          >
            {stateBusy ? 'Updating…' : issue.state === 'open' ? 'Close issue' : 'Reopen issue'}
          </button>
        </div>
      </header>

      {actionError && (
        <div className="ui-banner ui-banner--danger" role="alert">
          {actionError}
        </div>
      )}

      {editing && (
        <form className="ui-card wi-edit-form" onSubmit={handleSave}>
          <label className="ui-field">
            <span className="ui-field-label">Title</span>
            <input className="ui-input" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} disabled={saving} />
          </label>
          <label className="ui-field">
            <span className="ui-field-label">Description</span>
            <textarea
              className="ui-textarea wi-edit-body"
              value={draft.body}
              onChange={(event) => setDraft({ ...draft, body: event.target.value })}
              disabled={saving}
            />
          </label>
          <div className="wi-form-grid">
            <label className="ui-field">
              <span className="ui-field-label">Labels</span>
              <input className="ui-input" value={draft.labels} onChange={(event) => setDraft({ ...draft, labels: event.target.value })} disabled={saving} />
            </label>
            <label className="ui-field">
              <span className="ui-field-label">Assignees</span>
              <input className="ui-input" value={draft.assignees} onChange={(event) => setDraft({ ...draft, assignees: event.target.value })} disabled={saving} />
            </label>
          </div>
          <div className="wi-edit-actions">
            <button type="button" className="ui-btn" onClick={() => setEditing(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="ui-btn ui-btn--primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      )}

      <div className="wi-detail-grid">
        <div className="wi-detail-main">
          <section className="ui-card wi-issue-body">
            <h3 className="wi-section-title">Description</h3>
            {issue.body.trim() ? (
              <div className="wi-prose">{issue.body}</div>
            ) : (
              <p className="muted">No description provided.</p>
            )}
          </section>

          <IssueComments comments={detail.comments} posting={posting} onSubmit={handleComment} />
        </div>

        <aside className="wi-detail-side">
          <section className="ui-card">
            <h3 className="wi-section-title">Labels</h3>
            {issue.labels.length > 0 ? (
              <div className="wi-label-row">
                {issue.labels.map((label) => (
                  <LabelChip key={label} label={label} />
                ))}
              </div>
            ) : (
              <p className="muted">None yet</p>
            )}
          </section>

          <section className="ui-card">
            <h3 className="wi-section-title">Assignees</h3>
            {issue.assignees.length > 0 ? (
              <ul className="wi-assignee-list">
                {issue.assignees.map((assignee) => (
                  <li key={assignee} className="wi-assignee">
                    <span className="ui-avatar wi-avatar-sm" aria-hidden="true">
                      {initials(assignee)}
                    </span>
                    <span>{assignee}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">No one assigned</p>
            )}
          </section>

          <section className="ui-card wi-detail-facts">
            <div>
              <span className="subtle">State</span>
              <span>{issue.state === 'open' ? 'Open' : 'Closed'}</span>
            </div>
            <div>
              <span className="subtle">Repository</span>
              <span>{issue.repoId}</span>
            </div>
            <div>
              <span className="subtle">Updated</span>
              <span>{formatDateTime(issue.updatedAt)}</span>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { WorkItem, WorkItemPatch, WorkItemPriority, WorkItemStatus } from '@shared/domain/workItems';
import {
  WORK_ITEM_KIND_LABELS,
  WORK_ITEM_PRIORITY_LABELS,
  WORK_ITEM_PRIORITY_ORDER,
  WORK_ITEM_STATUS_LABELS,
  WORK_ITEM_STATUS_ORDER,
} from '@shared/domain/workItems';
import { rpcErrorMessage } from '@/lib/transport';
import { formatDateTime } from '@/lib/utils';
import { fromDateInputValue, toDateInputValue } from './format';

export interface WorkItemDetailPaneProps {
  item: WorkItem;
  onClose: () => void;
  onSave: (id: string, patch: WorkItemPatch) => Promise<WorkItem>;
}

interface DetailDraft {
  title: string;
  subtitle: string;
  status: WorkItemStatus;
  priority: WorkItemPriority;
  dueDate: string;
}

function draftFromItem(item: WorkItem): DetailDraft {
  return {
    title: item.title,
    subtitle: item.subtitle,
    status: item.status,
    priority: item.priority,
    dueDate: toDateInputValue(item.dueAt),
  };
}

function changedPatch(item: WorkItem, draft: DetailDraft): WorkItemPatch {
  const patch: WorkItemPatch = {};
  const title = draft.title.trim();
  const subtitle = draft.subtitle.trim();
  if (title !== item.title) patch.title = title;
  if (subtitle !== item.subtitle) patch.subtitle = subtitle;
  if (draft.status !== item.status) patch.status = draft.status;
  if (draft.priority !== item.priority) patch.priority = draft.priority;
  const nextDue = fromDateInputValue(draft.dueDate);
  if ((nextDue ?? null) !== (item.dueAt ?? null)) patch.dueAt = nextDue;
  return patch;
}

function issueNumberFromSubtitle(subtitle: string): number | null {
  const match = subtitle.match(/#(\d+)/);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

export function WorkItemDetailPane({ item, onClose, onSave }: WorkItemDetailPaneProps) {
  const [draft, setDraft] = useState<DetailDraft>(() => draftFromItem(item));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(draftFromItem(item));
    setError(null);
  }, [item.id, item.updatedAt]);

  const patch = changedPatch(item, draft);
  const dirty = Object.keys(patch).length > 0;
  const issueNumber = item.kind === 'issue' ? issueNumberFromSubtitle(item.subtitle) : null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.title.trim()) {
      setError('Work item title cannot be empty.');
      return;
    }
    if (!dirty) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(item.id, patch);
    } catch (err) {
      setError(rpcErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <aside className="mw-detail" role="region" aria-label="Work item details">
      <header className="mw-detail-head">
        <div>
          <span className="mw-detail-eyebrow">Work item details</span>
          <h2 className="mw-detail-title">{item.title}</h2>
        </div>
        <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={onClose} aria-label="Close details">
          Close
        </button>
      </header>

      <div className="mw-detail-meta">
        <span className={`mw-kind mw-kind--${item.kind}`}>{WORK_ITEM_KIND_LABELS[item.kind]}</span>
        <span className="muted">{item.repoId}</span>
        {issueNumber !== null && (
          <Link className="mw-detail-link" to={`/issues/${issueNumber}?repo=${encodeURIComponent(item.repoId)}`}>
            Open issue #{issueNumber}
          </Link>
        )}
      </div>

      {error && (
        <div className="ui-banner ui-banner--danger" role="alert">
          {error}
        </div>
      )}

      <form className="mw-detail-form" onSubmit={handleSubmit}>
        <label className="ui-field">
          <span className="ui-field-label">Title</span>
          <input className="ui-input" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} disabled={saving} />
        </label>

        <label className="ui-field">
          <span className="ui-field-label">Context</span>
          <input
            className="ui-input"
            value={draft.subtitle}
            placeholder="Repository #number"
            onChange={(event) => setDraft({ ...draft, subtitle: event.target.value })}
            disabled={saving}
          />
        </label>

        <div className="mw-detail-grid">
          <label className="ui-field">
            <span className="ui-field-label">Status</span>
            <select
              className="ui-select"
              value={draft.status}
              onChange={(event) => setDraft({ ...draft, status: event.target.value as WorkItemStatus })}
              disabled={saving}
            >
              {WORK_ITEM_STATUS_ORDER.map((status) => (
                <option key={status} value={status}>
                  {WORK_ITEM_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </label>

          <label className="ui-field">
            <span className="ui-field-label">Priority</span>
            <select
              className="ui-select"
              value={draft.priority}
              onChange={(event) => setDraft({ ...draft, priority: event.target.value as WorkItemPriority })}
              disabled={saving}
            >
              {WORK_ITEM_PRIORITY_ORDER.map((priority) => (
                <option key={priority} value={priority}>
                  {WORK_ITEM_PRIORITY_LABELS[priority]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="ui-field">
          <span className="ui-field-label">Due date</span>
          <input
            className="ui-input"
            type="date"
            value={draft.dueDate}
            onChange={(event) => setDraft({ ...draft, dueDate: event.target.value })}
            disabled={saving}
          />
        </label>

        <div className="mw-detail-actions">
          <button type="button" className="ui-btn" onClick={() => setDraft(draftFromItem(item))} disabled={saving || !dirty}>
            Discard
          </button>
          <button type="submit" className="ui-btn ui-btn--primary" disabled={saving || !dirty}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>

      <footer className="mw-detail-facts subtle">Last updated {formatDateTime(item.updatedAt)}</footer>
    </aside>
  );
}

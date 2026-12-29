import { useState } from 'react';
import type { InboxItem, InboxItemChoice } from '@shared/domain/workItems';
import { errorText, formatRelativeTime } from '@/features/workItems/format';
import { useInbox } from '@/features/myWork/useInbox';

function resolutionLabel(item: InboxItem): string {
  if (!item.resolved || !item.resolution) return '';
  if (item.resolution.kind === 'permission') return item.resolution.approved ? 'Approved' : 'Denied';
  if (item.resolution.kind === 'input_decline') return 'Skipped';
  return 'Answered';
}

function isApproveChoice(choice: InboxItemChoice): boolean {
  return choice.id === 'approve' || choice.id.startsWith('allow') || choice.label === 'Approve' || choice.label.startsWith('Allow');
}

function InboxCard({ item, onRespond, onMarkRead }: { item: InboxItem; onRespond: (input: Parameters<ReturnType<typeof useInbox>['respond']>[0]) => Promise<void>; onMarkRead: (id: string) => void }) {
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const respond = async (input: Parameters<typeof onRespond>[0]) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onRespond(input);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const onChoice = (choice: InboxItemChoice) => {
    if (item.kind === 'permission') {
      const approved = isApproveChoice(choice);
      void respond({ id: item.id, kind: 'permission', approved });
      return;
    }
    void respond({ id: item.id, kind: 'choice', choice: choice.label });
  };

  const onFreeform = () => {
    const text = reply.trim();
    if (!text) return;
    void respond({ id: item.id, kind: 'freeform', text });
  };

  const resolved = item.resolved;

  return (
    <article
      data-inbox-item-id={item.id}
      data-inbox-item-kind={item.kind}
      className={`flex flex-col gap-2 rounded-large border border-default p-3 ${resolved ? 'opacity-70' : ''}`}
    >
      <div className="flex min-w-0 items-start gap-2">
        {!item.read ? <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent-emphasis" aria-label="Unread" /> : null}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-caption text-muted">
            <span className="inline-flex shrink-0 items-center gap-1 rounded-small border border-muted px-1.5 py-0.5 text-caption text-muted">{item.kindLabel}</span>
            {item.repoFullName ? (
              <span className="shrink-0">
                {item.repoFullName}
                {item.issueNumber ? `#${item.issueNumber}` : ''}
              </span>
            ) : null}
            {item.sessionTitle ? <span className="truncate">{item.sessionTitle}</span> : null}
            <span className="shrink-0">{formatRelativeTime(item.createdAt)}</span>
          </div>
          <h2 className="mt-1 text-body-medium font-medium text-default">{item.title}</h2>
          {item.detail ? <p className="mt-1 text-body-small text-muted">{item.detail}</p> : null}
        </div>
      </div>

      {resolved ? (
        <div className="flex items-center gap-2 pl-4 text-body-small text-muted">
          <span>{resolutionLabel(item)}</span>
          {item.resolution?.kind === 'input' && item.resolution.answer ? <span className="text-default">Answer: {item.resolution.answer}</span> : null}
        </div>
      ) : (
        <div className="flex flex-col gap-2 pl-4">
          <div className="flex flex-wrap items-center gap-2">
            {item.choices.map((choice) => (
              <button
                key={choice.id}
                type="button"
                disabled={busy}
                className={`inline-flex h-7 items-center rounded-medium px-2.5 text-body-ui font-medium disabled:opacity-50 ${
                  item.kind === 'permission' && isApproveChoice(choice)
                    ? 'bg-accent-emphasis text-on-emphasis'
                    : 'border border-default bg-default text-default hover:bg-control-transparent-hover'
                }`}
                onClick={() => onChoice(choice)}
              >
                {choice.label}
              </button>
            ))}
            {item.allowFreeform ? (
              <button
                type="button"
                disabled={busy}
                className="inline-flex h-7 items-center rounded-medium px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover disabled:opacity-50"
                onClick={() => void respond({ id: item.id, kind: 'skip' })}
              >
                Skip
              </button>
            ) : null}
            {!item.read ? (
              <button
                type="button"
                className="inline-flex h-7 items-center rounded-medium px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover"
                onClick={() => onMarkRead(item.id)}
              >
                Mark as read
              </button>
            ) : null}
          </div>
          {item.allowFreeform ? (
            <div className="flex items-start gap-2">
              <textarea
                value={reply}
                rows={2}
                aria-label="Answer"
                placeholder="Reply"
                disabled={busy}
                onChange={(event) => setReply(event.target.value)}
                className="min-w-0 flex-1 rounded-medium border border-default bg-default px-2 py-1.5 text-body-ui text-default outline-2 -outline-offset-2 outline-focus-default placeholder:text-muted"
              />
              <button
                type="button"
                disabled={busy || reply.trim().length === 0}
                className="inline-flex h-7 shrink-0 items-center rounded-medium bg-accent-emphasis px-2.5 text-body-ui font-medium text-on-emphasis aria-disabled:opacity-50"
                onClick={onFreeform}
              >
                Reply
              </button>
            </div>
          ) : null}
          {error ? <p role="alert" className="text-body-small text-danger">{error}</p> : null}
        </div>
      )}
    </article>
  );
}

export default function InboxPage() {
  const { status, items, unread, total, error, reload, respond, markRead } = useInbox();
  const [markingAll, setMarkingAll] = useState(false);

  const markAll = async () => {
    if (markingAll) return;
    setMarkingAll(true);
    try {
      await markRead();
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 px-3 py-1">
        <h1 className="min-w-0 flex-1 truncate text-body-ui font-medium text-default">
          Needs you
          {status === 'ready' && total > 0 ? <span className="ml-1.5 text-caption font-normal text-muted">{unread} unread</span> : null}
        </h1>
        <div className="flex shrink-0 items-center justify-end gap-1">
          <button
            type="button"
            disabled={markingAll || unread === 0}
            className="inline-flex h-7 shrink-0 items-center rounded-medium border border-default bg-default px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover disabled:opacity-50"
            onClick={() => void markAll()}
          >
            Mark all as read
          </button>
        </div>
      </div>

      {status === 'loading' && items.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-8 text-body-ui text-muted" role="status">
          Loading…
        </div>
      ) : status === 'error' ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-10 text-center">
          <p className="text-body-ui font-medium text-default">Couldn&apos;t load items</p>
          {error ? <p className="max-w-md text-body-small text-muted">{error}</p> : null}
          <button
            type="button"
            className="mt-1 inline-flex h-7 items-center rounded-medium border border-default bg-default px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover"
            onClick={() => void reload()}
          >
            Try again
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1 px-4 py-10 text-center">
          <p className="text-body-ui font-medium text-default">Nothing here</p>
          <p className="text-body-small text-muted">No items need your attention.</p>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4" role="region" aria-label="Needs you">
          <div className="flex flex-col gap-2 pt-2">
            {items.map((item) => (
              <InboxCard key={item.id} item={item} onRespond={respond} onMarkRead={(id) => void markRead(id)} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

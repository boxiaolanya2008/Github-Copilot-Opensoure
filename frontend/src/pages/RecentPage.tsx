import type { MouseEvent } from 'react';
import { RecentWorkspacesView } from '@/features/search/RecentWorkspacesView';
import { recentItemsStore } from '@/features/search/recentItemsStore';

function recordOpenedSession(event: MouseEvent<HTMLDivElement>): void {
  const target = event.target;
  if (!(target instanceof Element)) return;
  if (target.closest('input[type="checkbox"]')) return;
  const row = target.closest('tr');
  if (!row) return;
  const selectionKey = row.querySelector('[data-session-selection-key]')?.getAttribute('data-session-selection-key') ?? '';
  const separator = selectionKey.indexOf(':');
  if (separator <= 0) return;
  const kind = selectionKey.slice(0, separator);
  const id = selectionKey.slice(separator + 1);
  if (!id) return;
  if (kind === 'workspace' || kind === 'chat') recentItemsStore.getState().recordOpen(kind, id);
}

export default function RecentPage() {
  return (
    <div className="h-full" onClickCapture={recordOpenedSession}>
      <RecentWorkspacesView />
    </div>
  );
}

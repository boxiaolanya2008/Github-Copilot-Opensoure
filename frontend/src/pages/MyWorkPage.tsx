import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  filterAndSortMyWorkItems,
  myWorkGroupLabel,
  parseMyWorkQuery,
  type MyWorkGroup,
  type MyWorkItem,
} from '@shared/domain/inbox';
import { SearchInput } from '@/components/ui';
import { GitHubSignInPrompt } from '@/features/myWork/GitHubSignInPrompt';
import { MyWorkList } from '@/features/myWork/MyWorkList';
import { WorkViewTabs } from '@/features/myWork/WorkViewTabs';
import { errorText } from '@/features/myWork/format';
import { useMyWork } from '@/features/myWork/useMyWork';
import { useMyWorkViews } from '@/features/myWork/myWorkViews';

export default function MyWorkPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { status, signedIn, login, items, counts, errors, message, error, reload, markNotificationRead } = useMyWork();
  const { views, createView } = useMyWorkViews();
  const [search, setSearch] = useState('');
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const viewParam = searchParams.get('view');
  const activeView = views.find((view) => view.id === viewParam) ?? views[0];
  const baseQuery = activeView?.query ?? '';
  const effectiveQuery = [baseQuery, search.trim()].filter(Boolean).join(' ');
  const grouped = parseMyWorkQuery(effectiveQuery, login).group === null;

  const filteredItems = useMemo(
    () => filterAndSortMyWorkItems(items, effectiveQuery, login),
    [items, effectiveQuery, login],
  );

  useEffect(() => {
    setActionError(null);
  }, [activeView?.id]);

  const selectView = (viewId: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('view', viewId);
    setSearchParams(next, { replace: true });
  };

  const handleMarkRead = async (item: MyWorkItem) => {
    if (busyItemId) return;
    setBusyItemId(item.id);
    setActionError(null);
    try {
      await markNotificationRead(item);
    } catch (err) {
      setActionError(errorText(err));
    } finally {
      setBusyItemId(null);
    }
  };

  const groupErrors = Object.entries(errors) as Array<[MyWorkGroup, string]>;
  const loading = status === 'loading' && items.length === 0;

  return (
    <div className="relative flex h-full min-h-0 min-w-0 flex-1 overflow-hidden" data-testid="my-work-inbox-view">
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" data-testid="my-work-list-pane">
      <div className="flex shrink-0 items-center gap-2 px-3 py-1">
        <span className="min-w-0 flex-1 truncate text-body-ui font-medium">My work</span>
        {status === 'ready' && signedIn ? (
          <span className="hidden shrink-0 items-center gap-2 text-caption text-muted @2xl:flex">
            <span>{counts.total} items</span>
            <span aria-hidden="true">·</span>
            <span>{counts.unread} unread</span>
          </span>
        ) : null}
        <div className="flex shrink-0 items-center justify-end gap-1">
          <button
            type="button"
            disabled={status === 'loading'}
            className="inline-flex h-7 shrink-0 items-center rounded-medium border border-default bg-default px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover disabled:opacity-50"
            onClick={() => void reload()}
          >
            Refresh
          </button>
        </div>
      </div>

      <WorkViewTabs
        views={views}
        activeViewId={activeView?.id ?? null}
        onSelect={(view) => selectView(view.id)}
        activeQuery={effectiveQuery}
        onCreateView={(name, query) => {
          const created = createView(name, query || baseQuery);
          selectView(created.id);
        }}
        trailing={
          <SearchInput
            value={search}
            aria-label="Search my work"
            placeholder="Search my work…"
            className="w-56"
            onClear={() => setSearch('')}
            onChange={(event) => setSearch(event.target.value)}
          />
        }
      />

      {loading ? (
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
      ) : !signedIn ? (
        <GitHubSignInPrompt message={message} />
      ) : (
        <>
          {groupErrors.length > 0 ? (
            <div role="alert" className="mx-3 mt-2 flex flex-col gap-1 rounded-medium border border-default bg-default p-2 text-body-small text-danger">
              {groupErrors.map(([group, groupMessage]) => (
                <p key={group}>
                  {myWorkGroupLabel(group)}: {groupMessage}
                </p>
              ))}
            </div>
          ) : null}
          {actionError ? (
            <p role="alert" className="mx-3 mt-2 text-body-small text-danger">
              {actionError}
            </p>
          ) : null}
          {filteredItems.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-1 px-4 py-10 text-center">
              <p className="text-body-ui font-medium text-default">Nothing here</p>
              <p className="text-body-small text-muted">{`No items match "${activeView?.name ?? 'All'}".`}</p>
            </div>
          ) : (
            <MyWorkList items={filteredItems} grouped={grouped} onMarkRead={(item) => void handleMarkRead(item)} markingItemId={busyItemId} />
          )}
        </>
      )}
      </div>
    </div>
  );
}

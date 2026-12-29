import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { issueHtmlUrl, type IssueSummary } from '@shared/domain/workItems';
import { useStore } from '@/lib/store';
import { CreateIssueDialog } from '@/features/workItems/CreateIssueDialog';
import { IssueListView, issueSelectionKey } from '@/features/workItems/IssueListView';
import { loadRepositoryNames, loadWorkViews, workItemsStore } from '@/features/workItems/workItemsStore';
import { WorkViewTabs } from '@/features/myWork/WorkViewTabs';
import { useMyWorkViews } from '@/features/myWork/myWorkViews';

export default function MyWorkPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { views, createView } = useMyWorkViews();
  const issues = useStore(workItemsStore, (state) => state.issues);
  const counts = useStore(workItemsStore, (state) => state.counts);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [actionsOpen, setActionsOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [repositories, setRepositories] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void loadWorkViews();
    void loadRepositoryNames().then(setRepositories);
  }, []);

  const viewParam = searchParams.get('view');
  const activeView = views.find((view) => view.id === viewParam) ?? views[0];
  const query = activeView?.query ?? 'state:open';

  useEffect(() => {
    setSelectedKeys(new Set());
    setActionsOpen(false);
  }, [activeView?.id]);

  const selectedIssues = useMemo(() => {
    const byKey = new Map<string, IssueSummary>();
    for (const issue of issues) byKey.set(issueSelectionKey(issue), issue);
    return [...selectedKeys].map((key) => byKey.get(key)).filter((issue): issue is IssueSummary => Boolean(issue));
  }, [issues, selectedKeys]);

  const detailPathFor = (issue: IssueSummary) => `/issues/${issue.number}?repo=${encodeURIComponent(issue.repoFullName)}`;

  const selectView = (viewId: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('view', viewId);
    setSearchParams(next, { replace: true });
  };

  const copyLinks = async () => {
    const links = selectedIssues.map((issue) => issueHtmlUrl(issue.owner, issue.repo, issue.number)).join('\n');
    if (!links) return;
    try {
      await navigator.clipboard.writeText(links);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
    setActionsOpen(false);
  };

  const selectedCount = selectedKeys.size;

  return (
    <div className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 px-3 py-1">
        <h1 className="min-w-0 flex-1 truncate text-body-ui font-medium text-default">My work</h1>
        {counts ? (
          <span className="hidden shrink-0 items-center gap-2 text-caption text-muted @2xl:flex">
            <span>{counts.open} open</span>
            <span aria-hidden="true">·</span>
            <span>{counts.closed} closed</span>
            <span aria-hidden="true">·</span>
            <span>{counts.unread} unread</span>
          </span>
        ) : null}
        <div className="flex shrink-0 items-center justify-end gap-1">
          <button
            type="button"
            className="inline-flex h-7 shrink-0 items-center rounded-medium border border-default bg-default px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover"
            onClick={() => setDialogOpen(true)}
          >
            New issue
          </button>
        </div>
      </div>

      {views.length > 0 ? (
        <>
          <WorkViewTabs
            views={views}
            activeViewId={activeView?.id ?? null}
            onSelect={(view) => selectView(view.id)}
            activeQuery={query}
            onCreateView={(name, viewQuery) => {
              const created = createView(name, viewQuery);
              selectView(created.id);
            }}
          />
          <IssueListView query={query} viewName={activeView?.name} selectedKeys={selectedKeys} onSelectionChange={setSelectedKeys} detailPathFor={detailPathFor} />
        </>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8">
          <p className="text-body-ui text-default">No views yet</p>
          <button
            type="button"
            className="inline-flex h-7 items-center rounded-medium border border-default bg-default px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover"
            onClick={() => {
              const created = createView('New view', 'state:open');
              selectView(created.id);
            }}
          >
            New view
          </button>
        </div>
      )}

      {selectedCount > 0 ? (
        <div className="pointer-events-none absolute bottom-6 left-1/2 z-50 -translate-x-1/2">
          <div
            role="group"
            aria-label="Selection actions"
            className="pointer-events-auto relative flex items-center gap-3 rounded-large border border-default surface-floating py-1.5 pr-1.5 pl-4 shadow-floating-medium"
          >
            <span className="whitespace-nowrap text-body-ui text-default">
              {selectedCount} {selectedCount === 1 ? 'item' : 'items'} selected
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={actionsOpen}
                className="inline-flex h-7 items-center rounded-medium bg-accent-emphasis px-2.5 text-body-ui font-medium text-on-emphasis"
                onClick={() => setActionsOpen((open) => !open)}
              >
                Actions
              </button>
              <button
                type="button"
                className="inline-flex h-7 items-center rounded-medium px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover"
                onClick={() => {
                  setSelectedKeys(new Set());
                  setActionsOpen(false);
                }}
              >
                Clear
              </button>
            </div>
            {actionsOpen ? (
              <div
                role="menu"
                className="absolute bottom-full left-0 mb-1 min-w-44 rounded-medium border border-default surface-floating py-1 shadow-floating-medium"
              >
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center px-2 py-1.5 text-left text-body-ui text-default hover:bg-control-transparent-hover"
                  onClick={() => void copyLinks()}
                >
                  Copy link
                </button>
              </div>
            ) : null}
            {copied ? (
              <span role="status" className="whitespace-nowrap text-caption text-muted">
                Copied
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      <CreateIssueDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        repositories={repositories}
        onCreated={(issue, repository) => {
          navigate(`/issues/${issue.number}?repo=${encodeURIComponent(repository)}`);
        }}
      />
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { REPOSITORY_BUILT_IN_ISSUE_VIEWS, type IssueSummary } from '@shared/domain/workItems';
import { Button, SearchInput } from '@/components/ui';
import { CreateIssueDialog } from '@/features/workItems/CreateIssueDialog';
import { IssueListView } from '@/features/workItems/IssueListView';
import { loadRepositoryNames } from '@/features/workItems/workItemsStore';
import { WorkViewTabs } from '@/features/myWork/WorkViewTabs';

const VIEWS = REPOSITORY_BUILT_IN_ISSUE_VIEWS;

export default function IssuesPage() {
  const navigate = useNavigate();
  const routeParams = useParams<{ owner?: string; repo?: string }>();
  const routeRepo = routeParams.owner && routeParams.repo ? `${routeParams.owner}/${routeParams.repo}` : '';
  const [activeViewId, setActiveViewId] = useState(VIEWS[0]?.id ?? '');
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [repositories, setRepositories] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    void loadRepositoryNames().then((names) => {
      if (!cancelled) setRepositories(names);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeView = VIEWS.find((view) => view.id === activeViewId) ?? VIEWS[0];
  const query = useMemo(() => {
    const base = activeView?.query ?? 'state:open';
    const text = search.trim();
    return text ? `${base} ${text}` : base;
  }, [activeView, search]);

  const detailPathFor = (issue: IssueSummary) => `/issues/${issue.number}?repo=${encodeURIComponent(issue.repoFullName)}`;

  return (
    <div className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 px-3 py-1">
        <h1 className="min-w-0 flex-1 truncate text-body-ui font-medium text-default">Issues</h1>
        <div className="flex shrink-0 items-center justify-end gap-1">
          <Button size="small" className="shrink-0" onClick={() => setDialogOpen(true)}>
            New issue
          </Button>
        </div>
      </div>
      <WorkViewTabs
        views={VIEWS}
        activeViewId={activeView?.id ?? null}
        onSelect={(view) => setActiveViewId(view.id)}
        ariaLabel="My work filters"
        trailing={
          <SearchInput
            value={search}
            aria-label="Search issues"
            placeholder="Search issues…"
            className="w-56"
            onClear={() => setSearch('')}
            onChange={(event) => setSearch(event.target.value)}
          />
        }
      />
      <IssueListView
        query={query}
        repos={routeRepo ? [routeRepo] : undefined}
        viewName={activeView?.name}
        detailPathFor={detailPathFor}
      />
      <CreateIssueDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        repositories={repositories}
        initialRepoFullName={routeRepo || undefined}
        onCreated={(issue, repository) => {
          navigate(`/issues/${issue.number}?repo=${encodeURIComponent(repository)}`);
        }}
      />
    </div>
  );
}

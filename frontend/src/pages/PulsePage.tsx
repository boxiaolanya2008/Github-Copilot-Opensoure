import { useCallback } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { RepoTargetPicker, parseRepoInput, type RepoTarget } from '@/features/activity/RepoTargetPicker';
import { PulseDashboard } from '@/features/pulse/PulseDashboard';

function resolveQueryScope(searchParams: URLSearchParams): RepoTarget | null {
  const owner = searchParams.get('owner')?.trim() ?? '';
  const repoRaw = searchParams.get('repo')?.trim() ?? '';
  if (repoRaw.includes('/')) {
    const parsed = parseRepoInput(repoRaw);
    if (parsed) return parsed;
  }
  if (owner && repoRaw) return { owner, repo: repoRaw };
  return null;
}

export default function PulsePage() {
  const { owner: routeOwner, repo: routeRepo } = useParams<{ owner?: string; repo?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const scopeLocked = Boolean(routeOwner && routeRepo);
  const queryScope = scopeLocked ? null : resolveQueryScope(searchParams);
  const owner = scopeLocked ? routeOwner : queryScope?.owner;
  const repo = scopeLocked ? routeRepo : queryScope?.repo;
  const handleScopeChange = useCallback(
    (target: RepoTarget | null) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          if (target) {
            next.set('owner', target.owner);
            next.set('repo', target.repo);
          } else {
            next.delete('owner');
            next.delete('repo');
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
      {!scopeLocked ? (
        <div className="flex shrink-0 items-center gap-2 border-b border-muted px-4 py-2">
          <RepoTargetPicker owner={owner} repo={repo} onChange={handleScopeChange} />
        </div>
      ) : null}
      <PulseDashboard owner={owner} repo={repo} />
    </div>
  );
}

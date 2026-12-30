import { PullRequestListView } from '@/features/pullRequests/PullRequestListView';

export default function PullsPage() {
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col" data-testid="pulls-page">
      <PullRequestListView />
    </div>
  );
}

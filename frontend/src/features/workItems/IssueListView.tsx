import type { IssueSummary } from '@shared/domain/workItems';
import { IssueRow } from './IssueRow';
import { SignInPrompt } from './SignInPrompt';
import { isSignInRequired } from './format';
import { useIssueList } from './useIssues';

export interface IssueListViewProps {
  query: string;
  repos?: string[];
  viewName?: string;
  selectedKeys?: Set<string>;
  onSelectionChange?: (next: Set<string>) => void;
  detailPathFor: (issue: IssueSummary) => string;
}

export function issueSelectionKey(issue: Pick<IssueSummary, 'repoFullName' | 'number'>): string {
  return `${issue.repoFullName}#${issue.number}`;
}

export function IssueListView({ query, repos, viewName, selectedKeys, onSelectionChange, detailPathFor }: IssueListViewProps) {
  const { status, issues, error, errorCode, reload } = useIssueList(query, repos);

  if (status === 'error') {
    if (isSignInRequired(errorCode, error)) {
      return <SignInPrompt onRetry={reload} />;
    }
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-10 text-center">
        <p className="text-body-ui font-medium text-default">Couldn&apos;t load items</p>
        <p className="max-w-md break-words text-body-small text-muted">{error}</p>
        <button
          type="button"
          className="mt-1 inline-flex h-7 items-center rounded-medium border border-default bg-default px-2.5 text-body-ui font-medium text-default hover:bg-control-transparent-hover"
          onClick={reload}
        >
          Try again
        </button>
      </div>
    );
  }

  if (status === 'loading' && issues.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center py-8 text-body-ui text-muted" role="status">
        Loading…
      </div>
    );
  }

  if (issues.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-1 px-4 py-10 text-center">
        <p className="text-body-ui font-medium text-default">Nothing here</p>
        <p className="text-body-small text-muted">{viewName ? `No items match "${viewName}".` : 'Items matching this filter will appear here.'}</p>
      </div>
    );
  }

  const toggle = (issue: IssueSummary, selected: boolean) => {
    if (!onSelectionChange) return;
    const next = new Set(selectedKeys ?? []);
    const key = issueSelectionKey(issue);
    if (selected) next.add(key);
    else next.delete(key);
    onSelectionChange(next);
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto" role="region" aria-label="Items">
      <div className="flex flex-col">
        {issues.map((issue) => {
          const key = issueSelectionKey(issue);
          return (
            <IssueRow
              key={key}
              issue={issue}
              detailPath={detailPathFor(issue)}
              selected={selectedKeys?.has(key)}
              onSelectedChange={onSelectionChange ? (selected) => toggle(issue, selected) : undefined}
            />
          );
        })}
      </div>
    </div>
  );
}

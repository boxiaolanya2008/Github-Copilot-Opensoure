import type { ReactNode } from 'react';
import type { PullRequestDetail } from '@shared/domain/pullRequests';
import { reviewStateLabel } from '@shared/domain/pullRequests';
import { CommentIcon } from './icons';

interface PullRequestSidebarProps {
  pullRequest: PullRequestDetail;
}

function SidebarSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5 border-b border-muted px-3 py-3">
      <h3 className="text-caption font-semibold text-muted">{title}</h3>
      {children}
    </section>
  );
}

function Pill({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-muted px-2 py-0.5 text-caption text-default">
      {children}
    </span>
  );
}

export function PullRequestSidebar({ pullRequest }: PullRequestSidebarProps) {
  const reviewers = [...pullRequest.requestedReviewers];
  const reviewAuthorLogins = new Set(reviewers.map((reviewer) => reviewer.login));
  const latestByAuthor = new Map<string, string>();
  for (const review of pullRequest.reviews) {
    latestByAuthor.set(review.author.login, review.state);
  }

  return (
    <aside className="flex w-full shrink-0 flex-col border-l border-muted bg-default md:w-[280px]" aria-label="Pull request details">
      <SidebarSection title="Reviewers">
        {reviewers.length === 0 && latestByAuthor.size === 0 ? (
          <span className="text-body-small text-muted">No reviewers</span>
        ) : (
          <div className="flex flex-col gap-1.5">
            {reviewers.map((reviewer) => (
              <div key={reviewer.login} className="flex items-center justify-between gap-2 text-body-small">
                <span className="truncate text-default">{reviewer.name || reviewer.login}</span>
                <span className="shrink-0 text-caption text-muted">{reviewStateLabel(latestByAuthor.get(reviewer.login) ?? 'PENDING')}</span>
              </div>
            ))}
            {[...latestByAuthor.entries()]
              .filter(([login]) => !reviewAuthorLogins.has(login))
              .map(([login, state]) => (
                <div key={login} className="flex items-center justify-between gap-2 text-body-small">
                  <span className="truncate text-default">{login}</span>
                  <span className="shrink-0 text-caption text-muted">{reviewStateLabel(state)}</span>
                </div>
              ))}
          </div>
        )}
      </SidebarSection>

      <SidebarSection title="Assignees">
        {pullRequest.assignees.length === 0 ? (
          <span className="text-body-small text-muted">No assignees</span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {pullRequest.assignees.map((assignee) => (
              <Pill key={assignee.login}>{assignee.name || assignee.login}</Pill>
            ))}
          </div>
        )}
      </SidebarSection>

      <SidebarSection title="Labels">
        {pullRequest.labels.length === 0 ? (
          <span className="text-body-small text-muted">No labels</span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {pullRequest.labels.map((label) => (
              <span
                key={label.name}
                className="inline-flex items-center gap-1 rounded-full border border-muted px-2 py-0.5 text-caption text-default"
              >
                <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: `#${label.color}` }} />
                {label.name}
              </span>
            ))}
          </div>
        )}
      </SidebarSection>

      <SidebarSection title="Milestone">
        {pullRequest.milestone ? (
          <Pill>{pullRequest.milestone.title}</Pill>
        ) : (
          <span className="text-body-small text-muted">No milestone</span>
        )}
      </SidebarSection>

      {pullRequest.linkedIssues.length > 0 ? (
        <SidebarSection title="Linked issues">
          <div className="flex flex-col gap-1.5">
            {pullRequest.linkedIssues.map((issue) => (
              <div key={issue.number} className="flex min-w-0 items-start gap-1.5 text-body-small">
                <span className="mt-0.5 flex shrink-0 text-muted">
                  <CommentIcon size={12} />
                </span>
                <span className="min-w-0 truncate text-default">
                  #{issue.number} {issue.title}
                </span>
              </div>
            ))}
          </div>
        </SidebarSection>
      ) : null}

      {pullRequest.commits.length > 0 ? (
        <SidebarSection title="Commits">
          <div className="flex flex-col gap-1.5">
            {pullRequest.commits.map((commit) => (
              <div key={commit.sha} className="flex min-w-0 items-baseline gap-2 text-body-small">
                <span className="shrink-0 font-mono text-caption text-muted">{commit.shortSha}</span>
                <span className="truncate text-default">{commit.title}</span>
              </div>
            ))}
          </div>
        </SidebarSection>
      ) : null}
    </aside>
  );
}

export default PullRequestSidebar;

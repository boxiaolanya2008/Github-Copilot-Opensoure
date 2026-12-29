import { Link } from 'react-router-dom';
import type { RepositoryCommit } from '@shared/domain/repositories';
import { timeAgo } from '@/lib/utils';
import { authorInitial, commitSubject, groupCommitsByDay, shortSha } from './format';
import { repoCommitHref } from './paths';

export interface CommitListProps {
  commits: RepositoryCommit[];
  owner: string;
  name: string;
  repositoryLabel?: string;
}

export function CommitList({ commits, owner, name, repositoryLabel }: CommitListProps) {
  const groups = groupCommitsByDay(commits);
  return (
    <div className="repo-commit-timeline">
      {groups.map((group) => (
        <section className="repo-commit-day" key={group.key}>
          <h3 className="repo-commit-day-label">{group.label}</h3>
          <ul className="repo-commit-list">
            {group.commits.map((commit) => (
              <li className="repo-commit-row" key={commit.sha}>
                <span className="repo-commit-avatar" aria-hidden="true" title={commit.author.name}>
                  {authorInitial(commit.author.login, commit.author.name)}
                </span>
                <div className="repo-commit-main">
                  <Link className="repo-commit-subject" to={repoCommitHref(owner, name, commit.sha)}>
                    {commitSubject(commit.message)}
                  </Link>
                  <div className="repo-commit-meta">
                    <span>{commit.author.name}</span>
                    <span className="subtle">committed {timeAgo(commit.committedAt)}</span>
                    {repositoryLabel ? <span className="ui-badge">{repositoryLabel}</span> : null}
                  </div>
                </div>
                <div className="repo-commit-side">
                  <span className="repo-diff-add">+{commit.additions}</span>
                  <span className="repo-diff-del">-{commit.deletions}</span>
                  <Link className="repo-commit-sha mono" to={repoCommitHref(owner, name, commit.sha)} title={commit.sha}>
                    {shortSha(commit.sha)}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { RepositoryCommit } from '@shared/domain/repositories';
import { formatDateTime, pluralize } from '@/lib/utils';
import { DiffStat, DiffView } from './DiffView';
import { authorInitial, commitBody, commitSubject } from './format';
import { repoBaseHref } from './paths';

export interface CommitDetailPanelProps {
  owner: string;
  name: string;
  commit: RepositoryCommit;
  backHref?: string;
  backLabel?: string;
}

export function CommitDetailPanel({ owner, name, commit, backHref, backLabel }: CommitDetailPanelProps) {
  const [copied, setCopied] = useState(false);

  const copySha = async () => {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(commit.sha);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const body = commitBody(commit.message);

  return (
    <div className="repo-commit-detail">
      {backHref ? (
        <Link className="repo-back-link" to={backHref}>
          ← {backLabel ?? 'Back to commits'}
        </Link>
      ) : null}

      <article className="ui-card repo-commit-card">
        <header className="repo-commit-card-head">
          <h2 className="repo-commit-title">{commitSubject(commit.message) || '(no commit message)'}</h2>
          {body ? <p className="repo-commit-body">{body}</p> : null}
        </header>
        <div className="repo-commit-card-meta">
          <span className="repo-commit-avatar" aria-hidden="true">
            {authorInitial(commit.author.login, commit.author.name)}
          </span>
          <div className="repo-commit-author">
            <strong>{commit.author.name}</strong>
            <span className="subtle">
              @{commit.author.login} committed {formatDateTime(commit.committedAt)}
            </span>
          </div>
        </div>
        <div className="repo-commit-card-actions">
          <button type="button" className="ui-btn ui-btn--sm" onClick={() => void copySha()} title={commit.sha}>
            <span className="mono">{copied ? 'Copied full hash' : commit.sha.slice(0, 12)}</span>
          </button>
          <DiffStat additions={commit.additions} deletions={commit.deletions} />
          <span className="subtle">{pluralize(commit.changedFiles, 'file')} changed</span>
          <Link className="ui-btn ui-btn--sm" to={repoBaseHref(owner, name)}>
            Browse files at this commit
          </Link>
        </div>
      </article>

      <section className="repo-commit-files" aria-label="Changed files">
        <h3 className="repo-commit-files-title">Changes</h3>
        <DiffView files={commit.files ?? []} />
      </section>
    </div>
  );
}

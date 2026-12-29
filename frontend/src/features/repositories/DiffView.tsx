import type { RepositoryCommitFileChange } from '@shared/domain/repositories';
import { patchLineKind } from './format';

const STATUS_LABEL: Record<RepositoryCommitFileChange['status'], string> = {
  added: 'Added',
  modified: 'Modified',
  deleted: 'Deleted',
  renamed: 'Renamed',
};

const STATUS_TONE: Record<RepositoryCommitFileChange['status'], string> = {
  added: 'success',
  modified: 'accent',
  deleted: 'danger',
  renamed: 'purple',
};

export function DiffStat({ additions, deletions }: { additions: number; deletions: number }) {
  return (
    <span className="repo-diff-stat">
      <span className="repo-diff-add">+{additions}</span>
      <span className="repo-diff-del">-{deletions}</span>
    </span>
  );
}

export function DiffView({ files }: { files: RepositoryCommitFileChange[] }) {
  if (files.length === 0) {
    return <div className="repo-diff-empty">This commit has no file changes.</div>;
  }
  return (
    <div className="repo-diff">
      {files.map((file) => {
        const patchLines = file.patch.length > 0 ? file.patch.split('\n') : [];
        return (
          <section className="repo-diff-file" key={`${file.status}:${file.path}`}>
            <header className="repo-diff-file-header">
              <div className="repo-diff-file-path">
                <span className={`ui-badge ui-badge--${STATUS_TONE[file.status]}`}>{STATUS_LABEL[file.status]}</span>
                <span className="mono">{file.path}</span>
                {file.previousPath ? <span className="subtle">from {file.previousPath}</span> : null}
              </div>
              <DiffStat additions={file.additions} deletions={file.deletions} />
            </header>
            {patchLines.length === 0 ? (
              <div className="repo-diff-file-note">No content changes</div>
            ) : (
              <div className="repo-diff-patch" role="table" aria-label={`${file.path} diff`}>
                {patchLines.map((line, index) => {
                  const kind = patchLineKind(line);
                  return (
                    <div className={`repo-diff-line repo-diff-line--${kind}`} key={index}>
                      <span className="repo-diff-marker" aria-hidden="true">
                        {kind === 'add' ? '+' : kind === 'del' ? '-' : kind === 'hunk' ? '@' : ' '}
                      </span>
                      <span className="repo-diff-text">{kind === 'hunk' ? line : line.slice(1)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

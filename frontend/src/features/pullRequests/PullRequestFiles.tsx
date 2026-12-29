import { useState, type FormEvent } from 'react';
import type { PullRequestDetail } from '@shared/domain/pullRequests';
import { fileChangeKindLabel } from '@shared/domain/pullRequests';
import { cx } from '@/lib/utils';
import { PullRequestDiffStat } from './PullRequestStatus';

interface PullRequestFilesProps {
  detail: PullRequestDetail;
  busy: string | null;
  onAddFileComment: (path: string, line: number, body: string) => Promise<boolean>;
}

export function PullRequestFiles({ detail, busy, onAddFileComment }: PullRequestFilesProps) {
  const [activePath, setActivePath] = useState<string | null>(null);
  const [lineInput, setLineInput] = useState('');
  const [bodyDraft, setBodyDraft] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const totalLines = detail.additions + detail.deletions;
  const additionPercent = totalLines > 0 ? Math.round((detail.additions / totalLines) * 100) : 0;

  const closeForm = () => {
    setActivePath(null);
    setLineInput('');
    setBodyDraft('');
    setLocalError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>, path: string) => {
    event.preventDefault();
    const line = Number(lineInput);
    if (!Number.isInteger(line) || line < 1) {
      setLocalError('Line number must be a positive integer.');
      return;
    }
    if (!bodyDraft.trim()) {
      setLocalError('Comment body cannot be empty.');
      return;
    }
    setLocalError(null);
    const ok = await onAddFileComment(path, line, bodyDraft.trim());
    if (ok) closeForm();
  };

  return (
    <div className="stack">
      <div className="pr-files-summary row-wrap">
        <span>
          {detail.files.length} {detail.files.length === 1 ? 'file' : 'files'} changed
        </span>
        <PullRequestDiffStat additions={detail.additions} deletions={detail.deletions} />
        {totalLines > 0 && (
          <span className="pr-diffstat-bar" aria-hidden="true">
            <span style={{ width: `${additionPercent}%` }} className="pr-diffstat-bar__add" />
            <span style={{ width: `${100 - additionPercent}%` }} className="pr-diffstat-bar__del" />
          </span>
        )}
      </div>

      {detail.files.length === 0 ? (
        <div className="ui-empty">
          <div>No files changed</div>
          <div className="subtle">This pull request has no file changes.</div>
        </div>
      ) : (
        <div className="pr-file-list">
          {detail.files.map((file) => {
            const isActive = activePath === file.path;
            return (
              <article className="pr-file" key={file.path}>
                <header className="pr-file__header">
                  <span className={cx('pr-file-kind', `pr-file-kind--${file.changeKind}`)}>
                    {fileChangeKindLabel(file.changeKind)}
                  </span>
                  <span className="pr-file__path mono">{file.path}</span>
                  <span className="grow" />
                  <PullRequestDiffStat additions={file.additions} deletions={file.deletions} />
                  <button
                    type="button"
                    className="ui-btn ui-btn--sm"
                    onClick={() => (isActive ? closeForm() : (closeForm(), setActivePath(file.path)))}
                    disabled={busy !== null}
                    aria-expanded={isActive}
                  >
                    Comment on line
                  </button>
                </header>
                {file.summary && <p className="pr-file__summary">{file.summary}</p>}
                {isActive && (
                  <form className="pr-inline-form" onSubmit={(event) => void handleSubmit(event, file.path)}>
                    <div className="pr-form-row">
                      <label className="ui-field-label" htmlFor={`pr-line-${file.path}`}>
                        Line
                      </label>
                      <input
                        id={`pr-line-${file.path}`}
                        className="ui-input pr-line-input"
                        type="number"
                        min={1}
                        value={lineInput}
                        onChange={(event) => setLineInput(event.target.value)}
                        placeholder="42"
                      />
                    </div>
                    <textarea
                      className="ui-textarea"
                      value={bodyDraft}
                      onChange={(event) => setBodyDraft(event.target.value)}
                      placeholder={`Comment on ${file.path}…`}
                      aria-label="Review comment"
                    />
                    {localError && (
                      <div className="ui-banner ui-banner--danger" role="alert">
                        {localError}
                      </div>
                    )}
                    <div className="pr-form-actions">
                      <button type="button" className="ui-btn" onClick={closeForm} disabled={busy !== null}>
                        Cancel
                      </button>
                      <button type="submit" className="ui-btn ui-btn--primary" disabled={busy !== null}>
                        {busy === 'file-comment' ? 'Posting…' : 'Post review comment'}
                      </button>
                    </div>
                  </form>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

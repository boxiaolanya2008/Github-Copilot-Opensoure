import { useState, type FormEvent } from 'react';
import type { IssueComment } from '@shared/domain/workItems';
import { formatDateTime } from '@/lib/utils';
import { initials } from './format';

export interface IssueCommentsProps {
  comments: IssueComment[];
  posting: boolean;
  onSubmit: (body: string) => Promise<void> | void;
}

export function IssueComments({ comments, posting, onSubmit }: IssueCommentsProps) {
  const [body, setBody] = useState('');

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = body.trim();
    if (!trimmed || posting) return;
    Promise.resolve(onSubmit(trimmed)).then(
      () => setBody(''),
      () => undefined,
    );
  };

  return (
    <section className="wi-comments" aria-label="Conversation">
      <h3 className="wi-section-title">
        {comments.length === 0 ? 'No comments yet' : `${comments.length} ${comments.length === 1 ? 'comment' : 'comments'}`}
      </h3>

      {comments.length > 0 && (
        <ol className="wi-comment-list">
          {comments.map((comment) => (
            <li key={comment.id} className="wi-comment">
              <span className="ui-avatar wi-avatar-md" aria-hidden="true">
                {initials(comment.author)}
              </span>
              <div className="wi-comment-main">
                <div className="wi-comment-meta">
                  <strong>{comment.author}</strong>
                  <span className="muted">commented {formatDateTime(comment.createdAt)}</span>
                </div>
                <div className="wi-comment-body">{comment.body}</div>
              </div>
            </li>
          ))}
        </ol>
      )}

      <form className="wi-comment-composer" onSubmit={handleSubmit}>
        <label className="ui-field">
          <span className="ui-field-label">Add a comment</span>
          <textarea
            className="ui-textarea wi-comment-input"
            placeholder="Leave a comment"
            value={body}
            disabled={posting}
            onChange={(event) => setBody(event.target.value)}
          />
        </label>
        <div className="wi-comment-actions">
          <button type="submit" className="ui-btn ui-btn--primary" disabled={posting || body.trim().length === 0}>
            {posting ? 'Commenting…' : 'Comment'}
          </button>
        </div>
      </form>
    </section>
  );
}

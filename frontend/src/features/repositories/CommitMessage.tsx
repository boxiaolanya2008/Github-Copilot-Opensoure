import { Link } from 'react-router-dom';
import { commitAuthorLinkClass } from './CommitAuthors';
import { iterateMessageReferences } from './format';

export interface CommitMessageProps {
  message: string;
  owner?: string;
  repo?: string;
  pullRequestNumber?: number | null;
  htmlUrl?: string;
  className?: string;
}

function issueHref(htmlUrl: string | undefined, number: number): string | null {
  if (!htmlUrl) return null;
  return `${htmlUrl.replace(/\/$/, '')}/issues/${number}`;
}

export function CommitMessage({ message, owner, repo, pullRequestNumber, htmlUrl, className = 'block wrap-anywhere font-normal text-body-ui text-default' }: CommitMessageProps) {
  const nodes: JSX.Element[] = [];
  let cursor = 0;
  for (const reference of iterateMessageReferences(message)) {
    if (reference.index > cursor) {
      nodes.push(<span key={`text:${cursor}`}>{message.slice(cursor, reference.index)}</span>);
    }
    if (owner && repo && pullRequestNumber === reference.number) {
      nodes.push(
        <Link
          key={`${reference.index}:${reference.text}`}
          to={`/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${reference.number}`}
          className={`relative ${commitAuthorLinkClass}`}
        >
          {reference.text}
        </Link>,
      );
    } else {
      const href = issueHref(htmlUrl, reference.number);
      nodes.push(
        href ? (
          <a key={`${reference.index}:${reference.text}`} href={href} target="_blank" rel="noreferrer" className={`relative ${commitAuthorLinkClass}`}>
            {reference.text}
          </a>
        ) : (
          <span key={`${reference.index}:${reference.text}`}>{reference.text}</span>
        ),
      );
    }
    cursor = reference.index + reference.text.length;
  }
  if (cursor < message.length) nodes.push(<span key={`text:${cursor}`}>{message.slice(cursor)}</span>);
  return <span className={className}>{nodes.length > 0 ? nodes : message}</span>;
}

import type { RepositoryCoauthor } from '@shared/domain/repositories';
import { Avatar } from './ui';

export interface CommitAuthorInput {
  name?: string | null;
  avatarUrl?: string | null;
  user?: { login: string } | null;
}

export const commitAuthorLinkClass =
  'cursor-default rounded-small text-accent underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default';

export function commitAuthorName(author: CommitAuthorInput | null | undefined): string {
  return author?.user?.login ?? author?.name ?? 'Unknown author';
}

export function CommitAuthors({
  author,
  coauthors,
  className = '',
}: {
  author: CommitAuthorInput;
  coauthors?: RepositoryCoauthor[] | null;
  className?: string;
}) {
  const list = [author, ...(coauthors ?? [])];
  const names = list.map((entry) => commitAuthorName(entry));
  return (
    <span className={`inline-flex min-w-0 flex-wrap items-baseline gap-2 ${className}`}>
      <span className="flex min-w-0 flex-wrap self-center">
        {list.map((entry, index) => (
          <span
            key={`${names[index]}-${index}`}
            role="img"
            aria-label={names[index]}
            title={names[index]}
            className={`relative inline-flex shrink-0 cursor-default rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default ${index > 0 ? '-ml-1' : ''}`}
            style={{ zIndex: list.length - index }}
          >
            <Avatar
              src={index === 0 || entry?.user ? entry?.avatarUrl ?? undefined : undefined}
              fullName={names[index]}
              size={20}
            />
          </span>
        ))}
      </span>
      <span className="min-w-0 wrap-anywhere">
        {names.length > 2 ? (
          <span className="font-medium">{names.length} people</span>
        ) : (
          names.map((name, index) => (
            <span key={`${name}-${index}`}>
              {index > 0 ? (index === names.length - 1 ? ' and ' : ', ') : null}
              <span className="font-medium">{name}</span>
            </span>
          ))
        )}
      </span>
    </span>
  );
}

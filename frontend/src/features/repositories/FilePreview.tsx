import { useState } from 'react';
import type { RepositoryFilePreview, RepositorySummary } from '@shared/domain/repositories';
import { formatBytes } from './format';
import { MarkdownContent } from './MarkdownContent';
import { CheckIcon, CopyIcon, LinkIcon } from './icons';
import { Button, IconButton } from './ui';

export interface FilePreviewProps {
  repository: RepositorySummary;
  path: string;
  preview: RepositoryFilePreview;
  size: number | null;
  reference: string;
  commitSha: string | null;
  isSymbolicLink?: boolean;
}

function blobUrl(repository: RepositorySummary, commitSha: string | null, path: string): string | null {
  if (!commitSha) return null;
  return `${repository.htmlUrl.replace(/\/$/, '')}/blob/${commitSha}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

export function FilePreview({ repository, path, preview, size, reference, commitSha, isSymbolicLink = false }: FilePreviewProps) {
  const [copied, setCopied] = useState<'path' | 'link' | null>(null);
  const fileName = path.split('/').at(-1) ?? path;
  const permalink = blobUrl(repository, commitSha, path) ?? `${repository.htmlUrl}/blob/${encodeURIComponent(reference)}/${path}`;

  const copy = async (kind: 'path' | 'link') => {
    try {
      await navigator.clipboard.writeText(kind === 'path' ? path : permalink);
      setCopied(kind);
      window.setTimeout(() => setCopied((current) => (current === kind ? null : current)), 1500);
    } catch {
      return;
    }
  };

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-medium border border-default bg-default">
      <header className="flex min-h-10 flex-wrap items-center gap-2 border-b border-default bg-muted px-3 py-2 text-body-small">
        <span className="min-w-0 flex-1 truncate font-medium text-default">{fileName}</span>
        {isSymbolicLink ? <span className="shrink-0 text-body-small text-muted">Symbolic link</span> : null}
        {size !== null ? <span className="shrink-0 text-muted">{formatBytes(size)}</span> : null}
        <div className="flex shrink-0 items-center gap-1">
          <Button size="small" variant="invisible" leadingVisual={copied === 'path' ? <CheckIcon size={14} /> : <CopyIcon size={14} />} onClick={() => void copy('path')}>
            Copy path
          </Button>
          <Button size="small" variant="invisible" leadingVisual={copied === 'link' ? <CheckIcon size={14} /> : <LinkIcon size={14} />} onClick={() => void copy('link')}>
            Copy permalink
          </Button>
          <IconButton
            label="Open on GitHub"
            icon={<LinkIcon size={14} />}
            onClick={() => window.open(permalink, '_blank', 'noreferrer')}
          />
        </div>
      </header>
      {preview.kind === 'text' && /\.(md|markdown)$/i.test(path) ? (
        <div className="min-w-0 overflow-auto p-4">
          <MarkdownContent text={preview.text} />
        </div>
      ) : preview.kind === 'text' ? (
        <pre className="min-w-0 overflow-auto py-2 font-mono text-body-small leading-[20px] text-default">
          <code className="block min-w-fit">
            {preview.text.split('\n').map((line, index) => (
              <span key={index} className="flex min-w-0">
                <span className="w-12 shrink-0 select-none pr-3 text-right text-muted" aria-hidden="true">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 whitespace-pre pr-3" data-selectable="true">
                  {line || ' '}
                </span>
              </span>
            ))}
          </code>
        </pre>
      ) : preview.kind === 'image' ? (
        <div className="flex items-center justify-center overflow-auto p-4">
          <img src={`data:${preview.mediaType};base64,${preview.base64}`} alt={path} className="max-w-full" />
        </div>
      ) : (
        <p className="p-4 text-body-small text-muted">{preview.reason || 'This file cannot be previewed.'}</p>
      )}
    </section>
  );
}

import { useState } from 'react';
import type { RepositoryFilePreview, RepositorySummary } from '@shared/domain/repositories';
import { showToast } from '@/stores/notificationStore';
import { copyTextToClipboard } from './clipboard';
import { formatBytes } from './format';
import { MarkdownContent } from './MarkdownContent';
import { LinkIcon } from './icons';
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

function isMarkdownPath(path: string): boolean {
  return /\.(md|markdown)$/i.test(path);
}

function previewBlob(preview: RepositoryFilePreview): Blob {
  if (preview.kind === 'text') return new Blob([preview.text], { type: 'text/plain;charset=utf-8' });
  if (preview.kind === 'image') {
    const binary = window.atob(preview.base64);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new Blob([bytes], { type: preview.mediaType });
  }
  throw new Error('The file could not be downloaded.');
}

export function FilePreview({ repository, path, preview, size, reference, commitSha, isSymbolicLink = false }: FilePreviewProps) {
  const [markdownView, setMarkdownView] = useState<'preview' | 'source'>('preview');
  const [imageFailed, setImageFailed] = useState(false);
  const fileName = path.split('/').at(-1) ?? path;
  const permalink = blobUrl(repository, commitSha, path) ?? `${repository.htmlUrl}/blob/${encodeURIComponent(reference)}/${path}`;
  const isMarkdown = preview.kind === 'text' && isMarkdownPath(path);
  const lineCount = preview.kind === 'text' ? preview.text.split('\n').length : null;
  const locCount = preview.kind === 'text' ? preview.text.split('\n').filter((line) => line.trim().length > 0).length : null;
  const showMarkdownPreview = isMarkdown && markdownView === 'preview';

  const download = () => {
    try {
      const url = URL.createObjectURL(previewBlob(preview));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      anchor.click();
      URL.revokeObjectURL(url);
      showToast({ title: 'File downloaded', description: fileName, type: 'success' });
    } catch (error) {
      showToast({
        title: 'Download failed',
        description: error instanceof Error ? error.message : 'The file could not be downloaded.',
        type: 'error',
      });
    }
  };

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-medium border border-default bg-default">
      <header className="flex min-h-10 flex-wrap items-center gap-2 border-b border-default bg-muted px-3 py-2 text-body-small">
        <span className="min-w-0 flex-1 truncate font-medium text-default">{fileName}</span>
        <span className="shrink-0 text-body-small text-muted" data-testid="repository-file-metadata">
          {isSymbolicLink ? <span>Symbolic link</span> : null}
          {isSymbolicLink && lineCount !== null ? ' · ' : null}
          {lineCount !== null && locCount !== null ? `${lineCount} ${lineCount === 1 ? 'line' : 'lines'} (${locCount} loc)` : null}
          {locCount !== null && size !== null ? ' · ' : null}
          {size !== null ? formatBytes(size) : null}
        </span>
        {isMarkdown ? (
          <div role="group" aria-label="Markdown view" className="flex shrink-0 items-center gap-0.5 rounded-medium border border-default p-0.5">
            {(['preview', 'source'] as const).map((view) => (
              <button
                key={view}
                type="button"
                aria-pressed={markdownView === view}
                onClick={() => setMarkdownView(view)}
                className={`rounded-small px-2 py-0.5 text-body-small outline-none focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default ${
                  markdownView === view ? 'bg-control-transparent-selected text-default' : 'text-muted hover:bg-control-transparent-hover hover:text-default'
                }`}
              >
                {view === 'preview' ? 'Preview' : 'Source'}
              </button>
            ))}
          </div>
        ) : null}
        <div className="flex shrink-0 items-center gap-1">
          <Button size="small" variant="invisible" onClick={() => void copyTextToClipboard(path, { success: 'Copied repository path.', failure: 'Could not copy the repository path.' })}>
            Copy path
          </Button>
          <Button size="small" variant="invisible" onClick={() => void copyTextToClipboard(permalink, { success: 'Copied file link.', failure: 'Could not copy the file link.' })}>
            Copy permalink
          </Button>
          <Button size="small" variant="invisible" onClick={download}>
            Download file
          </Button>
          <IconButton
            label="Open on GitHub"
            icon={<LinkIcon size={14} />}
            onClick={() => window.open(permalink, '_blank', 'noreferrer')}
          />
        </div>
      </header>
      {preview.kind === 'text' && showMarkdownPreview ? (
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
        imageFailed ? (
          <p className="p-4 text-body-small text-muted">This repository image cannot be previewed.</p>
        ) : (
          <div className="flex items-center justify-center overflow-auto p-4">
            <img
              src={`data:${preview.mediaType};base64,${preview.base64}`}
              alt={path}
              className="max-w-full"
              onError={() => setImageFailed(true)}
            />
          </div>
        )
      ) : (
        <p className="p-4 text-body-small text-muted">{preview.reason || 'This file cannot be previewed.'}</p>
      )}
    </section>
  );
}

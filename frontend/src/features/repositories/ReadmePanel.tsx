import { useEffect, useMemo, useState } from 'react';
import type { RepositoryFileEntry, RepositorySummary } from '@shared/domain/repositories';
import { fetchRepositoryCode } from './api';
import { MarkdownContent } from './MarkdownContent';
import { Button, Spinner } from './ui';

export interface ReadmePanelProps {
  repository: RepositorySummary;
  reference: string;
  commitSha: string | null;
  entries: RepositoryFileEntry[];
}

interface DocumentEntry {
  key: string;
  label: string;
  path: string;
}

function findReadme(entries: RepositoryFileEntry[]): RepositoryFileEntry | undefined {
  const candidates = ['readme.md', 'readme.markdown', 'readme', 'readme.txt', 'readme.rst'];
  for (const candidate of candidates) {
    const found = entries.find((entry) => entry.kind === 'file' && entry.name.toLowerCase() === candidate);
    if (found) return found;
  }
  return undefined;
}

function findMatch(entries: RepositoryFileEntry[], pattern: RegExp): RepositoryFileEntry | undefined {
  return entries.find((entry) => entry.kind === 'file' && pattern.test(entry.name));
}

export function ReadmePanel({ repository, reference, commitSha, entries }: ReadmePanelProps) {
  const documents = useMemo<DocumentEntry[]>(() => {
    const result: DocumentEntry[] = [];
    const readme = findReadme(entries);
    if (readme) result.push({ key: 'readme', label: 'README', path: readme.path });
    const agents = findMatch(entries, /^agents?\.md$/i);
    if (agents && agents.path !== readme?.path) result.push({ key: 'agents', label: 'AGENTS', path: agents.path });
    const conduct = findMatch(entries, /^code[-_]?of[-_]?conduct(?:\.[^.]+)?$/i);
    if (conduct) result.push({ key: 'conduct', label: 'Code of conduct', path: conduct.path });
    const contributing = findMatch(entries, /^contributing(?:\.[^.]+)?$/i);
    if (contributing) result.push({ key: 'contributing', label: 'Contributing', path: contributing.path });
    const license = findMatch(entries, /^(licen[sc]e|copying)([.-]|$)/i);
    if (license) result.push({ key: 'license', label: 'License', path: license.path });
    const security = findMatch(entries, /^security(?:\.[^.]+)?$/i);
    if (security) result.push({ key: 'security', label: 'Security', path: security.path });
    return result;
  }, [entries]);

  const [activeKey, setActiveKey] = useState('readme');
  const [documentsState, setDocumentsState] = useState<Record<string, { status: 'loading' | 'ready' | 'error'; text?: string; error?: string }>>({});
  const [retryToken, setRetryToken] = useState(0);

  const activeDocument = documents.find((doc) => doc.key === activeKey) ?? documents[0];
  const documentKey = activeDocument ? `${activeDocument.path}:${reference}:${commitSha ?? ''}:${retryToken}` : '';

  useEffect(() => {
    if (!activeDocument) return;
    const key = documentKey;
    if (documentsState[key]) return;
    const controller = new AbortController();
    setDocumentsState((current) => ({ ...current, [key]: { status: 'loading' } }));
    fetchRepositoryCode({ target: repository, path: activeDocument.path, reference, commitSha: commitSha ?? undefined }, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result.kind !== 'file' || result.preview.kind !== 'text') {
          setDocumentsState((current) => ({ ...current, [key]: { status: 'error', error: 'This file cannot be previewed.' } }));
          return;
        }
        setDocumentsState((current) => ({ ...current, [key]: { status: 'ready', text: result.preview.kind === 'text' ? result.preview.text : '' } }));
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setDocumentsState((current) => ({
          ...current,
          [key]: { status: 'error', error: error instanceof Error ? error.message : String(error) },
        }));
      });
    return () => controller.abort();
  }, [activeDocument, commitSha, documentKey, reference, repository, retryToken]);

  if (!activeDocument) return null;
  const state = documentsState[documentKey];
  const isMarkdown = activeDocument.path.toLowerCase().endsWith('.md') || activeDocument.key === 'readme';

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-medium border border-default bg-default">
      <div className="flex min-h-10 flex-wrap items-center gap-1 border-b border-default px-2 py-1" role="tablist" aria-label="Repository document">
        {documents.map((doc) => {
          const active = doc.key === activeDocument.key;
          return (
            <button
              key={doc.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveKey(doc.key)}
              className={`rounded-medium px-2 py-1 text-body-small outline-none focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-focus-default ${
                active ? 'bg-control-transparent-selected font-medium text-default' : 'text-muted hover:bg-control-transparent-hover hover:text-default'
              }`}
            >
              {doc.label}
            </button>
          );
        })}
      </div>
      <div className="min-w-0 p-4">
        {!state || state.status === 'loading' ? (
          <div className="flex items-center gap-2 p-2 text-body-small text-muted">
            <Spinner size="small" srText={null} />
            <span>Loading…</span>
          </div>
        ) : state.status === 'error' ? (
          <div className="flex flex-wrap items-center gap-3 p-2">
            <p className="break-words text-body-medium text-danger" role="alert" data-selectable="true">
              {activeDocument.label} could not be loaded: {state.error}
            </p>
            <Button size="small" onClick={() => setRetryToken((value) => value + 1)}>
              Retry
            </Button>
          </div>
        ) : isMarkdown ? (
          <MarkdownContent text={state.text ?? ''} />
        ) : (
          <pre className="overflow-auto font-mono text-body-small leading-[20px]" data-selectable="true">
            <code>{state.text ?? ''}</code>
          </pre>
        )}
      </div>
    </section>
  );
}

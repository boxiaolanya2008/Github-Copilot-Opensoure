import { useEffect, useState } from 'react';
import { ChevronRightIcon, ToolIcon } from './icons';
import { formatTimestamp } from './format';
import type { ToolCardProps } from './types';

const TRIGGER_CLASS =
  'flex w-full cursor-pointer items-center gap-2 text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default';

const MAX_PREVIEW_CHARS = 1200;
const TIMEOUT_RE = /timed?\s*out|timeout/i;

const FETCH_TOOLS = new Set(['web_fetch', 'fetch_url', 'fetch', 'browse_page', 'open_page']);
const SEARCH_TOOLS = new Set(['web_search', 'search_web']);

function parseRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  return null;
}

function readString(record: Record<string, unknown> | null, keys: string[]): string {
  if (!record) return '';
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return '';
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
}

function isHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

interface ExtractedOutput {
  output: string;
  error: string;
  timeout: boolean;
}

function extractOutput(value: unknown, depth = 0): ExtractedOutput {
  if (value === null || value === undefined) return { output: '', error: '', timeout: false };
  if (typeof value === 'string') return { output: value, error: '', timeout: false };
  if (typeof value === 'number' || typeof value === 'boolean') {
    return { output: String(value), error: '', timeout: false };
  }
  if (typeof value === 'object' && !Array.isArray(value) && depth < 2) {
    const record = value as Record<string, unknown>;
    const error = typeof record.error === 'string' ? record.error : '';
    const timeout = record.timeout === true || record.timedOut === true;
    if (record.result !== undefined) {
      const nested = extractOutput(record.result, depth + 1);
      return { output: nested.output, error: error || nested.error, timeout: timeout || nested.timeout };
    }
    if (error) return { output: '', error, timeout };
    for (const key of ['output', 'content', 'text', 'markdown', 'body']) {
      if (typeof record[key] === 'string' && (record[key] as string).length > 0) {
        return { output: record[key] as string, error: '', timeout };
      }
    }
  }
  try {
    return { output: JSON.stringify(value, null, 2), error: '', timeout: false };
  } catch {
    return { output: '', error: '', timeout: false };
  }
}

interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
}

interface FetchPayload {
  title: string;
  url: string;
  content: string;
}

function parseFetchPayload(value: unknown): FetchPayload | null {
  let record = parseRecord(value);
  if (record && record.result !== undefined && record.result !== value) {
    record = parseRecord(record.result) ?? record;
  }
  if (!record) return null;
  const title = readString(record, ['title', 'name']);
  const url = readString(record, ['url', 'finalUrl', 'final_url']);
  const content = readString(record, ['content', 'text', 'markdown', 'body', 'output']);
  if (!title && !url && !content) return null;
  return { title, url, content };
}

function parseSearchResults(value: unknown): WebSearchResult[] {
  let record = parseRecord(value);
  if (!record && typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (Array.isArray(parsed)) record = { results: parsed };
      } catch {
        return [];
      }
    }
  }
  if (!record) return [];
  const listKey = ['results', 'items', 'organic_results', 'webResults', 'web_results'].find((key) =>
    Array.isArray(record?.[key]),
  );
  if (!listKey) return [];
  const items = record[listKey] as unknown[];
  const results: WebSearchResult[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const entry = item as Record<string, unknown>;
    const title = readString(entry, ['title', 'name']);
    const url = readString(entry, ['url', 'link', 'href']);
    const snippet = readString(entry, ['snippet', 'description', 'content', 'text', 'summary']);
    if (title || url || snippet) results.push({ title, url, snippet });
  }
  return results;
}

function statusLabelOf(status: string | undefined, success: boolean | undefined, running: boolean): string {
  if (running) return 'Running';
  if (status === 'failed' || status === 'error' || success === false) return 'Failed';
  if (status === 'cancelled' || status === 'interrupted') return 'Cancelled';
  return 'Completed';
}

function StatusChip({ label, tone }: { label: string; tone: 'running' | 'failed' | 'muted' }) {
  const toneClass = tone === 'failed' ? 'text-danger' : 'text-muted';
  return (
    <span
      data-testid="tool-call-status"
      className={`inline-flex shrink-0 items-center gap-1 text-caption tabular-nums ${toneClass}`}
    >
      {tone === 'running' ? (
        <svg className="size-3 shrink-0 animate-spin" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
          <path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      ) : null}
      <span>{label}</span>
    </span>
  );
}

export function WebTool({ message, className }: ToolCardProps) {
  const [open, setOpen] = useState(false);
  const [showMore, setShowMore] = useState(false);

  const toolKey = (message.toolName ?? '').trim().toLowerCase();
  const isSearch = SEARCH_TOOLS.has(toolKey) && !FETCH_TOOLS.has(toolKey);
  const args = parseRecord(message.arguments);

  const running = message.status === 'running' || message.status === 'streaming';
  const failed = message.status === 'failed' || message.status === 'error' || message.success === false;
  const cancelled = message.status === 'cancelled' || message.status === 'interrupted';

  useEffect(() => {
    if (failed) setOpen(true);
  }, [failed]);

  const extracted = extractOutput(message.result);
  const resultRecord = parseRecord(message.result);
  const errorText = extracted.error || (failed ? extracted.output : '');
  const timeout =
    extracted.timeout ||
    (failed && /timeout/i.test(readString(resultRecord, ['code', 'status', 'reason']))) ||
    (failed && TIMEOUT_RE.test(errorText));

  const statusLabel = statusLabelOf(message.status, message.success, running);
  const statusTone = running ? 'running' : failed || cancelled ? 'failed' : 'muted';

  if (isSearch) {
    const query = readString(args, ['query', 'q', 'search_query', 'text']);
    const titleText = query
      ? running
        ? `Searching the web for "${query}"`
        : `Searched the web for "${query}"`
      : running
        ? 'Searching the web'
        : 'Searched the web';
    const results = running || failed ? [] : parseSearchResults(message.result);
    const fallbackContent = extracted.output;
    const isClamped = fallbackContent.length > MAX_PREVIEW_CHARS;
    const preview = isClamped && !showMore ? fallbackContent.slice(0, MAX_PREVIEW_CHARS) : fallbackContent;
    const hasFallback = fallbackContent.trim().length > 0;
    const emptyMessage = running ? 'Running...' : failed ? 'No error details' : 'No results';

    return (
      <div
        data-testid="web-tool-call"
        data-tool-kind="web-search"
        data-a11y-chat-announcement="tool-call"
        className={className}
      >
        <button
          type="button"
          data-disclosure-row-button=""
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className={TRIGGER_CLASS}
        >
          <span className={`shrink-0 ${failed ? 'text-danger' : 'text-muted'}`}>
            <ToolIcon size={12} className="shrink-0" />
          </span>
          <span className="min-w-0 truncate" title={query || undefined}>
            {titleText}
          </span>
          {running ? <span className="shrink-0 text-disabled">…</span> : null}
          <span className="ml-auto flex shrink-0 items-center gap-2">
            <StatusChip label={statusLabel} tone={statusTone} />
            {message.createdAt ? (
              <span className="shrink-0 text-caption text-muted tabular-nums">
                {formatTimestamp(message.createdAt)}
              </span>
            ) : null}
            <ChevronRightIcon size={12} className={`shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
          </span>
        </button>
        {failed && (errorText || timeout) && !open ? (
          <p className="mt-0.5 truncate pl-6 text-caption text-danger" data-testid="tool-call-error-preview">
            {createElementError(errorText, timeout)}
          </p>
        ) : null}
        {open ? (
          <div
            className="mb-2 mt-1 w-full overflow-hidden rounded-medium border border-muted bg-default"
            data-testid="tool-call-output"
          >
            <div className="border-b border-muted px-3 py-2">
              <dl className="min-w-0 space-y-2">
                <div className="min-w-0">
                  <dt className="mb-1 text-body-small text-muted">Query</dt>
                  <dd className="min-w-0">
                    <span
                      className="block break-all font-mono text-code-block leading-code-block text-default"
                      title={query || undefined}
                    >
                      {query || 'query missing'}
                    </span>
                  </dd>
                </div>
              </dl>
            </div>
            <div className="relative w-full">
              {failed && (errorText || timeout) ? (
                <div className="px-3 py-2">
                  <pre
                    data-testid="tool-call-error"
                    className="select-text whitespace-pre-wrap break-all font-mono text-code-block leading-code-block text-danger"
                    data-selectable="true"
                  >
                    {createElementError(errorText, timeout)}
                  </pre>
                </div>
              ) : running ? (
                <div className="px-3 py-2 text-body-ui leading-body-ui text-muted">Running...</div>
              ) : results.length > 0 ? (
                <div className="max-h-72 space-y-2 overflow-auto px-3 py-2">
                  {results.map((result, index) => (
                    <div key={`${result.url || result.title}-${index}`} className="min-w-0 space-y-0.5">
                      {result.title ? (
                        result.url && isHttpUrl(result.url) ? (
                          <a
                            href={result.url}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="block truncate text-body-ui font-medium text-link hover:underline"
                            title={result.title}
                          >
                            {result.title}
                          </a>
                        ) : (
                          <div className="truncate text-body-ui font-medium text-default" title={result.title}>
                            {result.title}
                          </div>
                        )
                      ) : null}
                      {result.url ? (
                        <div className="truncate text-caption text-muted" title={result.url}>
                          {result.url}
                        </div>
                      ) : null}
                      {result.snippet ? (
                        <p className="whitespace-pre-wrap break-words text-body-small text-muted">
                          {result.snippet}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : hasFallback ? (
                <div className="px-3 py-2" data-selectable="true">
                  <pre
                    className={`min-w-0 whitespace-pre-wrap break-all font-mono text-code-block leading-code-block ${failed ? 'text-danger' : 'text-default'}`}
                  >
                    {preview}
                  </pre>
                  {isClamped ? (
                    <button
                      type="button"
                      className="mt-1 cursor-pointer text-caption text-link hover:underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                      onClick={() => setShowMore((value) => !value)}
                    >
                      {showMore ? 'Show less' : 'Show more'}
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="px-3 py-2 text-body-ui leading-body-ui text-muted">{emptyMessage}</div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  const url = readString(args, ['url', 'uri', 'href', 'link']);
  const host = hostOf(url);
  const titleText = host
    ? running
      ? `Fetching ${host}`
      : `Fetched ${host}`
    : running
      ? 'Fetching a page'
      : 'Fetched a page';

  const payload = running || failed ? null : parseFetchPayload(message.result);
  const pageTitle = payload?.title ?? '';
  const pageUrl = payload?.url && isHttpUrl(payload.url) ? payload.url : url && isHttpUrl(url) ? url : '';
  const pageContent = payload?.content ?? extracted.output;
  const isClamped = pageContent.length > MAX_PREVIEW_CHARS;
  const preview = isClamped && !showMore ? pageContent.slice(0, MAX_PREVIEW_CHARS) : pageContent;
  const hasContent = pageContent.trim().length > 0;
  const emptyMessage = running ? 'Running...' : failed ? 'No error details' : 'No content';

  return (
    <div
      data-testid="web-tool-call"
      data-tool-kind="web-fetch"
      data-a11y-chat-announcement="tool-call"
      className={className}
    >
      <button
        type="button"
        data-disclosure-row-button=""
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={TRIGGER_CLASS}
      >
        <span className={`shrink-0 ${failed ? 'text-danger' : 'text-muted'}`}>
          <ToolIcon size={12} className="shrink-0" />
        </span>
        <span className="min-w-0 truncate" title={url || undefined}>
          {titleText}
        </span>
        {running ? <span className="shrink-0 text-disabled">…</span> : null}
        <span className="ml-auto flex shrink-0 items-center gap-2">
          <StatusChip label={statusLabel} tone={statusTone} />
          {message.createdAt ? (
            <span className="shrink-0 text-caption text-muted tabular-nums">
              {formatTimestamp(message.createdAt)}
            </span>
          ) : null}
          <ChevronRightIcon size={12} className={`shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
        </span>
      </button>
      {failed && (errorText || timeout) && !open ? (
        <p className="mt-0.5 truncate pl-6 text-caption text-danger" data-testid="tool-call-error-preview">
          {createElementError(errorText, timeout)}
        </p>
      ) : null}
      {open ? (
        <div
          className="mb-2 mt-1 w-full overflow-hidden rounded-medium border border-muted bg-default"
          data-testid="tool-call-output"
        >
          <div className="border-b border-muted px-3 py-2">
            <dl className="min-w-0 space-y-2">
              <div className="min-w-0">
                <dt className="mb-1 text-body-small text-muted">URL</dt>
                <dd className="min-w-0">
                  {url && pageUrl ? (
                    <a
                      href={pageUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="block break-all text-body-ui leading-body-ui text-link hover:underline"
                      title={url}
                    >
                      {url}
                    </a>
                  ) : (
                    <span
                      className="block break-all font-mono text-code-block leading-code-block text-default"
                      title={url || undefined}
                    >
                      {url || 'url missing'}
                    </span>
                  )}
                </dd>
              </div>
              {pageTitle ? (
                <div className="min-w-0">
                  <dt className="mb-1 text-body-small text-muted">Title</dt>
                  <dd className="min-w-0">
                    {pageUrl ? (
                      <a
                        href={pageUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="block break-all text-body-ui leading-body-ui text-link hover:underline"
                        title={pageTitle}
                      >
                        {pageTitle}
                      </a>
                    ) : (
                      <span className="block break-all text-body-ui leading-body-ui text-default">
                        {pageTitle}
                      </span>
                    )}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
          <div className="relative w-full">
            {failed && (errorText || timeout) ? (
              <div className="px-3 py-2">
                <pre
                  data-testid="tool-call-error"
                  className="select-text whitespace-pre-wrap break-all font-mono text-code-block leading-code-block text-danger"
                  data-selectable="true"
                >
                  {createElementError(errorText, timeout)}
                </pre>
              </div>
            ) : running ? (
              <div className="px-3 py-2 text-body-ui leading-body-ui text-muted">Running...</div>
            ) : hasContent ? (
              <div className="px-3 py-2" data-selectable="true">
                <pre
                  className="min-w-0 whitespace-pre-wrap break-all font-mono text-code-block leading-code-block text-default"
                >
                  {preview}
                </pre>
                {isClamped ? (
                  <button
                    type="button"
                    className="mt-1 cursor-pointer text-caption text-link hover:underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                    onClick={() => setShowMore((value) => !value)}
                  >
                    {showMore ? 'Show less' : 'Show more'}
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="px-3 py-2 text-body-ui leading-body-ui text-muted">{emptyMessage}</div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function createElementError(errorText: string, timeout: boolean): string {
  if (errorText) return errorText;
  return timeout ? 'Request timed out' : 'No error details';
}

export default WebTool;

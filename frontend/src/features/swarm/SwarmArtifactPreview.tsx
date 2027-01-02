import { useEffect, useState } from 'react';
import { SESSION_COMMANDS } from '@shared/domain/sessions';
import { cn } from '@/components/ui';
import { wsInvoke } from '@/protocol/client';
import { readWorkspaceFile } from '@/features/viewers/workspaceFiles';

export interface SwarmArtifactPreviewProps {
  sessionId: string | null;
  workspaceId?: string | null;
  agentName?: string;
  className?: string;
}

const WRITE_TOOL_NAMES = new Set([
  'write_file',
  'write',
  'create_file',
  'create',
  'write_to_file',
  'writefile',
  'write_to_path',
  'save_file',
  'new_file',
]);

const PATH_KEYS = ['path', 'file_path', 'filePath', 'filename', 'name'];
const HTML_EXTENSION_RE = /\.html?$/i;
const FAILED_STATUSES = new Set(['failed', 'error', 'cancelled', 'canceled', 'aborted']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readText(record: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return null;
}

function parseObject(value: unknown): Record<string, unknown> | null {
  if (isRecord(value)) return value;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function pathFromArguments(value: unknown): string | null {
  const record = parseObject(value);
  return record ? readText(record, PATH_KEYS) : null;
}

function pathFromText(text: string | null): string | null {
  if (!text) return null;
  const trimmed = text.trim().replace(/^["'`]+|["'`]+$/g, '');
  if (trimmed.length > 0 && !/\s/.test(trimmed) && HTML_EXTENSION_RE.test(trimmed)) return trimmed;
  const match = /([A-Za-z0-9_./\\-]+\.html?)\b/i.exec(text);
  return match ? match[1] : null;
}

function pathFromResult(result: unknown): string | null {
  if (typeof result === 'string') return pathFromText(result);
  if (!isRecord(result)) return null;
  const direct = readText(result, PATH_KEYS);
  if (direct) return direct;
  const metadata = isRecord(result.metadata) ? result.metadata : null;
  const fromMetadata = metadata ? readText(metadata, PATH_KEYS) : null;
  if (fromMetadata) return fromMetadata;
  const content =
    typeof result.content === 'string'
      ? result.content
      : typeof result.output === 'string'
        ? result.output
        : typeof result.text === 'string'
          ? result.text
          : null;
  return pathFromText(content);
}

function isFailedCall(record: Record<string, unknown>): boolean {
  if (record.success === false || record.isError === true || record.is_error === true) return true;
  const status = typeof record.status === 'string' ? record.status.toLowerCase() : '';
  if (FAILED_STATUSES.has(status)) return true;
  const result = record.result;
  if (isRecord(result)) {
    if (result.success === false) return true;
    if (typeof result.error === 'string' && result.error.trim().length > 0) return true;
  }
  return false;
}

export function extractLatestHtmlArtifact(messages: unknown[]): string | null {
  if (!Array.isArray(messages)) return null;
  let latest: string | null = null;
  for (const entry of messages) {
    if (!isRecord(entry)) continue;
    const toolName = readText(entry, ['toolName', 'tool_name', 'name']);
    if (!toolName || !WRITE_TOOL_NAMES.has(toolName.toLowerCase())) continue;
    if (isFailedCall(entry)) continue;
    const argumentPath = pathFromArguments(entry.arguments) ?? pathFromArguments(entry.content);
    const resultValue = entry.result !== undefined ? entry.result : entry.output;
    const path = argumentPath ?? pathFromResult(resultValue);
    if (!path || !HTML_EXTENSION_RE.test(path)) continue;
    latest = path;
  }
  return latest;
}

function messagesFromResponse(response: unknown): unknown[] {
  if (Array.isArray(response)) return response;
  if (isRecord(response) && Array.isArray(response.messages)) return response.messages;
  return [];
}

export function SwarmArtifactPreview({
  sessionId,
  workspaceId = null,
  agentName,
  className,
}: SwarmArtifactPreviewProps) {
  const [loading, setLoading] = useState<boolean>(Boolean(sessionId));
  const [path, setPath] = useState<string | null>(null);
  const [content, setContent] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (!sessionId) {
      setLoading(false);
      setPath(null);
      setContent(null);
      return () => {
        cancelled = true;
      };
    }
    setLoading(true);
    void (async () => {
      let htmlPath: string | null = null;
      try {
        const response = await wsInvoke<unknown>(SESSION_COMMANDS.listSessionMessages, { session_id: sessionId });
        htmlPath = extractLatestHtmlArtifact(messagesFromResponse(response));
      } catch {
        htmlPath = null;
      }
      if (cancelled) return;
      if (!htmlPath || !workspaceId) {
        setPath(htmlPath);
        setContent(null);
        setLoading(false);
        return;
      }
      let fileContent: string | null = null;
      try {
        const file = await readWorkspaceFile(workspaceId, htmlPath);
        fileContent = typeof file.content === 'string' ? file.content : null;
      } catch {
        fileContent = null;
      }
      if (cancelled) return;
      setPath(htmlPath);
      setContent(fileContent);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId, workspaceId, reloadKey]);

  const showFrame = !loading && path !== null && content !== null;
  const compact = !loading && !showFrame;

  return (
    <div
      data-testid="swarm-artifact-preview"
      data-compact={compact ? 'true' : 'false'}
      className={cn(
        'flex min-w-0 flex-col overflow-hidden',
        compact ? 'shrink-0' : 'min-h-0 flex-1',
        className,
      )}
      style={{ background: 'var(--background-color-default)' }}
    >
      <div
        className="flex shrink-0 items-center gap-2 border-b border-muted px-3 py-1.5"
        style={{
          background:
            'linear-gradient(90deg, color-mix(in srgb, var(--true-color-blue, #2f81f7) 5%, transparent), transparent 55%)',
        }}
      >
        <span className="min-w-0 flex-1 truncate text-body-small text-muted">
          {agentName ? `${agentName} · ` : ''}
          {path ?? 'Artifact preview'}
        </span>
        <button
          type="button"
          data-testid="swarm-artifact-reload"
          aria-label="Reload preview"
          disabled={!sessionId}
          onClick={() => setReloadKey((value) => value + 1)}
          className="inline-flex h-7 shrink-0 cursor-pointer items-center justify-center rounded-small px-2 text-body-small text-default hover:bg-control-transparent-hover"
          style={{ opacity: sessionId ? 1 : 0.5 }}
        >
          Reload
        </button>
      </div>
      {loading ? (
        <div
          className="flex min-h-0 flex-1 items-center justify-center p-4 text-body-ui text-muted"
          style={{ minHeight: 240 }}
        >
          Loading preview…
        </div>
      ) : showFrame ? (
        <iframe
          key={`${path}:${reloadKey}`}
          data-testid="swarm-artifact-frame"
          title={path ?? 'Artifact preview'}
          sandbox="allow-scripts"
          srcDoc={content ?? ''}
          style={{
            display: 'block',
            width: '100%',
            height: '100%',
            minHeight: 320,
            flex: 1,
            border: 0,
            background: '#fff',
          }}
        />
      ) : (
        <div
          data-testid="swarm-artifact-empty"
          className="flex shrink-0 items-center justify-center p-4 text-center text-body-ui text-muted"
          style={{ flex: '0 0 auto' }}
        >
          No HTML output yet. Generated files appear here when the agent finishes.
        </div>
      )}
    </div>
  );
}

export default SwarmArtifactPreview;

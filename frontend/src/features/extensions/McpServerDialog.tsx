import { useState, type FormEvent } from 'react';
import {
  MCP_TRANSPORT_DESCRIPTIONS,
  MCP_TRANSPORT_LABELS,
  MCP_TRANSPORT_TYPES,
  type ExtensionItem,
  type McpServerConfig,
  type McpTransportType,
} from '@shared/domain/extensions';
import { Modal } from './Modal';

interface McpServerDialogProps {
  item: ExtensionItem | null;
  onSubmit: (params: { id?: string; name: string; config: McpServerConfig }) => Promise<string | null>;
  onClose: () => void;
}

function parseArguments(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) return parsed.map((value) => String(value));
    } catch {
      return trimmed.split(/\s+/);
    }
  }
  return trimmed.split(/\s+/);
}

function parseKeyValues(raw: string): Record<string, string> {
  const entries: Record<string, string> = {};
  for (const line of raw.split('\n')) {
    const index = line.indexOf('=');
    if (index <= 0) continue;
    const key = line.slice(0, index).trim();
    const value = line.slice(index + 1).trim();
    if (key) entries[key] = value;
  }
  return entries;
}

function formatKeyValues(values: Record<string, string> | undefined): string {
  if (!values) return '';
  return Object.entries(values)
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
}

const INVALID_REMOTE_URL = 'Enter a public HTTPS MCP URL without credentials or a fragment.';

function validateRemoteUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return INVALID_REMOTE_URL;
  try {
    const parsed = new URL(trimmed);
    const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '[::1]';
    const allowed = (parsed.protocol === 'https:' && parsed.hostname) || (parsed.protocol === 'http:' && local);
    if (allowed && !parsed.username && !parsed.password && !parsed.hash) return null;
  } catch {
    return INVALID_REMOTE_URL;
  }
  return INVALID_REMOTE_URL;
}

export function McpServerDialog({ item, onSubmit, onClose }: McpServerDialogProps) {
  const existing = item?.mcp?.config;
  const [name, setName] = useState(item?.name ?? '');
  const [type, setType] = useState<McpTransportType>(existing?.type ?? 'local');
  const [command, setCommand] = useState(existing?.command ?? '');
  const [args, setArgs] = useState((existing?.args ?? []).join(' '));
  const [url, setUrl] = useState(existing?.url ?? '');
  const [env, setEnv] = useState(formatKeyValues(existing?.env));
  const [headers, setHeaders] = useState(formatKeyValues(existing?.headers));
  const [timeout, setTimeoutValue] = useState(existing?.timeout ? String(existing.timeout) : '');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const title = item ? 'Edit server' : 'Add MCP server';

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('Name is required.');
      return;
    }
    if (trimmedName.length > 100) {
      setFormError('Use a name with at most 100 characters.');
      return;
    }
    if (type === 'local' && !command.trim()) {
      setFormError('Error: Command is required.');
      return;
    }
    if (type !== 'local') {
      const urlError = validateRemoteUrl(url);
      if (urlError) {
        setFormError(`Error: ${urlError}`);
        return;
      }
    }
    const config: McpServerConfig = { type };
    if (type === 'local') {
      config.command = command.trim();
      config.args = parseArguments(args);
      const envEntries = parseKeyValues(env);
      if (Object.keys(envEntries).length > 0) config.env = envEntries;
    } else {
      config.url = url.trim();
      const headerEntries = parseKeyValues(headers);
      if (Object.keys(headerEntries).length > 0) config.headers = headerEntries;
    }
    const parsedTimeout = Number(timeout);
    if (timeout.trim() && Number.isFinite(parsedTimeout) && parsedTimeout > 0) config.timeout = parsedTimeout;
    setSubmitting(true);
    const error = await onSubmit({ id: item?.id, name: trimmedName, config });
    setSubmitting(false);
    if (error) setFormError(error);
  };

  return (
    <Modal
      title={title}
      onClose={onClose}
      widthClassName="w-[min(600px,calc(100vw-2rem))]"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 items-center rounded-medium border border-default bg-button-default-rest px-3 text-body-ui font-medium text-default hover:bg-button-default-hover"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="custom-mcp-form"
            disabled={submitting}
            className="inline-flex h-8 items-center rounded-medium bg-button-primary-rest px-3 text-body-ui font-medium text-on-emphasis hover:bg-button-primary-hover disabled:opacity-60"
          >
            {submitting ? 'Saving…' : item ? 'Save' : 'Add server'}
          </button>
        </>
      }
    >
      <form id="custom-mcp-form" className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
        <div className="flex w-full flex-col gap-1.5">
          <label htmlFor="custom-mcp-name" className="text-body-ui font-semibold text-default">
            Name
          </label>
          <input
            id="custom-mcp-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-required="true"
            placeholder="My MCP server"
            className="h-8 w-full rounded-medium border border-default bg-default px-2.5 text-body-ui text-default"
          />
        </div>

        <fieldset className="flex flex-col gap-1.5">
          <legend className="text-body-ui font-semibold text-default">Type</legend>
          <div role="radiogroup" aria-label="Type" className="flex flex-wrap gap-1">
            {MCP_TRANSPORT_TYPES.map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={type === option}
                onClick={() => setType(option)}
                className={`inline-flex h-8 items-center rounded-medium border px-3 text-body-ui font-medium ${
                  type === option
                    ? 'border-accent-emphasis bg-accent-muted text-default'
                    : 'border-default bg-button-default-rest text-default hover:bg-button-default-hover'
                }`}
              >
                {MCP_TRANSPORT_LABELS[option]}
              </button>
            ))}
          </div>
          <p className="text-caption text-muted">{MCP_TRANSPORT_DESCRIPTIONS[type]}</p>
        </fieldset>

        {type === 'local' ? (
          <>
            <div className="flex w-full flex-col gap-1.5">
              <label htmlFor="custom-mcp-command" className="text-body-ui font-semibold text-default">
                Command
              </label>
              <input
                id="custom-mcp-command"
                value={command}
                onChange={(event) => setCommand(event.target.value)}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                placeholder="npx"
                aria-required="true"
                className="h-8 w-full rounded-medium border border-default bg-default px-2.5 font-mono text-body-ui text-default"
              />
            </div>
            <div className="flex w-full flex-col gap-1.5">
              <label htmlFor="custom-mcp-args" className="text-body-ui font-semibold text-default">
                Arguments
              </label>
              <input
                id="custom-mcp-args"
                value={args}
                onChange={(event) => setArgs(event.target.value)}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                aria-describedby="custom-mcp-args-hint"
                placeholder="/tmp"
                className="h-8 w-full rounded-medium border border-default bg-default px-2.5 font-mono text-body-ui text-default"
              />
              <p id="custom-mcp-args-hint" className="text-caption text-muted">
                Separate arguments with spaces, or enter a JSON array if an argument contains spaces or is empty.
              </p>
            </div>
          </>
        ) : (
          <div className="flex w-full flex-col gap-1.5">
            <label htmlFor="custom-mcp-url" className="text-body-ui font-semibold text-default">
              URL
            </label>
            <input
              id="custom-mcp-url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="https://api.example.com/mcp/"
              aria-required="true"
              aria-describedby="custom-mcp-url-hint"
              className="h-8 w-full rounded-medium border border-default bg-default px-2.5 font-mono text-body-ui text-default"
            />
            <p id="custom-mcp-url-hint" className="text-caption text-muted">
              Enter a public HTTPS MCP URL without credentials or a fragment.
            </p>
          </div>
        )}

        <details className="group flex flex-col gap-4 pt-4">
          <summary className="flex w-full max-w-full cursor-pointer list-none items-center gap-1 rounded-small text-left text-body-ui font-semibold text-default focus-visible:outline-2 focus-visible:outline-focus-default">
            Advanced configuration
          </summary>
          <div className="flex flex-col gap-4 pt-4">
            {type === 'local' ? (
              <div className="flex w-full flex-col gap-1.5">
                <label htmlFor="custom-mcp-env" className="text-body-ui font-semibold text-default">
                  Environment variables
                </label>
                <textarea
                  id="custom-mcp-env"
                  value={env}
                  onChange={(event) => setEnv(event.target.value)}
                  rows={3}
                  placeholder="API_KEY=your-key"
                  aria-describedby="custom-mcp-env-hint"
                  className="w-full rounded-medium border border-default bg-default px-2.5 py-1.5 font-mono text-body-ui text-default"
                />
                <p id="custom-mcp-env-hint" className="text-caption text-muted">
                  One KEY=value per line. Set environment variables for the server process.
                </p>
              </div>
            ) : (
              <div className="flex w-full flex-col gap-1.5">
                <label htmlFor="custom-mcp-headers" className="text-body-ui font-semibold text-default">
                  Headers
                </label>
                <textarea
                  id="custom-mcp-headers"
                  value={headers}
                  onChange={(event) => setHeaders(event.target.value)}
                  rows={3}
                  placeholder="X-Example=value"
                  aria-describedby="custom-mcp-headers-hint"
                  className="w-full rounded-medium border border-default bg-default px-2.5 py-1.5 font-mono text-body-ui text-default"
                />
                <p id="custom-mcp-headers-hint" className="text-caption text-muted">
                  One Header=value per line. Send additional headers with each request.
                </p>
              </div>
            )}
            <div className="flex w-full flex-col gap-1.5">
              <label htmlFor="custom-mcp-timeout" className="text-body-ui font-semibold text-default">
                Timeout
              </label>
              <input
                id="custom-mcp-timeout"
                type="number"
                min={1}
                value={timeout}
                onChange={(event) => setTimeoutValue(event.target.value)}
                placeholder="Seconds"
                className="h-8 w-40 rounded-medium border border-default bg-default px-2.5 text-body-ui text-default"
              />
            </div>
          </div>
        </details>

        {formError ? (
          <p role="alert" className="text-body-ui text-danger" data-selectable="true">
            {formError}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

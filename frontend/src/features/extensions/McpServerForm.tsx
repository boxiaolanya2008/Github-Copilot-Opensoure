import { useState, type FormEvent } from 'react';
import type { McpServerRecord, McpSaveServerParams } from '@shared/domain/extensions';
import { closeMcpEditor, saveMcpServer, useExtensionStore } from '@/stores/extensionStore';

interface McpServerFormProps {
  server: McpServerRecord | null;
}

export function McpServerForm({ server }: McpServerFormProps) {
  const [name, setName] = useState(server?.name ?? '');
  const [command, setCommand] = useState(server?.command ?? '');
  const [argsText, setArgsText] = useState((server?.args ?? []).join('\n'));
  const [url, setUrl] = useState(server?.url ?? '');
  const [enabled, setEnabled] = useState(server?.enabled ?? true);
  const [formError, setFormError] = useState<string | null>(null);
  const pendingKey = server ? `mcp-save:${server.id}` : 'mcp-save:new';
  const saving = useExtensionStore((state) => state.pendingKeys.includes(pendingKey));

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedCommand = command.trim();
    const trimmedUrl = url.trim();
    if (!trimmedName) {
      setFormError('Server name is required.');
      return;
    }
    if (!trimmedCommand && !trimmedUrl) {
      setFormError('Provide a command for a stdio server or a URL for an HTTP server.');
      return;
    }
    if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      setFormError('Server URL must start with http:// or https://.');
      return;
    }
    setFormError(null);
    const payload: McpSaveServerParams = {
      name: trimmedName,
      command: trimmedCommand,
      url: trimmedUrl,
      enabled,
    };
    if (server) payload.id = server.id;
    if (trimmedCommand) {
      payload.args = argsText
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
    }
    await saveMcpServer(payload);
  }

  return (
    <form className="ext-form" onSubmit={(event) => void handleSubmit(event)} aria-label="MCP server form">
      <h2 className="ext-form-title">{server ? `Edit ${server.name}` : 'Add MCP server'}</h2>

      <label className="ui-field">
        <span className="ui-field-label">Name</span>
        <input
          className="ui-input"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="My MCP server"
          autoFocus
        />
      </label>

      <label className="ui-field">
        <span className="ui-field-label">Command</span>
        <input
          className="ui-input mono"
          value={command}
          onChange={(event) => setCommand(event.target.value)}
          placeholder="npx"
        />
        <span className="ui-field-hint">Used for local stdio servers. Leave empty for HTTP servers.</span>
      </label>

      <label className="ui-field">
        <span className="ui-field-label">Arguments</span>
        <textarea
          className="ui-textarea"
          value={argsText}
          onChange={(event) => setArgsText(event.target.value)}
          placeholder={'-y\n@playwright/mcp@latest'}
          rows={3}
          disabled={command.trim().length === 0}
        />
        <span className="ui-field-hint">One argument per line.</span>
      </label>

      <label className="ui-field">
        <span className="ui-field-label">Endpoint URL</span>
        <input
          className="ui-input mono"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://example.com/mcp"
        />
        <span className="ui-field-hint">Used for HTTP or SSE servers. Leave empty for stdio servers.</span>
      </label>

      <div className="ext-switch-row">
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Enable server"
          className={`ui-switch${enabled ? ' is-on' : ''}`}
          onClick={() => setEnabled((value) => !value)}
        />
        <span>{enabled ? 'Enabled' : 'Disabled'}</span>
      </div>

      {formError ? (
        <span className="ext-form-error" role="alert">
          {formError}
        </span>
      ) : null}

      <div className="ext-form-footer">
        <button type="button" className="ui-btn" onClick={closeMcpEditor} disabled={saving}>
          Cancel
        </button>
        <button type="submit" className="ui-btn ui-btn--primary" disabled={saving}>
          {saving ? 'Saving…' : server ? 'Save server' : 'Add server'}
        </button>
      </div>
    </form>
  );
}

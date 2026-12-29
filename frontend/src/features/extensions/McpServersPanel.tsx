import type { McpServerRecord } from '@shared/domain/extensions';
import {
  openMcpEditor,
  removeMcpServer,
  selectItem,
  setExtensionEnabled,
  useExtensionStore,
} from '@/stores/extensionStore';
import { McpServerForm } from './McpServerForm';
import { initialOf, matchesQuery } from './presentation';

export function McpServersPanel() {
  const servers = useExtensionStore((state) => state.mcpServers);
  const selectedId = useExtensionStore((state) => state.selectedByTab.mcp);
  const query = useExtensionStore((state) => state.query);
  const editor = useExtensionStore((state) => state.mcpEditor);
  const filtered = servers.filter((server) => matchesQuery(server, query));
  const selected = servers.find((server) => server.id === selectedId) ?? null;
  const editing = editor.open ? (servers.find((server) => server.id === editor.serverId) ?? null) : null;

  const toolbar = (
    <div className="ext-tabs-row">
      <span className="muted">External tools and data for agents.</span>
      <button type="button" className="ui-btn ui-btn--primary" onClick={() => openMcpEditor(null)} disabled={editor.open && !editor.serverId}>
        Add server
      </button>
    </div>
  );

  if (servers.length === 0 && !editor.open) {
    return (
      <div className="stack">
        {toolbar}
        <div className="ext-empty">
          <strong>No MCP servers</strong>
          <span>Add a server to give Copilot external tools and data.</span>
          <button type="button" className="ui-btn ui-btn--primary" onClick={() => openMcpEditor(null)}>
            Add server
          </button>
        </div>
      </div>
    );
  }

  const rightColumn = editor.open ? (
    <McpServerForm key={editor.serverId ?? 'new'} server={editing} />
  ) : selected ? (
    <McpServerDetail server={selected} />
  ) : (
    <div className="ext-empty">
      <strong>Select a server</strong>
      <span>Choose an MCP server from the list to view its configuration.</span>
    </div>
  );

  return (
    <div className="stack">
      {toolbar}
      <div className="ext-layout">
        <div className="ext-list" role="listbox" aria-label="MCP servers">
          {filtered.length === 0 && servers.length > 0 ? (
            <div className="ext-empty">
              <strong>No results</strong>
              <span>No MCP servers match your search.</span>
            </div>
          ) : null}
          {filtered.map((server) => (
            <button
              key={server.id}
              type="button"
              role="option"
              aria-selected={server.id === selectedId}
              className={`ext-list-item${server.id === selectedId ? ' is-selected' : ''}`}
              onClick={() => selectItem('mcp', server.id)}
            >
              <span className="ext-list-icon" aria-hidden="true">
                {initialOf(server.name)}
              </span>
              <span className="ext-list-body">
                <span className="ext-list-name">
                  {server.name}
                  <span className={`ui-badge ${server.enabled ? 'ui-badge--success' : ''}`}>
                    {server.enabled ? 'Enabled' : 'Disabled'}
                  </span>
                </span>
                <span className="ext-list-desc">{server.description}</span>
                <span className="ext-list-meta">
                  {server.transport} · {server.publisher}
                </span>
              </span>
            </button>
          ))}
        </div>
        {rightColumn}
      </div>
    </div>
  );
}

function McpServerDetail({ server }: { server: McpServerRecord }) {
  const pendingKeys = useExtensionStore((state) => state.pendingKeys);
  const toggling = pendingKeys.includes(`toggle:${server.slug}`);
  const removing = pendingKeys.includes(`mcp-remove:${server.id}`);
  const args = server.args ?? [];
  const headers = server.config.headers && typeof server.config.headers === 'object' ? server.config.headers : null;
  const headerEntries = headers ? Object.entries(headers).filter(([, value]) => typeof value === 'string') : [];

  function handleRemove(): void {
    if (!window.confirm(`Remove "${server.name}"? Copilot will no longer be able to use this server.`)) return;
    void removeMcpServer(server.id);
  }

  return (
    <aside className="ext-detail" aria-label={`${server.name} details`}>
      <div className="ext-detail-header">
        <span className="ext-list-icon" aria-hidden="true">
          {initialOf(server.name)}
        </span>
        <div className="grow stack">
          <h2 className="ext-detail-title">{server.name}</h2>
          <div className="row-wrap">
            <span className="muted">{server.publisher}</span>
            <span className="ui-badge ui-badge--accent">{server.transport}</span>
            <span className={`ui-badge ${server.enabled ? 'ui-badge--success' : ''}`}>
              {server.enabled ? 'Enabled' : 'Disabled'}
            </span>
            {typeof server.toolCount === 'number' ? <span className="ui-badge">{server.toolCount} tools</span> : null}
          </div>
        </div>
      </div>

      <p className="ext-detail-description">{server.description || 'Custom MCP server.'}</p>

      <div className="ext-detail-section">
        <h3 className="ext-detail-section-title">Connection</h3>
        {server.command ? (
          <div className="ext-meta-item">
            <span className="ext-meta-label">Command</span>
            <div className="ext-code-block">{[server.command, ...args].join(' ')}</div>
          </div>
        ) : null}
        {server.url ? (
          <div className="ext-meta-item">
            <span className="ext-meta-label">Endpoint</span>
            <div className="ext-code-block">{server.url}</div>
          </div>
        ) : null}
        {headerEntries.length > 0 ? (
          <div className="ext-meta-item">
            <span className="ext-meta-label">Headers</span>
            <div className="ext-code-block">
              {headerEntries.map(([key, value]) => `${key}: ${String(value)}`).join('\n')}
            </div>
          </div>
        ) : null}
      </div>

      <div className="ext-actions">
        <span className="ext-switch-row">
          <button
            type="button"
            role="switch"
            aria-checked={server.enabled}
            aria-label={server.enabled ? 'Disable server' : 'Enable server'}
            className={`ui-switch${server.enabled ? ' is-on' : ''}`}
            disabled={toggling || removing}
            onClick={() => void setExtensionEnabled(server.slug, !server.enabled)}
          />
          <span>{toggling ? 'Updating…' : server.enabled ? 'Enabled' : 'Disabled'}</span>
        </span>
        <button type="button" className="ui-btn" onClick={() => openMcpEditor(server.id)} disabled={removing}>
          Edit
        </button>
        <button type="button" className="ui-btn ui-btn--danger" onClick={handleRemove} disabled={removing}>
          {removing ? 'Removing…' : 'Remove'}
        </button>
      </div>
    </aside>
  );
}

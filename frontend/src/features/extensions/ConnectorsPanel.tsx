import { CONNECTOR_STATUS_LABELS, type ConnectorRecord } from '@shared/domain/extensions';
import {
  connectConnector,
  disconnectConnector,
  selectItem,
  useExtensionStore,
} from '@/stores/extensionStore';
import { connectorStatusTone, formatTimestamp, initialOf, matchesQuery } from './presentation';

const STATUS_BADGE: Record<'success' | 'neutral' | 'warning' | 'accent', string> = {
  success: 'ui-badge--success',
  neutral: '',
  warning: 'ui-badge--warning',
  accent: 'ui-badge--accent',
};

export function ConnectorsPanel() {
  const connectors = useExtensionStore((state) => state.connectors);
  const selectedId = useExtensionStore((state) => state.selectedByTab.connectors);
  const query = useExtensionStore((state) => state.query);
  const filtered = connectors.filter((connector) => matchesQuery(connector, query));
  const selected = connectors.find((connector) => connector.id === selectedId) ?? null;

  if (connectors.length === 0) {
    return (
      <div className="ext-empty">
        <strong>No connectors</strong>
        <span>Connectors that Copilot can authorize will appear here.</span>
      </div>
    );
  }

  if (filtered.length === 0) {
    return (
      <div className="ext-empty">
        <strong>No results</strong>
        <span>No connectors match your search.</span>
      </div>
    );
  }

  return (
    <div className="ext-layout">
      <div className="ext-list" role="listbox" aria-label="Connectors">
        {filtered.map((connector) => (
          <button
            key={connector.id}
            type="button"
            role="option"
            aria-selected={connector.id === selectedId}
            className={`ext-list-item${connector.id === selectedId ? ' is-selected' : ''}`}
            onClick={() => selectItem('connectors', connector.id)}
          >
            <span className="ext-list-icon" aria-hidden="true">
              {initialOf(connector.name)}
            </span>
            <span className="ext-list-body">
              <span className="ext-list-name">
                {connector.name}
                <span className={`ui-badge ${STATUS_BADGE[connectorStatusTone(connector.status)]}`}>
                  <span className={`ext-status-dot is-${connector.status}`} aria-hidden="true" />
                  {CONNECTOR_STATUS_LABELS[connector.status]}
                </span>
              </span>
              <span className="ext-list-desc">{connector.description}</span>
              <span className="ext-list-meta">
                {connector.category} · {connector.publisher}
              </span>
            </span>
          </button>
        ))}
      </div>
      {selected ? (
        <ConnectorDetail connector={selected} />
      ) : (
        <div className="ext-empty">
          <strong>Select a connector</strong>
          <span>Choose a connector from the list to manage its authorization.</span>
        </div>
      )}
    </div>
  );
}

function ConnectorDetail({ connector }: { connector: ConnectorRecord }) {
  const pendingKeys = useExtensionStore((state) => state.pendingKeys);
  const busy = pendingKeys.includes(`connector:${connector.id}`);
  const tone = connectorStatusTone(connector.status);

  return (
    <aside className="ext-detail" aria-label={`${connector.name} details`}>
      <div className="ext-detail-header">
        <span className="ext-list-icon" aria-hidden="true">
          {initialOf(connector.name)}
        </span>
        <div className="grow stack">
          <h2 className="ext-detail-title">{connector.name}</h2>
          <div className="row-wrap">
            <span className="muted">{connector.publisher}</span>
            <span className="ui-badge ui-badge--accent">{connector.category}</span>
            <span className={`ui-badge ${STATUS_BADGE[tone]}`}>
              <span className={`ext-status-dot is-${connector.status}`} aria-hidden="true" />
              {CONNECTOR_STATUS_LABELS[connector.status]}
            </span>
          </div>
        </div>
      </div>

      <p className="ext-detail-description">{connector.description || 'No description provided.'}</p>

      {connector.status === 'authorization_required' ? (
        <div className="ui-banner ui-banner--warning" role="status">
          Authorization required. Connect to finish signing in and grant Copilot access.
        </div>
      ) : null}

      <div className="ext-detail-section">
        <h3 className="ext-detail-section-title">Authorization</h3>
        <div className="ext-meta-grid">
          <div className="ext-meta-item">
            <span className="ext-meta-label">Status</span>
            <span className="ext-meta-value">{CONNECTOR_STATUS_LABELS[connector.status]}</span>
          </div>
          <div className="ext-meta-item">
            <span className="ext-meta-label">Account</span>
            <span className="ext-meta-value">{connector.account ?? '—'}</span>
          </div>
          <div className="ext-meta-item">
            <span className="ext-meta-label">Connected at</span>
            <span className="ext-meta-value">{formatTimestamp(connector.connectedAt)}</span>
          </div>
        </div>
      </div>

      {connector.scopes.length > 0 ? (
        <div className="ext-detail-section">
          <h3 className="ext-detail-section-title">Requested scopes</h3>
          <ul className="ext-scope-list">
            {connector.scopes.map((scope) => (
              <li key={scope}>{scope}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="ext-actions">
        {connector.status === 'connected' ? (
          <button
            type="button"
            className="ui-btn ui-btn--danger"
            disabled={busy}
            onClick={() => void disconnectConnector(connector.id)}
          >
            {busy ? 'Disconnecting…' : 'Disconnect'}
          </button>
        ) : (
          <button
            type="button"
            className="ui-btn ui-btn--primary"
            disabled={busy}
            onClick={() => void connectConnector(connector.id)}
          >
            {busy ? 'Connecting…' : connector.status === 'authorization_required' ? 'Authorize' : 'Connect'}
          </button>
        )}
      </div>
    </aside>
  );
}

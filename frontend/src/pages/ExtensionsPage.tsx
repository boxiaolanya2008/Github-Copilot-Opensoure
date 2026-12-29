import { useEffect } from 'react';
import { subscribeTransportStatus } from '@/lib/transport';
import {
  EXTENSION_TABS,
  clearFeedback,
  extensionStore,
  loadExtensions,
  setActiveTab,
  setQuery,
  useExtensionStore,
} from '@/stores/extensionStore';
import { ExtensionCatalogPanel } from '@/features/extensions/ExtensionCatalogPanel';
import { McpServersPanel } from '@/features/extensions/McpServersPanel';
import { SkillsPanel } from '@/features/extensions/SkillsPanel';
import { ConnectorsPanel } from '@/features/extensions/ConnectorsPanel';
import '@/features/extensions/extensions.css';

export default function ExtensionsPage() {
  const activeTab = useExtensionStore((state) => state.activeTab);
  const loadStatus = useExtensionStore((state) => state.loadStatus);
  const loadError = useExtensionStore((state) => state.loadError);
  const actionError = useExtensionStore((state) => state.actionError);
  const actionNotice = useExtensionStore((state) => state.actionNotice);
  const query = useExtensionStore((state) => state.query);
  const hasData = useExtensionStore(
    (state) =>
      state.extensions.length > 0 ||
      state.plugins.length > 0 ||
      state.mcpServers.length > 0 ||
      state.skills.length > 0 ||
      state.connectors.length > 0,
  );

  useEffect(() => {
    if (extensionStore.getState().loadStatus === 'idle') void loadExtensions();
    return subscribeTransportStatus((status) => {
      if (status === 'online' && extensionStore.getState().loadStatus === 'error') void loadExtensions();
    });
  }, []);

  useEffect(() => {
    if (!actionNotice) return;
    const timer = setTimeout(() => {
      if (extensionStore.getState().actionNotice === actionNotice) clearFeedback();
    }, 5000);
    return () => clearTimeout(timer);
  }, [actionNotice]);

  const initialLoading = loadStatus === 'loading' && !hasData;
  const initialError = loadStatus === 'error' && !hasData;

  return (
    <div className="page ext-page">
      <div className="page-header">
        <div>
          <h1>Extensions</h1>
          <p className="page-subtitle">Manage packaged capabilities already available to Copilot.</p>
        </div>
        <div className="row-wrap">
          <input
            className="ui-input ext-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search ${activeTab}`}
            aria-label="Search extensions"
          />
          <button
            type="button"
            className="ui-btn"
            onClick={() => void loadExtensions({ silent: true })}
            disabled={loadStatus === 'loading'}
          >
            {loadStatus === 'loading' ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>

      <div className="ext-tabs-row">
        <div className="ui-tabs" role="tablist" aria-label="Extension categories">
          {EXTENSION_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`ext-tab-${tab.id}`}
              aria-selected={activeTab === tab.id}
              aria-controls="ext-tab-panel"
              className={`ui-tab${activeTab === tab.id ? ' is-active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {actionError ? (
        <div className="ui-banner ui-banner--danger ext-notice" role="alert">
          <span>{actionError}</span>
          <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={clearFeedback}>
            Dismiss
          </button>
        </div>
      ) : null}

      {actionNotice ? (
        <div className="ui-banner ui-banner--info ext-notice" role="status">
          <span>{actionNotice}</span>
          <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={clearFeedback}>
            Dismiss
          </button>
        </div>
      ) : null}

      {loadStatus === 'error' && hasData && loadError ? (
        <div className="ui-banner ui-banner--danger ext-notice" role="alert">
          <span>Refresh failed: {loadError}</span>
          <button type="button" className="ui-btn ui-btn--sm" onClick={() => void loadExtensions()}>
            Retry
          </button>
        </div>
      ) : null}

      {initialLoading ? (
        <div className="ext-loading" role="status">
          <span className="ui-spinner" aria-hidden="true" />
          <span>Loading extensions…</span>
        </div>
      ) : initialError ? (
        <div className="ext-empty" role="alert">
          <strong>Couldn't load extensions</strong>
          <span>{loadError ?? 'Unknown error'}</span>
          <button type="button" className="ui-btn ui-btn--primary" onClick={() => void loadExtensions()}>
            Try again
          </button>
        </div>
      ) : (
        <div id="ext-tab-panel" role="tabpanel" aria-labelledby={`ext-tab-${activeTab}`}>
          {activeTab === 'extensions' ? <ExtensionCatalogPanel kind="extension" /> : null}
          {activeTab === 'mcp' ? <McpServersPanel /> : null}
          {activeTab === 'skills' ? <SkillsPanel /> : null}
          {activeTab === 'connectors' ? <ConnectorsPanel /> : null}
          {activeTab === 'plugins' ? <ExtensionCatalogPanel kind="plugin" /> : null}
        </div>
      )}
    </div>
  );
}

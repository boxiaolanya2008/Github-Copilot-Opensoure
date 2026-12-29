import { useEffect, useState } from 'react';
import type { ExtensionRecord } from '@shared/domain/extensions';
import {
  installExtension,
  setExtensionEnabled,
  uninstallExtension,
  updateExtensionConfig,
  useExtensionStore,
} from '@/stores/extensionStore';
import { initialOf, metadataEntries } from './presentation';

interface ExtensionDetailPanelProps {
  extension: ExtensionRecord;
}

export function ExtensionDetailPanel({ extension }: ExtensionDetailPanelProps) {
  const pendingKeys = useExtensionStore((state) => state.pendingKeys);
  const installing = pendingKeys.includes(`install:${extension.slug}`);
  const uninstalling = pendingKeys.includes(`uninstall:${extension.slug}`);
  const toggling = pendingKeys.includes(`toggle:${extension.slug}`);
  const busy = installing || uninstalling || toggling;
  const meta = metadataEntries(extension.config);
  const tags = Array.isArray(extension.config.tags)
    ? extension.config.tags.filter((tag): tag is string => typeof tag === 'string' && tag.length > 0)
    : [];
  const homepage = typeof extension.config.homepage === 'string' ? extension.config.homepage : undefined;

  return (
    <aside className="ext-detail" aria-label={`${extension.name} details`}>
      <div className="ext-detail-header">
        <span className="ext-list-icon" aria-hidden="true">
          {initialOf(extension.name)}
        </span>
        <div className="grow stack">
          <h2 className="ext-detail-title">{extension.name}</h2>
          <div className="row-wrap">
            <span className="muted">{extension.publisher}</span>
            {extension.installed ? (
              <span className="ui-badge ui-badge--success">Installed</span>
            ) : (
              <span className="ui-badge">Not installed</span>
            )}
            {extension.installed && !extension.enabled ? <span className="ui-badge ui-badge--warning">Disabled</span> : null}
            {typeof extension.config.category === 'string' ? (
              <span className="ui-badge ui-badge--accent">{extension.config.category}</span>
            ) : null}
          </div>
        </div>
      </div>

      <p className="ext-detail-description">{extension.description || 'No description provided.'}</p>

      {meta.length > 0 ? (
        <div className="ext-detail-section">
          <h3 className="ext-detail-section-title">Details</h3>
          <div className="ext-meta-grid">
            {meta.map((entry) => (
              <div className="ext-meta-item" key={entry.label}>
                <span className="ext-meta-label">{entry.label}</span>
                <span className="ext-meta-value">{entry.value}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {tags.length > 0 ? (
        <div className="ext-tag-row">
          {tags.map((tag) => (
            <span className="ui-badge" key={tag}>
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      {homepage ? (
        <div className="row">
          <a className="ui-btn ui-btn--sm" href={homepage} target="_blank" rel="noreferrer noopener">
            View on GitHub
          </a>
        </div>
      ) : null}

      <div className="ext-actions">
        {extension.installed ? (
          <>
            <span className="ext-switch-row">
              <button
                type="button"
                role="switch"
                aria-checked={extension.enabled}
                aria-label={extension.enabled ? 'Disable extension' : 'Enable extension'}
                className={`ui-switch${extension.enabled ? ' is-on' : ''}`}
                disabled={busy}
                onClick={() => void setExtensionEnabled(extension.slug, !extension.enabled)}
              />
              <span>{toggling ? 'Updating…' : extension.enabled ? 'Enabled' : 'Disabled'}</span>
            </span>
            <button
              type="button"
              className="ui-btn ui-btn--danger"
              disabled={busy}
              onClick={() => void uninstallExtension(extension.slug)}
            >
              {uninstalling ? 'Uninstalling…' : 'Uninstall'}
            </button>
          </>
        ) : (
          <button
            type="button"
            className="ui-btn ui-btn--primary"
            disabled={busy}
            onClick={() => void installExtension(extension.slug)}
          >
            {installing ? 'Installing…' : 'Install'}
          </button>
        )}
      </div>

      <ExtensionConfigEditor extension={extension} />
    </aside>
  );
}

function ExtensionConfigEditor({ extension }: { extension: ExtensionRecord }) {
  const [draft, setDraft] = useState(() => JSON.stringify(extension.config, null, 2));
  const [parseError, setParseError] = useState<string | null>(null);
  const saving = useExtensionStore((state) => state.pendingKeys.includes(`config:${extension.slug}`));

  useEffect(() => {
    setDraft(JSON.stringify(extension.config, null, 2));
    setParseError(null);
  }, [extension.slug, extension.config]);

  async function handleSave(): Promise<void> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(draft);
    } catch {
      setParseError('Configuration must be valid JSON.');
      return;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setParseError('Configuration must be a JSON object.');
      return;
    }
    setParseError(null);
    await updateExtensionConfig(extension.slug, parsed as Record<string, unknown>);
  }

  return (
    <details className="ext-detail-section">
      <summary className="ext-detail-section-title">Advanced configuration</summary>
      <div className="stack" style={{ marginTop: 'var(--space-2)' }}>
        <textarea
          className="ui-textarea"
          aria-label={`${extension.name} configuration JSON`}
          value={draft}
          spellCheck={false}
          onChange={(event) => setDraft(event.target.value)}
        />
        {parseError ? <span className="ext-form-error">{parseError}</span> : null}
        <div className="ext-actions">
          <button type="button" className="ui-btn" disabled={saving} onClick={() => void handleSave()}>
            {saving ? 'Saving…' : 'Save configuration'}
          </button>
        </div>
      </div>
    </details>
  );
}

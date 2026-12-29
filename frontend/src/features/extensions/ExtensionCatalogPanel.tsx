import type { ExtensionRecord } from '@shared/domain/extensions';
import { selectItem, useExtensionStore, type ExtensionTab } from '@/stores/extensionStore';
import { ExtensionDetailPanel } from './ExtensionDetailPanel';
import { KIND_GLYPHS, matchesQuery } from './presentation';

interface ExtensionCatalogPanelProps {
  kind: 'extension' | 'plugin';
}

export function ExtensionCatalogPanel({ kind }: ExtensionCatalogPanelProps) {
  const extensions = useExtensionStore((state) => state.extensions);
  const plugins = useExtensionStore((state) => state.plugins);
  const tab: ExtensionTab = kind === 'plugin' ? 'plugins' : 'extensions';
  const selectedId = useExtensionStore((state) => state.selectedByTab[tab]);
  const query = useExtensionStore((state) => state.query);
  const items = kind === 'plugin' ? plugins : extensions;
  const filtered = items.filter((item) => matchesQuery(item, query));
  const selected = items.find((item) => item.slug === selectedId) ?? null;
  const noun = kind === 'plugin' ? 'plugins' : 'extensions';

  if (items.length === 0) {
    return (
      <div className="ext-empty">
        <strong>No {noun} available</strong>
        <span>
          {kind === 'plugin'
            ? 'Add a marketplace to browse and install plugins.'
            : 'Installable extensions will appear here.'}
        </span>
      </div>
    );
  }

  if (filtered.length === 0) {
    return (
      <div className="ext-empty">
        <strong>No results</strong>
        <span>No {noun} match your search.</span>
      </div>
    );
  }

  return (
    <div className="ext-layout">
      <div className="ext-list" role="listbox" aria-label={kind === 'plugin' ? 'Plugins' : 'Extensions'}>
        {filtered.map((item) => (
          <CatalogRow
            key={item.id}
            item={item}
            selected={item.slug === selectedId}
            onSelect={() => selectItem(tab, item.slug)}
          />
        ))}
      </div>
      {selected ? (
        <ExtensionDetailPanel extension={selected} />
      ) : (
        <div className="ext-empty">
          <strong>Select an item</strong>
          <span>Choose {kind === 'plugin' ? 'a plugin' : 'an extension'} from the list to view details.</span>
        </div>
      )}
    </div>
  );
}

interface CatalogRowProps {
  item: ExtensionRecord;
  selected: boolean;
  onSelect: () => void;
}

function CatalogRow({ item, selected, onSelect }: CatalogRowProps) {
  const glyph = KIND_GLYPHS[item.kind];
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      className={`ext-list-item${selected ? ' is-selected' : ''}`}
      onClick={onSelect}
    >
      <span className="ext-list-icon" aria-hidden="true">
        {glyph}
      </span>
      <span className="ext-list-body">
        <span className="ext-list-name">
          {item.name}
          {item.installed ? (
            <span className={`ui-badge ${item.enabled ? 'ui-badge--success' : 'ui-badge--warning'}`}>
              {item.enabled ? 'Enabled' : 'Disabled'}
            </span>
          ) : null}
        </span>
        <span className="ext-list-desc">{item.description}</span>
        <span className="ext-list-meta">
          {item.publisher}
          {typeof item.config.category === 'string' ? ` · ${item.config.category}` : ''}
        </span>
      </span>
    </button>
  );
}

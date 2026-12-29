import type { ConnectorStatus, ExtensionConfig, ExtensionKind } from '@shared/domain/extensions';

export const KIND_GLYPHS: Record<ExtensionKind, string> = {
  extension: '⧉',
  mcp: '⚡',
  skill: '✧',
  connector: '⇄',
  plugin: '◈',
};

export interface SearchableItem {
  slug: string;
  name: string;
  description: string;
  publisher: string;
  config?: ExtensionConfig;
}

export function matchesQuery(item: SearchableItem, rawQuery: string): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return true;
  const tokens = [
    item.name,
    item.slug,
    item.description,
    item.publisher,
    typeof item.config?.category === 'string' ? item.config.category : '',
    ...(Array.isArray(item.config?.tags) ? item.config.tags.filter((tag): tag is string => typeof tag === 'string') : []),
  ];
  return tokens.some((token) => token.toLowerCase().includes(query));
}

export function initialOf(name: string): string {
  const trimmed = name.trim();
  return trimmed.length > 0 ? trimmed[0].toUpperCase() : '?';
}

export function formatTimestamp(iso: string | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export interface MetaEntry {
  label: string;
  value: string;
}

export function metadataEntries(config: ExtensionConfig): MetaEntry[] {
  const entries: MetaEntry[] = [];
  if (typeof config.version === 'string' && config.version) entries.push({ label: 'Version', value: config.version });
  if (typeof config.category === 'string' && config.category) entries.push({ label: 'Category', value: config.category });
  if (typeof config.marketplaceSource === 'string' && config.marketplaceSource) {
    entries.push({ label: 'Marketplace', value: config.marketplaceSource });
  }
  if (typeof config.source === 'string' && config.source) entries.push({ label: 'Source', value: config.source });
  if (typeof config.scope === 'string' && config.scope) entries.push({ label: 'Scope', value: config.scope });
  return entries;
}

export function connectorStatusTone(status: ConnectorStatus): 'success' | 'neutral' | 'warning' | 'accent' {
  if (status === 'connected') return 'success';
  if (status === 'authorization_required') return 'warning';
  if (status === 'pending') return 'accent';
  return 'neutral';
}

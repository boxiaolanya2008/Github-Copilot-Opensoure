import type { ExtensionFilter, ExtensionItem, McpServerStatus } from '@shared/domain/extensions';
import { EXTENSION_SECTION_ORDER, EXTENSION_TYPE_LABELS, filterSearchLabel } from '@shared/domain/extensions';

export const SECTION_ORDER = EXTENSION_SECTION_ORDER;

export const MCP_STATUS_LABELS: Record<McpServerStatus, string> = {
  configured: 'Configured',
  disabled: 'Disabled',
  error: 'Error',
};

export function itemRowId(item: ExtensionItem): string {
  return `${item.type}-${item.rawName}`;
}

export function itemTypeLabel(item: ExtensionItem): string {
  return EXTENSION_TYPE_LABELS[item.type].replace(/s$/, '');
}

export function mcpStatusLabel(item: ExtensionItem): string {
  const status = item.mcp?.status ?? 'disabled';
  return MCP_STATUS_LABELS[status] ?? 'Disabled';
}

export function statusLabel(item: ExtensionItem): string {
  if (item.type === 'mcp') return mcpStatusLabel(item);
  return item.enabled ? 'Enabled' : 'Disabled';
}

export function canToggleItem(item: ExtensionItem): boolean {
  return item.type !== 'connector';
}

export function searchPlaceholder(filter: ExtensionFilter): string {
  if (filter === 'all') return 'Search MCP servers, skills and extensions…';
  return `Search ${filterSearchLabel(filter)}…`;
}

export function searchAriaLabel(filter: ExtensionFilter): string {
  if (filter === 'all') return 'Search MCP servers, skills and extensions';
  return `Search ${filterSearchLabel(filter)}`;
}

import type { ConnectorStatus, ExtensionItem, ExtensionType, McpServerStatus } from '@shared/domain/extensions';
import { EXTENSION_CATEGORY_CONFIG } from '@shared/domain/extensions';

export const EXTENSION_SECTION_ORDER: ExtensionType[] = ['mcp', 'connector', 'plugin', 'skill', 'agent-extension', 'canvas'];

export const CONNECTOR_STATUS_LABELS: Record<ConnectorStatus, string> = {
  connected: 'Connected',
  not_connected: 'Connect',
  needs_attention: 'Reconnect',
  awaiting_consent: 'Awaiting consent',
  not_configured: 'Checking connector…',
  not_available: 'Unavailable',
};

export const MCP_STATUS_LABELS: Record<McpServerStatus, string> = {
  connected: 'Connected',
  connecting: 'Connecting…',
  failed: 'Connection failed',
  'needs-auth': 'Sign in required',
  disabled: 'Disabled',
  pending: 'Connecting…',
};

export function itemRowId(item: ExtensionItem): string {
  if (item.type === 'mcp') return `mcp-${item.rawName}`;
  if (item.type === 'plugin') return `plugin-${item.rawName}`;
  if (item.type === 'skill') return `skill-${item.rawName}`;
  if (item.type === 'connector') return `connector-${item.rawName}`;
  if (item.type === 'canvas') return `canvas-${item.rawName}`;
  return `agent-extension-${item.rawName}`;
}

export function itemTypeLabel(item: ExtensionItem): string {
  return EXTENSION_CATEGORY_CONFIG[item.type].label.replace(/s$/, '');
}

export function connectorStatusLabel(item: ExtensionItem): string {
  const status = item.connector?.status ?? 'not_connected';
  return CONNECTOR_STATUS_LABELS[status] ?? 'Connect';
}

export function mcpStatusLabel(item: ExtensionItem): string {
  const status = item.mcp?.status ?? 'disabled';
  return MCP_STATUS_LABELS[status] ?? 'Disabled';
}

export function canToggleItem(item: ExtensionItem): boolean {
  if (!item.installed) return false;
  if (item.toggleDisabled) return false;
  if (item.type === 'connector') return false;
  return true;
}

export function isItemBusy(item: ExtensionItem, pending: Record<string, string>): boolean {
  return pending[item.id] !== undefined || pending[item.rawName] !== undefined;
}

export function searchPlaceholder(surface: string, filterLabel: string, isAllTypes: boolean, filterId: string): string {
  if (surface === 'organization') return 'Search your organization’s plugins…';
  if (surface === 'installed') return isAllTypes ? 'Search installed…' : `Search installed ${filterLabel}…`;
  if (isAllTypes && filterId === 'all') return 'Search MCP servers, plugins, skills and more…';
  return `Search ${filterLabel}…`;
}

export function searchAriaLabel(surface: string, filterLabel: string, isAllTypes: boolean, filterId: string): string {
  if (surface === 'organization') return 'Search your organization’s plugins';
  if (surface === 'installed') return isAllTypes ? 'Search installed integrations' : `Search installed ${filterLabel}`;
  if (isAllTypes && filterId === 'all') return 'Search MCP servers, plugins, skills and more';
  return `Search ${filterLabel}`;
}

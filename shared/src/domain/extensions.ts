export type ExtensionKind = 'extension' | 'mcp' | 'skill' | 'connector' | 'plugin';

export const EXTENSION_KINDS: readonly ExtensionKind[] = ['extension', 'mcp', 'skill', 'connector', 'plugin'];

export const EXTENSION_KIND_LABELS: Record<ExtensionKind, string> = {
  extension: 'Extension',
  mcp: 'MCP server',
  skill: 'Skill',
  connector: 'Connector',
  plugin: 'Plugin',
};

export type McpTransport = 'stdio' | 'http' | 'sse';

export type SkillScope = 'builtin' | 'user' | 'project' | 'plugin';

export const SKILL_SCOPE_LABELS: Record<SkillScope, string> = {
  builtin: 'Built-in',
  user: 'Personal',
  project: 'Project',
  plugin: 'Plugin',
};

export type ConnectorStatus = 'connected' | 'disconnected' | 'authorization_required' | 'pending';

export const CONNECTOR_STATUS_LABELS: Record<ConnectorStatus, string> = {
  connected: 'Connected',
  disconnected: 'Disconnected',
  authorization_required: 'Authorization required',
  pending: 'Connecting',
};

export interface ExtensionConfig {
  version?: string;
  category?: string;
  tags?: string[];
  homepage?: string;
  source?: string;
  marketplaceSource?: string;
  sourceUrl?: string;
  scope?: SkillScope;
  slashCommand?: string;
  argumentHint?: string;
  scopes?: string[];
  account?: string;
  connectionStatus?: ConnectorStatus;
  connectedAt?: string;
  transport?: McpTransport;
  command?: string;
  args?: string[];
  url?: string;
  headers?: Record<string, string>;
  toolCount?: number;
  [key: string]: unknown;
}

export interface ExtensionRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  publisher: string;
  kind: ExtensionKind;
  installed: boolean;
  enabled: boolean;
  config: ExtensionConfig;
}

export interface McpServerRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  publisher: string;
  transport: McpTransport;
  command?: string;
  args?: string[];
  url?: string;
  enabled: boolean;
  toolCount?: number;
  config: ExtensionConfig;
}

export interface ConnectorRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  publisher: string;
  category: string;
  status: ConnectorStatus;
  scopes: string[];
  account?: string;
  connectedAt?: string;
  enabled: boolean;
  config: ExtensionConfig;
}

export interface SkillRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  publisher: string;
  scope: SkillScope;
  version?: string;
  slashCommand?: string;
  argumentHint?: string;
  enabled: boolean;
  config: ExtensionConfig;
}

export interface ExtensionsListParams {
  kind?: ExtensionKind;
}

export interface ExtensionsListResult {
  extensions: ExtensionRecord[];
}

export interface ExtensionSlugParams {
  slug: string;
}

export interface ExtensionGetResult {
  extension: ExtensionRecord;
}

export interface ExtensionInstallParams {
  slug: string;
}

export interface ExtensionInstallResult {
  extension: ExtensionRecord;
}

export interface ExtensionUninstallParams {
  slug: string;
}

export interface ExtensionUninstallResult {
  extension: ExtensionRecord;
}

export interface ExtensionSetEnabledParams {
  slug: string;
  enabled: boolean;
}

export interface ExtensionSetEnabledResult {
  extension: ExtensionRecord;
}

export interface ExtensionUpdateConfigParams {
  slug: string;
  config: Record<string, unknown>;
}

export interface ExtensionUpdateConfigResult {
  extension: ExtensionRecord;
}

export interface McpListServersResult {
  servers: McpServerRecord[];
}

export interface McpSaveServerParams {
  id?: string;
  name: string;
  command?: string;
  url?: string;
  enabled?: boolean;
  transport?: McpTransport;
  args?: string[];
  headers?: Record<string, string>;
}

export interface McpSaveServerResult {
  server: McpServerRecord;
}

export interface McpRemoveServerParams {
  id: string;
}

export interface McpRemoveServerResult {
  removed: boolean;
}

export interface ConnectorsListResult {
  connectors: ConnectorRecord[];
}

export interface ConnectorTargetParams {
  id: string;
}

export interface ConnectorConnectResult {
  connector: ConnectorRecord;
}

export interface ConnectorDisconnectResult {
  connector: ConnectorRecord;
}

export interface SkillsListResult {
  skills: SkillRecord[];
}

export interface ExtensionsChangedEvent {
  kind: ExtensionKind;
  slug?: string;
}

export const EXTENSIONS_RPC = {
  list: 'extensions.list',
  get: 'extensions.get',
  install: 'extensions.install',
  uninstall: 'extensions.uninstall',
  setEnabled: 'extensions.setEnabled',
  updateConfig: 'extensions.updateConfig',
  mcpListServers: 'mcp.listServers',
  mcpSaveServer: 'mcp.saveServer',
  mcpRemoveServer: 'mcp.removeServer',
  connectorsList: 'connectors.list',
  connectorsConnect: 'connectors.connect',
  connectorsDisconnect: 'connectors.disconnect',
  skillsList: 'skills.list',
} as const;

export const EXTENSIONS_EVENT_NAMES = {
  changed: 'extensions.changed',
} as const;

export function isExtensionKind(value: unknown): value is ExtensionKind {
  return typeof value === 'string' && (EXTENSION_KINDS as readonly string[]).includes(value);
}

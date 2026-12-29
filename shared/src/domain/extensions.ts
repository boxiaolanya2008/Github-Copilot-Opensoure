export type ExtensionType = 'mcp' | 'plugin' | 'skill' | 'agent-extension' | 'canvas' | 'connector';

export type CustomizeSurface = 'discover' | 'installed' | 'organization';

export type CustomizeFilter = 'all' | 'mcp-servers' | 'plugins' | 'skills' | 'agent' | 'canvas';

export type McpTransportType = 'local' | 'http' | 'sse';

export type McpCommandRunner = 'npx' | 'docker' | 'dnx' | 'uvx';

export type McpServerStatus = 'connected' | 'connecting' | 'failed' | 'needs-auth' | 'disabled' | 'pending';

export type ConnectorStatus =
  | 'connected'
  | 'not_connected'
  | 'needs_attention'
  | 'awaiting_consent'
  | 'not_configured'
  | 'not_available';

export type SkillSourceKind = 'personal' | 'project' | 'plugin' | 'builtin' | 'catalog' | 'custom';

export type FeaturedCategory = 'mcp' | 'plugins' | 'skills' | 'canvas';

export interface McpServerConfig {
  type: McpTransportType;
  command?: string;
  args?: string[];
  url?: string;
  env?: Record<string, string>;
  headers?: Record<string, string>;
  timeout?: number;
  auth?: 'oauth' | 'none';
  availability?: 'all' | 'computer';
  package?: string;
  endpoint?: string;
}

export interface McpServerDetails {
  config: McpServerConfig;
  status: McpServerStatus;
  error?: string;
  source: 'user' | 'plugin' | 'connector' | 'catalog';
  connectorName?: string;
  readOnly?: boolean;
  configurationEditable?: boolean;
  gitHubUrl?: string;
  tools?: string[];
  authenticated?: boolean;
}

export interface ConnectorDetails {
  connectorName: string;
  status: ConnectorStatus;
  source: 'github' | 'custom';
  url?: string;
  publisher?: string;
  verified?: boolean;
  managed?: boolean;
  accountId?: string;
  error?: string;
}

export interface SkillDetails {
  source: SkillSourceKind;
  path?: string;
  projectPath?: string;
  userInvocable?: boolean;
  argumentHint?: string;
  pluginName?: string;
  marketplace?: string;
  owned?: boolean;
  hash?: string;
  builtIn?: boolean;
}

export interface CanvasDetails {
  canvasId: string;
  providerPlugin?: string;
  iconTreatment?: 'contained' | 'full-bleed';
  requiresInput?: boolean;
}

export interface PluginDetails {
  marketplace?: string;
  verified?: boolean;
  managementAllowed?: boolean;
  uninstallAllowed?: boolean;
  toggleDisabled?: boolean;
  updateAvailable?: boolean;
  policyDescription?: string;
  skills?: string[];
  agents?: string[];
  mcpServers?: string[];
  hooks?: string[];
}

export interface ExtensionItem {
  id: string;
  type: ExtensionType;
  name: string;
  rawName: string;
  description: string;
  secondaryLabel?: string;
  version?: string;
  publisher?: string;
  icon?: string;
  iconTreatment?: 'contained' | 'full-bleed';
  enabled: boolean;
  installed: boolean;
  managed?: boolean;
  featured?: boolean;
  readOnly?: boolean;
  toggleDisabled?: boolean;
  categories?: string[];
  tags?: string[];
  source?: string;
  installer?: { source: string; marketplaceSource?: string };
  sourceUrl?: string;
  mcp?: McpServerDetails;
  connector?: ConnectorDetails;
  skill?: SkillDetails;
  canvas?: CanvasDetails;
  plugin?: PluginDetails;
  updatedAt?: string;
}

export interface PluginMarketplace {
  name: string;
  source: string;
  available: boolean;
  managed?: boolean;
  team?: boolean;
  isDefault?: boolean;
  pluginCount?: number;
}

export interface FeaturedItem {
  id: string;
  resourceId?: string;
  category: FeaturedCategory;
  name: string;
  description: string;
  searchTerms?: string[];
  aliases?: string[];
  icon?: string;
  iconTreatment?: 'contained' | 'full-bleed';
  heroIcon?: string;
  coverImage?: string;
  serverName?: string;
  registryId?: string;
  skillName?: string;
  installedSource?: string;
  canvasIds?: string[];
  extensionIds?: string[];
  install?: { source: string; marketplaceSource?: string; installedSpecs?: string[] };
  sourceUrl?: string;
  connectorIds?: string[];
  kind?: string;
}

export interface ExtensionCategoryDescriptor {
  label: string;
  emptyLabel: string;
  description: string;
  learnMoreUrl?: string;
}

export const CUSTOMIZE_SURFACE_LABELS: Record<CustomizeSurface, string> = {
  discover: 'Browse',
  installed: 'Installed',
  organization: 'From your organization',
};

export const CUSTOMIZE_SURFACES: CustomizeSurface[] = ['discover', 'installed', 'organization'];

export interface CustomizeFilterDescriptor {
  id: CustomizeFilter;
  label: string;
  description?: string;
  searchLabel: string;
}

export const CUSTOMIZE_FILTERS: CustomizeFilterDescriptor[] = [
  { id: 'all', label: 'All types', searchLabel: 'integrations' },
  { id: 'mcp-servers', label: 'MCP', description: 'External tools and data for agents.', searchLabel: 'MCP servers' },
  { id: 'plugins', label: 'Plugins', description: 'Preconfigured Copilot capabilities.', searchLabel: 'plugins' },
  { id: 'skills', label: 'Skills', description: 'Resources for specialized tasks.', searchLabel: 'skills' },
  { id: 'agent', label: 'Extensions', description: 'Extensions from plugins or direct installs.', searchLabel: 'extensions' },
  { id: 'canvas', label: 'Canvas', description: 'Agent-driven workflow interfaces.', searchLabel: 'canvas extensions' },
];

export const FILTER_TO_EXTENSION_TYPE: Record<Exclude<CustomizeFilter, 'all'>, ExtensionType> = {
  'mcp-servers': 'mcp',
  plugins: 'plugin',
  skills: 'skill',
  agent: 'agent-extension',
  canvas: 'canvas',
};

export const EXTENSION_TYPE_CATEGORY: Record<ExtensionType, string> = {
  mcp: 'mcp',
  plugin: 'plugins',
  skill: 'skills',
  'agent-extension': 'agent',
  canvas: 'canvas',
  connector: 'connector',
};

export const EXTENSION_CATEGORY_CONFIG: Record<ExtensionType, ExtensionCategoryDescriptor> = {
  mcp: {
    label: 'MCP Servers',
    emptyLabel: 'MCP servers',
    description: 'External tools and data for agents.',
    learnMoreUrl:
      'https://docs.github.com/en/copilot/how-tos/github-copilot-app/customize-github-copilot-app#configuring-mcp-servers',
  },
  plugin: {
    label: 'Plugins',
    emptyLabel: 'plugins',
    description: 'Preconfigured Copilot capabilities.',
    learnMoreUrl: 'https://docs.github.com/en/copilot/concepts/agents/about-plugins',
  },
  skill: {
    label: 'Skills',
    emptyLabel: 'skills',
    description: 'Resources for specialized tasks.',
    learnMoreUrl: 'https://docs.github.com/en/copilot/concepts/agents/about-agent-skills',
  },
  'agent-extension': {
    label: 'Extensions',
    emptyLabel: 'extensions',
    description: 'Extensions from plugins or direct installs.',
    learnMoreUrl: 'https://docs.github.com/en/copilot/concepts/agents/copilot-cli/about-cli-extensions',
  },
  connector: {
    label: 'Connectors',
    emptyLabel: 'connectors',
    description: 'External context and actions.',
  },
  canvas: {
    label: 'Canvas',
    emptyLabel: 'canvas extensions',
    description: 'Agent-driven workflow interfaces.',
    learnMoreUrl: 'https://docs.github.com/copilot/how-tos/github-copilot-app/working-with-canvas-extensions',
  },
};

export const FEATURED_CATEGORY_CONFIG: Record<string, { categoryLabel: string; categoryDescription: string; featuredDescription: string }> = {
  mcp: {
    categoryLabel: 'MCP',
    categoryDescription: 'Featured MCP servers.',
    featuredDescription: 'Popular MCP servers to help you get started.',
  },
  plugins: {
    categoryLabel: 'Plugins',
    categoryDescription: 'Featured plugins.',
    featuredDescription: 'Plugins that add useful tools and expertise.',
  },
  skills: {
    categoryLabel: 'Skills',
    categoryDescription: 'Featured skills.',
    featuredDescription: 'Skills that expand how Copilot works.',
  },
  canvas: {
    categoryLabel: 'Canvas',
    categoryDescription: 'Featured canvas extensions.',
    featuredDescription: 'Interactive surfaces for focused workflows.',
  },
};

export const FEATURED_SECTION = {
  label: 'Editor’s picks',
  description: 'Standout ways to customize Copilot.',
};

export const SKILL_GROUP_CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'plan', label: 'Plan' },
  { id: 'build', label: 'Build' },
  { id: 'review', label: 'Review' },
  { id: 'test', label: 'Test' },
  { id: 'ship', label: 'Ship' },
  { id: 'monitor', label: 'Monitor' },
  { id: 'design', label: 'Design' },
  { id: 'knowledge', label: 'Knowledge' },
  { id: 'data', label: 'Data' },
  { id: 'communication', label: 'Communication' },
] as const;

export const GITHUB_VERIFIED_BADGE = { id: 'github-verified', label: 'GitHub verified' } as const;

export const SKILL_SOURCE_DIRECTORIES: Record<string, string> = {
  'personal-copilot': '~/.copilot/skills',
  'personal-agents': '~/.agents/skills',
  'personal-claude': '~/.claude/skills',
  custom: 'Custom skill directories',
};

export const MCP_TRANSPORT_TYPES: McpTransportType[] = ['local', 'http', 'sse'];

export const MCP_TRANSPORT_LABELS: Record<McpTransportType, string> = {
  local: 'Local',
  http: 'HTTP',
  sse: 'SSE',
};

export const MCP_COMMAND_RUNNERS: McpCommandRunner[] = ['npx', 'docker', 'dnx', 'uvx'];

export const FEATURED_ITEMS: FeaturedItem[] = [
  {
    id: 'mcp-azure-devops',
    resourceId: 'urn:air:registry.modelcontextprotocol.io:microsoft:azure-devops-mcp',
    category: 'mcp',
    name: 'Azure DevOps',
    description: 'Manage Azure DevOps repositories, work items, and pipelines from Copilot.',
    heroIcon: '/featured-assets/azure-devops-icon.svg',
    serverName: 'azure-devops',
    registryId: 'microsoft/azure-devops-mcp',
  },
  {
    id: 'mcp-figma',
    resourceId: 'urn:air:registry.modelcontextprotocol.io:com.figma.mcp:mcp',
    category: 'mcp',
    name: 'Figma',
    description: 'Inspect and implement Figma designs faster.',
    searchTerms: ['context', 'Copilot', 'interfaces'],
    coverImage: '/featured-assets/figma-featured-card.png',
    serverName: 'figma',
    registryId: 'com.figma.mcp/mcp',
  },
  {
    id: 'mcp-playwright',
    resourceId: 'urn:air:registry.modelcontextprotocol.io:microsoft:playwright-mcp',
    category: 'mcp',
    name: 'Playwright',
    description: 'Test and automate web apps in browsers.',
    searchTerms: ['navigate', 'browser'],
    coverImage: '/featured-assets/playwright-featured-card.png',
    icon: '/featured-assets/playwright-icon.png',
    iconTreatment: 'full-bleed',
    serverName: 'playwright',
    registryId: 'microsoft/playwright-mcp',
  },
  {
    id: 'mcp-power-bi',
    resourceId: 'urn:air:registry.modelcontextprotocol.io:com.microsoft:powerbi-modeling-mcp',
    category: 'mcp',
    name: 'Power BI',
    description: 'Bring end-to-end Power BI semantic model authoring to your AI agents.',
    searchTerms: ['analytics', 'data', 'modeling', 'semantic models'],
    serverName: 'powerbi-modeling-mcp',
  },
  {
    id: 'plugin-azure@awesome-copilot',
    resourceId: 'urn:air:github.com:microsoft:azure-skills:azure',
    category: 'plugins',
    name: 'Azure',
    description: 'Plan, deploy, troubleshoot, and manage Azure resources with skills and MCP tools.',
    coverImage: '/featured-assets/azureskills-featured-card.png',
    icon: '/featured-assets/azure-icon.svg',
    iconTreatment: 'contained',
    install: {
      source: 'azure@awesome-copilot',
      marketplaceSource: 'github/awesome-copilot#marketplace',
      installedSpecs: ['azure@awesome-copilot', 'azure'],
    },
    sourceUrl: 'https://github.com/microsoft/azure-skills',
  },
  {
    id: 'plugin-workiq@copilot-plugins',
    resourceId: 'urn:air:github.com:microsoft:work-iq:workiq',
    category: 'plugins',
    name: 'WorkIQ',
    description: 'Find answers across Microsoft 365 emails, meetings, documents, and Teams messages.',
    aliases: ['M365', 'Office', 'Word', 'Excel', 'PowerPoint', 'Outlook', 'SharePoint', 'OneDrive'],
    coverImage: '/featured-assets/workiq-featured-card.png',
    icon: '/model-icons/microsoft-light.svg',
    iconTreatment: 'contained',
    install: {
      source: 'workiq@copilot-plugins',
      marketplaceSource: 'github/copilot-plugins',
      installedSpecs: ['workiq@copilot-plugins', 'workiq'],
    },
    sourceUrl: 'https://github.com/microsoft/work-iq',
    connectorIds: ['workiqmcp'],
  },
  {
    id: 'skill-impeccable',
    resourceId: 'urn:air:github.com:pbakaus:impeccable:impeccable',
    category: 'skills',
    name: 'Impeccable Design',
    description: 'Design, critique, and polish product interfaces with expert guidance.',
    coverImage: '/featured-assets/impeccable-featured-card.png',
    skillName: 'impeccable',
    installedSource: 'custom',
    sourceUrl: 'https://impeccable.style',
  },
  {
    id: 'skill-grill-me',
    resourceId: 'urn:air:github.com:mattpocock:skills:grill-me',
    category: 'skills',
    name: 'Grill Me by Matt Pocock',
    description: 'Pressure-test your product plan.',
    searchTerms: ['focused interview', 'gaps'],
    coverImage: '/featured-assets/grillme-featured-card.png',
    icon: '/featured-assets/grill-me-icon.png',
    skillName: 'grill-me',
    installedSource: 'personal-copilot',
    sourceUrl: 'https://github.com/mattpocock/skills',
  },
  {
    id: 'skill-web-design-guidelines',
    resourceId: 'urn:air:github.com:vercel-labs:agent-skills:web-design-guidelines',
    category: 'skills',
    name: 'Web Design Guidelines',
    description: 'Review UI for usability and accessible design.',
    searchTerms: ['code', 'accessibility', 'interface quality'],
    icon: '/featured-assets/web-design-guidelines-icon.png',
    iconTreatment: 'full-bleed',
    skillName: 'web-design-guidelines',
    installedSource: 'personal-copilot',
    sourceUrl: 'https://www.skills.sh/vercel-labs/agent-skills/web-design-guidelines',
  },
  {
    id: 'canvas-azure-devops',
    resourceId: 'urn:air:github.com:microsoft:azure-devops-copilot-plugin:azure-devops-copilot-plugin',
    category: 'canvas',
    name: 'Azure DevOps',
    description: 'Plan and manage Azure DevOps work in a visual, interactive workspace.',
    icon: '/featured-assets/azure-devops-icon.svg',
    iconTreatment: 'contained',
    canvasIds: ['azure-devops'],
    extensionIds: ['plugin:azure-devops-copilot-plugin:azure-devops'],
    install: {
      source: 'azure-devops-copilot-plugin@copilot-plugins',
      marketplaceSource: 'github/copilot-plugins',
      installedSpecs: ['azure-devops-copilot-plugin@copilot-plugins', 'azure-devops-copilot-plugin'],
    },
    sourceUrl: 'https://github.com/microsoft/azure-devops-copilot-plugin',
  },
  {
    id: 'canvas-sentry',
    resourceId: 'urn:air:github.com:github:awesome-copilot:sentry-triage',
    category: 'canvas',
    name: 'Sentry',
    description: 'Triage live Sentry issues and hand them off to Copilot for tracking or a fix.',
    searchTerms: ['errors', 'on-call', 'incidents'],
    icon: '/mcp-icons/sentry.png',
    iconTreatment: 'contained',
    canvasIds: ['sentry-triage'],
    extensionIds: ['plugin:sentry-triage:sentry-triage'],
    install: {
      source: 'sentry-triage@awesome-copilot',
      marketplaceSource: 'github/awesome-copilot#marketplace',
      installedSpecs: ['sentry-triage@awesome-copilot', 'sentry-triage'],
    },
    sourceUrl: 'https://github.com/github/awesome-copilot/tree/main/extensions/sentry-triage',
  },
  {
    id: 'canvas-atlassian',
    resourceId: 'urn:air:github.com:atlassian-labs:copilot-marketplace:jira-sprint-dashboard-canvas',
    category: 'canvas',
    name: 'Jira',
    description: 'Review Jira work items from active sprints in a live dashboard.',
    searchTerms: ['Jira', 'Atlassian', 'sprint', 'dashboard'],
    icon: '/featured-assets/jira-icon.svg',
    iconTreatment: 'contained',
    canvasIds: ['jira-sprint-dashboard-canvas'],
    extensionIds: ['plugin:jira-sprint-dashboard-canvas:jira-sprint-dashboard-canvas'],
    install: {
      source: 'https://github.com/atlassian-labs/copilot-marketplace',
      installedSpecs: ['jira-sprint-dashboard-canvas', 'jira-sprint-dashboard-canvas@atlassian-copilot-marketplace'],
    },
    sourceUrl: 'https://github.com/atlassian-labs/copilot-marketplace',
  },
  {
    id: 'canvas-microsoft-foundry',
    resourceId: 'urn:air:github.com:microsoft:foundry-dev-tools:microsoft-foundry',
    category: 'canvas',
    name: 'Microsoft Foundry',
    description: 'Build, test, and deploy hosted agents with Microsoft Foundry.',
    coverImage: '/featured-assets/foundry-featured-card.svg',
    canvasIds: ['agent-builder'],
    extensionIds: ['plugin:microsoft-foundry:microsoft-foundry'],
    install: {
      source: 'microsoft-foundry@awesome-copilot',
      marketplaceSource: 'github/awesome-copilot#marketplace',
      installedSpecs: ['microsoft-foundry@awesome-copilot', 'microsoft-foundry'],
    },
    sourceUrl: 'https://github.com/microsoft/foundry-toolkit',
  },
  {
    id: 'canvas-azure-sre-agent',
    resourceId: 'urn:air:github.com:microsoft:azure-dev-tools:azure-sre-agent',
    category: 'canvas',
    name: 'Azure SRE Agent',
    description: 'Investigate failing Azure apps with Azure SRE Agent in an interactive canvas.',
    searchTerms: ['SRE', 'incidents', 'on-call', 'diagnostics'],
    coverImage: '/featured-assets/azure-sre-agent-featured-card.png',
    icon: '/featured-assets/azure-sre-agent-icon.png',
    iconTreatment: 'contained',
    canvasIds: ['azure-sre-agent'],
    extensionIds: ['plugin:azure-sre-agent:azure-sre-agent'],
    install: {
      source: 'azure-sre-agent@awesome-copilot',
      marketplaceSource: 'github/awesome-copilot#marketplace',
      installedSpecs: ['azure-sre-agent@awesome-copilot', 'azure-sre-agent'],
    },
    sourceUrl: 'https://github.com/microsoft/azure-dev-tools/tree/main/canvases/azure-sre-agent',
  },
  {
    id: 'canvas-github-security',
    resourceId: 'urn:air:github.com:github:awesome-copilot:github-security',
    category: 'canvas',
    name: 'GitHub Security',
    description: 'Review your session’s changes for vulnerabilities and fix code scanning alerts',
    searchTerms: ['GitHub Advanced Security', 'GHAS', 'code scanning', 'alerts', 'vulnerabilities'],
    coverImage: '/featured-assets/security-featured-card.png',
    icon: '/featured-assets/security-icon.png',
    iconTreatment: 'full-bleed',
    canvasIds: ['security'],
    extensionIds: ['plugin:github-security:github-security'],
    install: {
      source: 'github-security@awesome-copilot',
      marketplaceSource: 'github/awesome-copilot#marketplace',
      installedSpecs: ['github-security@awesome-copilot', 'github-security'],
    },
    sourceUrl: 'https://awesome-copilot.github.com/plugin/github-security/',
  },
];

export const FEATURED_EDITOR_PICKS = ['skill-impeccable'];
export const FEATURED_ORDER = [
  'plugin-workiq@copilot-plugins',
  'canvas-github-security',
  'canvas-azure-devops',
  'canvas-microsoft-foundry',
  'canvas-azure-sre-agent',
  'mcp-figma',
  'mcp-playwright',
  'skill-web-design-guidelines',
  'skill-grill-me',
  'canvas-atlassian',
  'canvas-sentry',
  'plugin-azure@awesome-copilot',
  'mcp-azure-devops',
  'mcp-power-bi',
];

export const EXTENSION_COMMANDS = {
  extensionsList: 'extensions_list',
  extensionsInstall: 'extensions_install',
  extensionsUninstall: 'extensions_uninstall',
  extensionsSetEnabled: 'extensions_set_enabled',
  mcpListServers: 'mcp_list_servers',
  mcpSaveServer: 'mcp_save_server',
  mcpRemoveServer: 'mcp_remove_server',
  mcpSetServersEnabled: 'mcp_set_servers_enabled',
  connectorsList: 'connectors_list',
  connectorsConnect: 'connectors_connect',
  connectorsDisconnect: 'connectors_disconnect',
  skillsList: 'skills_list',
  skillsSetEnabled: 'skills_set_enabled',
  skillsDelete: 'skills_delete',
  pluginsList: 'plugins_list',
  pluginsInstall: 'plugins_install',
  pluginsUninstall: 'plugins_uninstall',
  pluginsSetEnabled: 'plugins_set_enabled',
  marketplacesList: 'marketplaces_list',
  marketplacesAdd: 'marketplaces_add',
  marketplacesRemove: 'marketplaces_remove',
  marketplacesBrowse: 'marketplaces_browse',
  refreshMcpStatus: 'refresh_mcp_status',
  subscribeMcpStatus: 'subscribe_mcp_status',
  unsubscribeMcpStatus: 'unsubscribe_mcp_status',
} as const;

export interface ExtensionsListResponse {
  items: ExtensionItem[];
}

export interface McpServersResponse {
  servers: ExtensionItem[];
}

export interface ConnectorsResponse {
  connectors: ExtensionItem[];
}

export interface SkillsResponse {
  skills: ExtensionItem[];
}

export interface PluginsResponse {
  plugins: ExtensionItem[];
}

export interface MarketplacesResponse {
  marketplaces: PluginMarketplace[];
}

export function surfaceFromLegacyTab(tab: string): { surface: CustomizeSurface; filter: CustomizeFilter } {
  if (tab === 'installed' || tab === 'organization') return { surface: tab, filter: 'all' };
  if (tab === 'all') return { surface: 'discover', filter: 'all' };
  if (tab === 'connectors') return { surface: 'discover', filter: 'mcp-servers' };
  const match = CUSTOMIZE_FILTERS.find((entry) => entry.id === tab);
  return { surface: 'discover', filter: match ? match.id : 'all' };
}

export function extensionTypeForFilter(filter: CustomizeFilter): ExtensionType | null {
  return filter === 'all' ? null : FILTER_TO_EXTENSION_TYPE[filter];
}

export function filterMatchesExtension(item: ExtensionItem, filter: CustomizeFilter): boolean {
  if (filter === 'all') return true;
  if (item.type === 'connector') return filter === 'mcp-servers';
  return item.type === FILTER_TO_EXTENSION_TYPE[filter];
}

export function searchLabelForFilter(filter: CustomizeFilter): string {
  return CUSTOMIZE_FILTERS.find((entry) => entry.id === filter)?.searchLabel ?? 'integrations';
}

export function labelForFilter(filter: CustomizeFilter): string {
  return CUSTOMIZE_FILTERS.find((entry) => entry.id === filter)?.label ?? 'All types';
}

export function filterDescriptorForType(type: ExtensionType): CustomizeFilterDescriptor {
  if (type === 'connector') return CUSTOMIZE_FILTERS.find((entry) => entry.id === 'mcp-servers')!;
  const filterId = Object.entries(FILTER_TO_EXTENSION_TYPE).find(([, value]) => value === type)?.[0] ?? 'all';
  return CUSTOMIZE_FILTERS.find((entry) => entry.id === filterId) ?? CUSTOMIZE_FILTERS[0];
}

export function matchesFeaturedQuery(item: FeaturedItem, rawQuery: string): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return true;
  if (item.name.toLowerCase().includes(query) || item.description.toLowerCase().includes(query)) return true;
  return [...(item.searchTerms ?? []), ...(item.aliases ?? [])].some((term) => term.toLowerCase().includes(query));
}

export function skillPathSegments(path: string | undefined): string[] {
  return path ? path.replaceAll('\\', '/').split('/').filter(Boolean) : [];
}

export function skillPathLeaf(path: string | undefined): string | null {
  return skillPathSegments(path).at(-1) ?? null;
}

export function mcpServerDisplayName(server: { displayName?: string; name: string }): string {
  return server.displayName?.trim() || server.name;
}

export function formatMcpServerName(server: { name: string; connectorName?: string; displayName?: string }): string {
  const display = mcpServerDisplayName(server);
  return server.connectorName?.trim() ? `${display} (${server.connectorName.trim()})` : display;
}

export function isLocalMcpConfig(config: McpServerConfig | undefined): boolean {
  return config?.type === 'local';
}

export function describeMcpTransport(config: McpServerConfig | undefined): string {
  if (!config) return '';
  if (config.type === 'local') {
    const command = config.command?.trim() ?? '';
    return command ? `${command} ${(config.args ?? []).join(' ')}`.trim() : command;
  }
  return config.url ?? '';
}

export function mcpAuthLabel(auth: McpServerConfig['auth']): string {
  return auth === 'oauth' ? 'OAuth' : 'No authentication';
}

export function mcpAvailabilityLabel(availability: McpServerConfig['availability']): string {
  return availability === 'all' ? 'All environments' : 'This computer';
}

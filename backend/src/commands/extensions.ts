import type { DatabaseSync } from 'node:sqlite';
import type { CommandRegistry } from '../registry';
import {
  EXTENSION_COMMANDS,
  type ConnectorStatus,
  type ExtensionItem,
  type McpServerConfig,
  type PluginMarketplace,
} from '../../../shared/src/domain/extensions';

interface Dependencies {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

const COLLECTION = 'extensions';
const MARKETPLACES_KEY = 'extensions.marketplaces';

class ExtensionError extends Error {
  readonly code: string;
  constructor(message: string, code: string) {
    super(message);
    this.code = code;
  }
}

function nowIso(): string {
  return new Date().toISOString();
}

function readAll(db: DatabaseSync): ExtensionItem[] {
  const rows = db.prepare('SELECT data FROM records WHERE collection = ? ORDER BY id').all(COLLECTION) as Array<{ data: string }>;
  return rows.map((row) => JSON.parse(row.data) as ExtensionItem);
}

function writeItem(db: DatabaseSync, item: ExtensionItem): void {
  const stamped = { ...item, updatedAt: nowIso() };
  db.prepare(
    'INSERT INTO records (collection, id, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
  ).run(COLLECTION, stamped.id, JSON.stringify(stamped), stamped.updatedAt ?? nowIso());
}

function deleteItem(db: DatabaseSync, id: string): void {
  db.prepare('DELETE FROM records WHERE collection = ? AND id = ?').run(COLLECTION, id);
}

function findItem(db: DatabaseSync, id: string | undefined, name: string | undefined): ExtensionItem | undefined {
  const items = readAll(db);
  if (id) return items.find((item) => item.id === id);
  if (name) return items.find((item) => item.rawName === name || item.name === name || item.id === name);
  return undefined;
}

function requireItem(db: DatabaseSync, id: string | undefined, name: string | undefined): ExtensionItem {
  const item = findItem(db, id, name);
  if (!item) throw new ExtensionError('Extension not found.', 'not_found');
  return item;
}

function readMarketplaces(db: DatabaseSync): PluginMarketplace[] {
  const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(MARKETPLACES_KEY) as { value: string } | undefined;
  if (!row) return seedMarketplaces();
  try {
    return JSON.parse(row.value) as PluginMarketplace[];
  } catch {
    return seedMarketplaces();
  }
}

function writeMarketplaces(db: DatabaseSync, marketplaces: PluginMarketplace[]): void {
  db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
    MARKETPLACES_KEY,
    JSON.stringify(marketplaces),
  );
}

function seedMarketplaces(): PluginMarketplace[] {
  return [
    { name: 'awesome-copilot', source: 'github/awesome-copilot#marketplace', available: true, isDefault: true, pluginCount: 3 },
    { name: 'copilot-plugins', source: 'github/copilot-plugins', available: true, isDefault: true, pluginCount: 1 },
    { name: 'atlassian-copilot-marketplace', source: 'github/atlassian-labs/copilot-marketplace', available: true, pluginCount: 2 },
    { name: 'contoso-internal', source: 'github/contoso/agent-plugins', available: true, managed: true, team: true, pluginCount: 1 },
  ];
}

function seedItems(): ExtensionItem[] {
  const base = { installed: false, enabled: false };
  return [
    {
      ...base,
      id: 'mcp-github-mcp-server',
      type: 'mcp',
      name: 'GitHub MCP Server',
      rawName: 'github',
      description: 'Use GitHub repositories, issues, pull requests, and Actions from Copilot.',
      icon: '/mcp-icons/github.png',
      installed: true,
      enabled: true,
      source: 'catalog',
      secondaryLabel: 'Local',
      mcp: {
        config: {
          type: 'local',
          command: 'docker',
          args: [
            'run',
            '-i',
            '--rm',
            '-p',
            '127.0.0.1:8085:8085',
            '-e',
            'GITHUB_OAUTH_CALLBACK_PORT=8085',
            'ghcr.io/github/github-mcp-server:1.10.1',
          ],
          auth: 'oauth',
          availability: 'all',
        } as McpServerConfig,
        status: 'connected',
        source: 'catalog',
        configurationEditable: true,
        gitHubUrl: 'https://github.com/github/github-mcp-server',
        tools: ['*'],
      },
    },
    {
      ...base,
      id: 'mcp-playwright',
      type: 'mcp',
      name: 'Playwright',
      rawName: 'playwright',
      description: 'Test and automate web apps in browsers.',
      icon: '/mcp-icons/playwright.png',
      installed: true,
      enabled: true,
      featured: true,
      source: 'catalog',
      mcp: {
        config: { type: 'local', command: 'npx', args: ['-y', '@playwright/mcp@latest'], auth: 'none', availability: 'computer' },
        status: 'connected',
        source: 'catalog',
        configurationEditable: true,
        tools: ['*'],
      },
    },
    {
      ...base,
      id: 'mcp-context7',
      type: 'mcp',
      name: 'Context7',
      rawName: 'context7',
      description: 'Up-to-date library documentation and code examples for any package.',
      icon: '/mcp-icons/context7.png',
      installed: true,
      enabled: true,
      source: 'catalog',
      mcp: {
        config: { type: 'local', command: 'npx', args: ['-y', '@upstash/context7-mcp@1.0.31'], auth: 'none', availability: 'computer' },
        status: 'connected',
        source: 'catalog',
        configurationEditable: true,
        tools: ['*'],
      },
    },
    {
      ...base,
      id: 'mcp-figma',
      type: 'mcp',
      name: 'Figma',
      rawName: 'figma',
      description: 'Inspect and implement Figma designs faster.',
      icon: '/mcp-icons/figma.png',
      source: 'catalog',
      mcp: {
        config: { type: 'local', command: 'npx', args: ['-y', 'figma-developer-mcp'], auth: 'oauth', availability: 'all' },
        status: 'disabled',
        source: 'catalog',
        configurationEditable: true,
      },
    },
    {
      ...base,
      id: 'mcp-sentry',
      type: 'mcp',
      name: 'Sentry',
      rawName: 'sentry',
      description: 'Triage live Sentry issues and hand them off to Copilot for tracking or a fix.',
      icon: '/mcp-icons/sentry.png',
      installed: true,
      enabled: true,
      source: 'connector',
      secondaryLabel: 'Connector',
      mcp: {
        config: { type: 'http', url: 'https://mcp.sentry.dev/mcp', auth: 'oauth', availability: 'all' },
        status: 'needs-auth',
        source: 'connector',
        connectorName: 'sentry',
        configurationEditable: false,
        gitHubUrl: 'https://github.com/getsentry/sentry-mcp',
      },
    },
    {
      ...base,
      id: 'mcp-azure-devops',
      type: 'mcp',
      name: 'Azure DevOps',
      rawName: 'azure-devops',
      description: 'Manage Azure DevOps repositories, work items, and pipelines from Copilot.',
      icon: '/mcp-icons/azure-devops.png',
      featured: true,
      source: 'catalog',
      mcp: {
        config: { type: 'http', url: 'https://mcp.dev.azure.com/', auth: 'oauth', availability: 'all' },
        status: 'disabled',
        source: 'catalog',
        configurationEditable: true,
      },
    },
    {
      ...base,
      id: 'connector-slack',
      type: 'connector',
      name: 'Slack',
      rawName: 'slack',
      description: 'Search messages, channels, and files across your Slack workspace.',
      icon: '/universe-connectors/slack.svg',
      installed: true,
      enabled: true,
      source: 'github',
      secondaryLabel: 'GitHub',
      connector: {
        connectorName: 'slack',
        status: 'connected',
        source: 'github',
        publisher: 'GitHub',
        verified: true,
      },
    },
    {
      ...base,
      id: 'connector-atlassian',
      type: 'connector',
      name: 'Atlassian',
      rawName: 'atlassian',
      description: 'Work with Jira issues, Confluence pages, and Bitbucket repositories.',
      icon: '/universe-connectors/atlassian.svg',
      installed: true,
      enabled: true,
      source: 'github',
      secondaryLabel: 'GitHub',
      connector: {
        connectorName: 'atlassian',
        status: 'needs_attention',
        source: 'github',
        publisher: 'Atlassian',
        verified: true,
        url: 'https://mcp.atlassian.com/v1/sse',
      },
    },
    {
      ...base,
      id: 'connector-linear',
      type: 'connector',
      name: 'Linear',
      rawName: 'linear',
      description: 'Find and update Linear issues and projects.',
      icon: '/universe-connectors/linear.svg',
      installed: true,
      enabled: false,
      source: 'github',
      secondaryLabel: 'GitHub',
      connector: {
        connectorName: 'linear',
        status: 'not_connected',
        source: 'github',
        publisher: 'Linear',
        verified: true,
        url: 'https://mcp.linear.app/sse',
      },
    },
    {
      ...base,
      id: 'connector-notion',
      type: 'connector',
      name: 'Notion',
      rawName: 'notion',
      description: 'Search Notion pages and databases for context.',
      icon: '/universe-connectors/notion.svg',
      source: 'custom',
      connector: {
        connectorName: 'custom:notion',
        status: 'not_configured',
        source: 'custom',
        url: 'https://mcp.notion.com/sse',
      },
    },
    {
      ...base,
      id: 'plugin-azure',
      type: 'plugin',
      name: 'Azure',
      rawName: 'azure@awesome-copilot',
      description: 'Plan, deploy, troubleshoot, and manage Azure resources with skills and MCP tools.',
      icon: '/featured-assets/azure-icon.svg',
      iconTreatment: 'contained',
      version: '1.4.0',
      publisher: 'microsoft',
      installed: true,
      enabled: true,
      featured: true,
      source: 'awesome-copilot',
      secondaryLabel: 'Marketplace: awesome-copilot',
      installer: { source: 'azure@awesome-copilot', marketplaceSource: 'github/awesome-copilot#marketplace' },
      sourceUrl: 'https://github.com/microsoft/azure-skills',
      plugin: {
        marketplace: 'awesome-copilot',
        verified: true,
        managementAllowed: true,
        uninstallAllowed: true,
        skills: ['azure-deploy', 'azure-diagnostics'],
        agents: ['azure-architect'],
        mcpServers: ['azure'],
        hooks: [],
      },
    },
    {
      ...base,
      id: 'plugin-workiq',
      type: 'plugin',
      name: 'WorkIQ',
      rawName: 'workiq@copilot-plugins',
      description: 'Find answers across Microsoft 365 emails, meetings, documents, and Teams messages.',
      icon: '/model-icons/microsoft-light.svg',
      iconTreatment: 'contained',
      version: '0.9.2',
      publisher: 'microsoft',
      installed: true,
      enabled: true,
      featured: true,
      source: 'copilot-plugins',
      secondaryLabel: 'Marketplace: copilot-plugins',
      installer: { source: 'workiq@copilot-plugins', marketplaceSource: 'github/copilot-plugins' },
      sourceUrl: 'https://github.com/microsoft/work-iq',
      plugin: {
        marketplace: 'copilot-plugins',
        verified: true,
        managementAllowed: true,
        uninstallAllowed: true,
        skills: ['workiq-search'],
        agents: [],
        mcpServers: ['workiqmcp'],
        hooks: [],
      },
    },
    {
      ...base,
      id: 'plugin-github-security',
      type: 'plugin',
      name: 'GitHub Security',
      rawName: 'github-security@awesome-copilot',
      description: 'Review your session’s changes for vulnerabilities and fix code scanning alerts',
      icon: '/featured-assets/security-icon.png',
      version: '1.1.0',
      publisher: 'github',
      featured: true,
      source: 'awesome-copilot',
      secondaryLabel: 'Marketplace: awesome-copilot',
      installer: { source: 'github-security@awesome-copilot', marketplaceSource: 'github/awesome-copilot#marketplace' },
      sourceUrl: 'https://awesome-copilot.github.com/plugin/github-security/',
      plugin: {
        marketplace: 'awesome-copilot',
        verified: true,
        managementAllowed: true,
        uninstallAllowed: true,
        skills: ['security-review'],
        agents: ['security-analyst'],
        mcpServers: [],
        hooks: [],
      },
    },
    {
      ...base,
      id: 'plugin-sentry-triage',
      type: 'plugin',
      name: 'Sentry Triage',
      rawName: 'sentry-triage@awesome-copilot',
      description: 'Triage live Sentry issues and hand them off to Copilot for tracking or a fix.',
      icon: '/mcp-icons/sentry.png',
      version: '0.6.0',
      publisher: 'github',
      installed: true,
      enabled: true,
      source: 'awesome-copilot',
      secondaryLabel: 'Marketplace: awesome-copilot',
      installer: { source: 'sentry-triage@awesome-copilot', marketplaceSource: 'github/awesome-copilot#marketplace' },
      plugin: {
        marketplace: 'awesome-copilot',
        verified: true,
        managementAllowed: true,
        uninstallAllowed: true,
        skills: ['sentry-triage'],
        agents: [],
        mcpServers: ['sentry'],
        hooks: [],
      },
    },
    {
      ...base,
      id: 'plugin-microsoft-foundry',
      type: 'plugin',
      name: 'Microsoft Foundry',
      rawName: 'microsoft-foundry@awesome-copilot',
      description: 'Build, test, and deploy hosted agents with Microsoft Foundry.',
      icon: '/mcp-icons/foundry.svg',
      version: '0.4.0',
      publisher: 'microsoft',
      source: 'awesome-copilot',
      secondaryLabel: 'Marketplace: awesome-copilot',
      installer: { source: 'microsoft-foundry@awesome-copilot', marketplaceSource: 'github/awesome-copilot#marketplace' },
      sourceUrl: 'https://github.com/microsoft/foundry-toolkit',
      plugin: {
        marketplace: 'awesome-copilot',
        verified: true,
        managementAllowed: true,
        uninstallAllowed: true,
        skills: [],
        agents: ['foundry-agent-builder'],
        mcpServers: ['foundry'],
        hooks: [],
      },
    },
    {
      ...base,
      id: 'skill-impeccable',
      type: 'skill',
      name: 'Impeccable Design',
      rawName: 'impeccable',
      description: 'Design, critique, and polish product interfaces with expert guidance.',
      installed: true,
      enabled: true,
      featured: true,
      source: 'custom',
      categories: ['design'],
      skill: {
        source: 'custom',
        path: '~/.copilot/skills/impeccable/SKILL.md',
        userInvocable: true,
        argumentHint: '[target]',
      },
    },
    {
      ...base,
      id: 'skill-grill-me',
      type: 'skill',
      name: 'Grill Me by Matt Pocock',
      rawName: 'grill-me',
      description: 'Pressure-test your product plan.',
      installed: true,
      enabled: true,
      featured: true,
      source: 'personal',
      categories: ['plan'],
      skill: {
        source: 'personal',
        path: '~/.copilot/skills/grill-me/SKILL.md',
        userInvocable: true,
      },
    },
    {
      ...base,
      id: 'skill-web-design-guidelines',
      type: 'skill',
      name: 'Web Design Guidelines',
      rawName: 'web-design-guidelines',
      description: 'Review UI for usability and accessible design.',
      icon: '/featured-assets/web-design-guidelines-icon.png',
      iconTreatment: 'full-bleed',
      installed: true,
      enabled: true,
      featured: true,
      source: 'personal',
      categories: ['design', 'review'],
      skill: {
        source: 'personal',
        path: '~/.copilot/skills/web-design-guidelines/SKILL.md',
        userInvocable: true,
      },
    },
    {
      ...base,
      id: 'skill-code-review',
      type: 'skill',
      name: 'Code Review',
      rawName: 'code-review',
      description: 'Review the current changes for bugs, security issues, and missing tests.',
      installed: true,
      enabled: true,
      source: 'builtin',
      categories: ['review'],
      skill: {
        source: 'builtin',
        path: '/builtin/skills/code-review/SKILL.md',
        userInvocable: true,
        builtIn: true,
        argumentHint: '[path]',
      },
    },
    {
      ...base,
      id: 'skill-changelog-writer',
      type: 'skill',
      name: 'Changelog Writer',
      rawName: 'changelog-writer',
      description: 'Turn merged changes into a clear, concise changelog entry.',
      source: 'plugin',
      categories: ['ship'],
      skill: {
        source: 'plugin',
        pluginName: 'azure',
        marketplace: 'awesome-copilot',
        path: 'azure/awesome-copilot/changelog-writer/SKILL.md',
        userInvocable: true,
      },
    },
    {
      ...base,
      id: 'extension-github-cli',
      type: 'agent-extension',
      name: 'GitHub CLI',
      rawName: 'gh',
      description: 'Work with GitHub CLI extensions without leaving Copilot.',
      version: '2.63.0',
      publisher: 'GitHub',
      installed: true,
      enabled: true,
      source: 'direct',
      secondaryLabel: 'Installed directly on this device.',
      tags: ['git', 'build'],
    },
    {
      ...base,
      id: 'extension-container-tools',
      type: 'agent-extension',
      name: 'Container Tools',
      rawName: 'container-tools',
      description: 'Inspect, build, and run container images from your workspace.',
      version: '0.8.1',
      publisher: 'GitHub',
      installed: true,
      enabled: true,
      source: 'direct',
      secondaryLabel: 'Installed directly on this device.',
      tags: ['build'],
    },
    {
      ...base,
      id: 'extension-terraform',
      type: 'agent-extension',
      name: 'Terraform',
      rawName: 'terraform',
      description: 'Plan and apply Terraform infrastructure changes with guidance.',
      icon: '/mcp-icons/terraform.png',
      version: '1.2.0',
      publisher: 'HashiCorp',
      source: 'catalog',
      tags: ['deploy', 'infrastructure'],
    },
    {
      ...base,
      id: 'canvas-azure-devops',
      type: 'canvas',
      name: 'Azure DevOps',
      rawName: 'azure-devops',
      description: 'Plan and manage Azure DevOps work in a visual, interactive workspace.',
      icon: '/featured-assets/azure-devops-icon.svg',
      iconTreatment: 'contained',
      installed: true,
      enabled: true,
      featured: true,
      source: 'plugin',
      secondaryLabel: 'Provided by the azure-devops-copilot-plugin plugin.',
      canvas: {
        canvasId: 'azure-devops',
        providerPlugin: 'azure-devops-copilot-plugin',
        iconTreatment: 'contained',
        requiresInput: false,
      },
    },
    {
      ...base,
      id: 'canvas-github-security',
      type: 'canvas',
      name: 'GitHub Security',
      rawName: 'security',
      description: 'Review your session’s changes for vulnerabilities and fix code scanning alerts',
      icon: '/featured-assets/security-icon.png',
      iconTreatment: 'full-bleed',
      featured: true,
      source: 'plugin',
      secondaryLabel: 'Provided by the github-security plugin.',
      canvas: {
        canvasId: 'security',
        providerPlugin: 'github-security',
        iconTreatment: 'full-bleed',
        requiresInput: false,
      },
    },
  ];
}

function seedIfEmpty(db: DatabaseSync): void {
  const row = db.prepare('SELECT COUNT(*) AS count FROM records WHERE collection = ?').get(COLLECTION) as { count: number };
  if (row.count > 0) return;
  for (const item of seedItems()) writeItem(db, item);
  writeMarketplaces(db, seedMarketplaces());
}

function validateMcpConfig(name: string, config: McpServerConfig | undefined): McpServerConfig {
  if (!name.trim()) throw new ExtensionError('Name is required.', 'invalid_request');
  if (name.length > 100) throw new ExtensionError('Use a name with at most 100 characters.', 'invalid_request');
  if (!config || !config.type) throw new ExtensionError('Type is required.', 'invalid_request');
  if (config.type === 'local') {
    if (!config.command?.trim()) throw new ExtensionError('Error: Command is required.', 'invalid_request');
  } else if (config.type === 'http' || config.type === 'sse') {
    const url = config.url?.trim() ?? '';
    if (!url) throw new ExtensionError('Enter a public HTTPS MCP URL without credentials or a fragment.', 'invalid_request');
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.hash) throw new Error('invalid');
    } catch {
      throw new ExtensionError('Enter a public HTTPS MCP URL without credentials or a fragment.', 'invalid_request');
    }
  } else {
    throw new ExtensionError('Type is required.', 'invalid_request');
  }
  const normalized: McpServerConfig = {
    type: config.type,
    auth: config.auth ?? 'none',
    availability: config.availability ?? 'computer',
  };
  if (config.type === 'local') {
    normalized.command = config.command?.trim();
    normalized.args = config.args ?? [];
    if (config.env && Object.keys(config.env).length > 0) normalized.env = config.env;
  } else {
    normalized.url = config.url?.trim();
    if (config.headers && Object.keys(config.headers).length > 0) normalized.headers = config.headers;
  }
  if (typeof config.timeout === 'number' && Number.isFinite(config.timeout) && config.timeout > 0) normalized.timeout = config.timeout;
  if (config.package) normalized.package = config.package;
  if (config.endpoint) normalized.endpoint = config.endpoint;
  return normalized;
}

function appendMcpServer(db: DatabaseSync, params: Record<string, unknown>): ExtensionItem {
  const name = String(params.name ?? '').trim();
  const rawName = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'server';
  if (findItem(db, undefined, rawName)) throw new ExtensionError('Name in use.', 'already_exists');
  return createMcpItem(db, rawName, name, validateMcpConfig(name, params.config as McpServerConfig | undefined));
}

function createMcpItem(db: DatabaseSync, rawName: string, displayName: string, config: McpServerConfig): ExtensionItem {
  const item: ExtensionItem = {
    id: `mcp-${rawName}`,
    type: 'mcp',
    name: displayName,
    rawName,
    description: 'External tools and data for agents.',
    installed: true,
    enabled: true,
    source: 'user',
    mcp: {
      config,
      status: config.type === 'local' ? 'connected' : config.auth === 'oauth' ? 'needs-auth' : 'connected',
      source: 'user',
      configurationEditable: true,
    },
  };
  writeItem(db, item);
  return item;
}

function updateMcpServer(db: DatabaseSync, params: Record<string, unknown>): ExtensionItem {
  const oldName = String(params.old_name ?? params.oldName ?? params.name ?? '').trim();
  const name = String(params.name ?? '').trim();
  const existing = findItem(db, params.id as string | undefined, oldName);
  if (!existing || existing.type !== 'mcp') throw new ExtensionError('This server is no longer in the catalog. Its status updates automatically.', 'not_found');
  if (existing.readOnly || existing.mcp?.source === 'plugin') throw new ExtensionError('This server is read-only.', 'forbidden');
  if (name && name !== existing.name && findItem(db, undefined, name)) throw new ExtensionError('Name in use.', 'already_exists');
  const nextName = name || existing.name;
  const config = validateMcpConfig(nextName, (params.config as McpServerConfig | undefined) ?? existing.mcp?.config);
  const updated: ExtensionItem = {
    ...existing,
    name: nextName,
    mcp: existing.mcp ? { ...existing.mcp, config } : existing.mcp,
  };
  writeItem(db, updated);
  return updated;
}

export function registerCommands(registry: CommandRegistry, deps: Dependencies): void {
  const { db, broadcast } = deps;
  seedIfEmpty(db);

  const notify = (event: string, payload: Record<string, unknown> = {}): void => {
    broadcast({ type: event, ...payload });
  };

  const listAll = (params: Record<string, unknown> = {}): ExtensionItem[] => {
    let items = readAll(db);
    const type = typeof params.type === 'string' ? params.type : undefined;
    if (type) items = items.filter((item) => item.type === type);
    if (params.installed === true) items = items.filter((item) => item.installed);
    if (typeof params.surface === 'string') {
      if (params.surface === 'installed') items = items.filter((item) => item.installed);
      if (params.surface === 'organization') items = items.filter((item) => item.managed);
    }
    return items;
  };

  registry.register(EXTENSION_COMMANDS.extensionsList, (params) => ({ items: listAll(params) }));

  registry.register(EXTENSION_COMMANDS.extensionsInstall, (params) => {
    const item = requireItem(db, params.id as string | undefined, (params.name ?? params.rawName) as string | undefined);
    if (item.installed) return { item };
    const updated: ExtensionItem = {
      ...item,
      installed: true,
      enabled: params.enabled !== false,
      mcp: item.mcp
        ? { ...item.mcp, status: item.mcp.status === 'disabled' ? (item.mcp.config.auth === 'oauth' ? 'needs-auth' : 'connected') : item.mcp.status }
        : undefined,
      connector: item.connector
        ? { ...item.connector, status: item.connector.status === 'not_configured' ? 'not_connected' : item.connector.status }
        : undefined,
    };
    writeItem(db, updated);
    notify('extensions_changed', { item: updated });
    return { item: updated };
  });

  registry.register(EXTENSION_COMMANDS.extensionsUninstall, (params) => {
    const item = requireItem(db, params.id as string | undefined, (params.name ?? params.rawName) as string | undefined);
    if (item.readOnly || item.type === 'skill') throw new ExtensionError('This item cannot be removed.', 'forbidden');
    const updated: ExtensionItem = {
      ...item,
      installed: false,
      enabled: false,
      mcp: item.mcp ? { ...item.mcp, status: 'disabled' } : undefined,
    };
    writeItem(db, updated);
    notify('extensions_changed', { item: updated });
    return { item: updated };
  });

  registry.register(EXTENSION_COMMANDS.extensionsSetEnabled, (params) => {
    const item = requireItem(db, params.id as string | undefined, (params.name ?? params.rawName) as string | undefined);
    const enabled = params.enabled !== false;
    if (!item.installed) throw new ExtensionError('This item is not installed.', 'not_found');
    const updated: ExtensionItem = {
      ...item,
      enabled,
      mcp: item.mcp ? { ...item.mcp, status: enabled ? (item.mcp.status === 'disabled' || item.mcp.status === 'failed' ? 'connected' : item.mcp.status) : 'disabled' } : undefined,
    };
    writeItem(db, updated);
    notify('extensions_changed', { item: updated });
    return { item: updated };
  });

  registry.register(EXTENSION_COMMANDS.mcpListServers, () => ({ servers: listAll({ type: 'mcp' }) }));

  const saveServer = (params: Record<string, unknown>) => {
    const oldName = params.old_name ?? params.oldName;
    const existing = findItem(db, params.id as string | undefined, (oldName ?? params.name) as string | undefined);
    const item = existing && existing.type === 'mcp' ? updateMcpServer(db, { ...params, old_name: existing.rawName }) : appendMcpServer(db, params);
    notify('mcp_status', { event: 'server_saved', server: item });
    broadcast({ type: 'mcp_server_changed', server: item });
    return { server: item, item };
  };

  registry.register(EXTENSION_COMMANDS.mcpSaveServer, saveServer);
  registry.register('add_mcp_config_server', (params) => {
    const item = appendMcpServer(db, params);
    notify('mcp_status', { event: 'server_added', server: item });
    return { server: item, item };
  });
  registry.register('update_mcp_config_server', (params) => {
    const item = updateMcpServer(db, params);
    notify('mcp_status', { event: 'server_updated', server: item });
    return { server: item, item };
  });
  registry.register('list_mcp_config_servers', () => ({ servers: listAll({ type: 'mcp' }) }));

  const removeServer = (params: Record<string, unknown>) => {
    const item = requireItem(db, params.id as string | undefined, (params.name ?? params.rawName) as string | undefined);
    if (item.type !== 'mcp') throw new ExtensionError('Extension not found.', 'not_found');
    if (item.readOnly || item.mcp?.source === 'plugin' || item.mcp?.source === 'connector') {
      throw new ExtensionError('This server cannot be removed.', 'forbidden');
    }
    deleteItem(db, item.id);
    notify('mcp_status', { event: 'server_removed', name: item.rawName });
    notify('extensions_changed', { removedId: item.id });
    return { ok: true, name: item.rawName };
  };
  registry.register(EXTENSION_COMMANDS.mcpRemoveServer, removeServer);
  registry.register('remove_mcp_config_server', removeServer);

  const setServersEnabled = (params: Record<string, unknown>, enabled: boolean) => {
    const names = Array.isArray(params.names)
      ? (params.names as string[])
      : typeof params.name === 'string'
        ? [params.name]
        : typeof params.id === 'string'
          ? [params.id]
          : [];
    const updated: ExtensionItem[] = [];
    for (const name of names) {
      const item = findItem(db, name, name);
      if (!item || item.type !== 'mcp') continue;
      const next: ExtensionItem = {
        ...item,
        enabled,
        mcp: item.mcp
          ? { ...item.mcp, status: enabled ? (item.mcp.status === 'disabled' ? (item.mcp.config.auth === 'oauth' ? 'needs-auth' : 'connected') : item.mcp.status) : 'disabled' }
          : undefined,
      };
      writeItem(db, next);
      updated.push(next);
    }
    notify('mcp_status', { event: enabled ? 'servers_enabled' : 'servers_disabled', names });
    return { servers: updated, ok: true };
  };
  const enableServers = (params: Record<string, unknown>) => setServersEnabled(params, true);
  const disableServers = (params: Record<string, unknown>) => setServersEnabled(params, false);
  registry.register(EXTENSION_COMMANDS.mcpSetServersEnabled, (params) => setServersEnabled(params, params.enabled !== false));
  registry.register('enable_mcp_config_servers', enableServers);
  registry.register('disable_mcp_config_servers', disableServers);

  registry.register('refresh_mcp_status', () => {
    const servers = listAll({ type: 'mcp' });
    notify('mcp_status', { event: 'refreshed', servers });
    return { servers };
  });

  registry.register('check_mcp_reauth', (params) => {
    const item = requireItem(db, undefined, (params.name ?? params.serverName) as string | undefined);
    return { server: item, reauthRequired: item.mcp?.status === 'needs-auth' };
  });

  registry.register(EXTENSION_COMMANDS.subscribeMcpStatus, (_params, ctx) => {
    ctx.send({ type: 'mcp_status', event: 'subscribed', servers: listAll({ type: 'mcp' }) });
    return { subscribed: true };
  });
  registry.register(EXTENSION_COMMANDS.unsubscribeMcpStatus, () => ({ subscribed: false }));

  registry.register(EXTENSION_COMMANDS.connectorsList, () => {
    const items = listAll();
    return {
      connectors: items.filter((item) => item.type === 'connector'),
      plugins: items.filter((item) => item.type === 'connector' && item.connector?.source === 'github'),
    };
  });
  registry.register('list_connector_plugins', (_params, ctx) => {
    const items = listAll();
    const connectors = items.filter((item) => item.type === 'connector');
    ctx.send({ type: 'connector_plugins', plugins: connectors.map((item) => ({ connectorName: item.connector?.connectorName ?? item.rawName, plugin: item })) });
    return { connectors, plugins: connectors };
  });

  const setConnectorStatus = (params: Record<string, unknown>, status: ConnectorStatus): ExtensionItem => {
    const item = requireItem(db, (params.id ?? params.connectorName) as string | undefined, (params.name ?? params.connectorName) as string | undefined);
    if (item.type !== 'connector' || !item.connector) throw new ExtensionError('Connector not found.', 'connector_not_found');
    if (status === 'connected' && item.connector.status === 'needs_attention') {
      const updated: ExtensionItem = {
        ...item,
        enabled: true,
        connector: { ...item.connector, status: 'connected', error: undefined },
      };
      writeItem(db, updated);
      notify('connector_status', { connector: updated });
      return updated;
    }
    const updated: ExtensionItem = {
      ...item,
      enabled: status === 'connected' ? true : item.enabled,
      connector: { ...item.connector, status, error: status === 'needs_attention' ? 'Connection needs attention' : undefined },
    };
    writeItem(db, updated);
    notify('connector_status', { connector: updated });
    return updated;
  };
  const connectConnector = (params: Record<string, unknown>) => ({ connector: setConnectorStatus(params, 'connected') });
  const disconnectConnector = (params: Record<string, unknown>) => ({ connector: setConnectorStatus(params, 'not_connected') });
  registry.register(EXTENSION_COMMANDS.connectorsConnect, connectConnector);
  registry.register(EXTENSION_COMMANDS.connectorsDisconnect, disconnectConnector);
  registry.register('connect_connector', connectConnector);
  registry.register('disconnect_connector', disconnectConnector);

  registry.register(EXTENSION_COMMANDS.skillsList, () => ({ skills: listAll({ type: 'skill' }) }));
  registry.register('list_skills', () => ({ skills: listAll({ type: 'skill' }) }));
  registry.register('list_global_skills', () => ({ skills: listAll({ type: 'skill' }) }));

  const setSkillEnabled = (params: Record<string, unknown>, enabled: boolean) => {
    const item = requireItem(db, params.id as string | undefined, (params.name ?? params.rawName) as string | undefined);
    if (item.type !== 'skill') throw new ExtensionError('Skill not found.', 'not_found');
    const updated: ExtensionItem = { ...item, installed: true, enabled };
    writeItem(db, updated);
    notify('skills_changed', { skill: updated });
    return { skill: updated, item: updated };
  };
  registry.register(EXTENSION_COMMANDS.skillsSetEnabled, (params) => setSkillEnabled(params, params.enabled !== false && params.disabled !== true));
  registry.register('set_skill_disabled', (params) => setSkillEnabled(params, params.disabled === false));

  const deleteSkill = (params: Record<string, unknown>) => {
    const item = requireItem(db, params.id as string | undefined, (params.name ?? params.rawName) as string | undefined);
    if (item.type !== 'skill') throw new ExtensionError('Skill not found.', 'not_found');
    if (item.skill?.builtIn) throw new ExtensionError('Built-in skills cannot be removed.', 'forbidden');
    deleteItem(db, item.id);
    notify('skills_changed', { removedId: item.id });
    return { ok: true, name: item.rawName };
  };
  registry.register(EXTENSION_COMMANDS.skillsDelete, deleteSkill);
  registry.register('delete_personal_skill', deleteSkill);

  registry.register(EXTENSION_COMMANDS.pluginsList, () => ({ plugins: listAll({ type: 'plugin' }) }));
  registry.register('list_plugins', () => ({ plugins: listAll({ type: 'plugin' }) }));

  const installPlugin = (params: Record<string, unknown>) => {
    const source = String(params.source ?? params.name ?? params.id ?? '').trim();
    if (!source) throw new ExtensionError('Use format plugin@marketplace.', 'invalid_request');
    const item = findItem(db, params.id as string | undefined, source);
    const spec = source.includes('@') ? source : `${source}@${params.marketplace_source ?? params.marketplaceSource ?? 'awesome-copilot'}`;
    if (item && item.type === 'plugin') {
      const updated: ExtensionItem = { ...item, installed: true, enabled: true };
      writeItem(db, updated);
      notify('plugins_changed', { plugin: updated });
      return { plugin: updated };
    }
    const [rawName, marketplace = 'awesome-copilot'] = spec.split('@');
    const created: ExtensionItem = {
      id: `plugin-${rawName}`,
      type: 'plugin',
      name: rawName.charAt(0).toUpperCase() + rawName.slice(1),
      rawName: spec,
      description: `Installed from ${marketplace}.`,
      version: '0.1.0',
      installed: true,
      enabled: true,
      source: marketplace,
      secondaryLabel: `Marketplace: ${marketplace}`,
      installer: { source: spec, marketplaceSource: String(params.marketplace_source ?? params.marketplaceSource ?? `github/${marketplace}`) },
      plugin: { marketplace, verified: false, managementAllowed: true, uninstallAllowed: true, skills: [], agents: [], mcpServers: [], hooks: [] },
    };
    writeItem(db, created);
    notify('plugins_changed', { plugin: created });
    return { plugin: created };
  };
  registry.register(EXTENSION_COMMANDS.pluginsInstall, installPlugin);
  registry.register('install_plugin', installPlugin);

  const uninstallPlugin = (params: Record<string, unknown>) => {
    const item = requireItem(db, params.id as string | undefined, (params.name ?? params.source) as string | undefined);
    if (item.type !== 'plugin') throw new ExtensionError('Plugin not found.', 'not_found');
    if (item.plugin?.uninstallAllowed === false) throw new ExtensionError('This plugin cannot be removed.', 'forbidden');
    const updated: ExtensionItem = { ...item, installed: false, enabled: false };
    writeItem(db, updated);
    notify('plugins_changed', { plugin: updated });
    return { plugin: updated };
  };
  registry.register(EXTENSION_COMMANDS.pluginsUninstall, uninstallPlugin);
  registry.register('uninstall_plugin', uninstallPlugin);

  const setPluginsEnabled = (params: Record<string, unknown>, enabled: boolean) => {
    const names = Array.isArray(params.names)
      ? (params.names as string[])
      : typeof params.name === 'string'
        ? [params.name]
        : typeof params.id === 'string'
          ? [params.id]
          : [];
    const updated: ExtensionItem[] = [];
    for (const name of names) {
      const item = findItem(db, name, name);
      if (!item || item.type !== 'plugin' || !item.installed) continue;
      if (item.plugin?.toggleDisabled || item.plugin?.managementAllowed === false) continue;
      const next: ExtensionItem = { ...item, enabled };
      writeItem(db, next);
      updated.push(next);
    }
    notify('plugins_changed', { plugins: updated });
    return { plugins: updated };
  };
  const enablePlugins = (params: Record<string, unknown>) => setPluginsEnabled(params, true);
  const disablePlugins = (params: Record<string, unknown>) => setPluginsEnabled(params, false);
  registry.register(EXTENSION_COMMANDS.pluginsSetEnabled, (params) => setPluginsEnabled(params, params.enabled !== false));
  registry.register('enable_plugins', enablePlugins);
  registry.register('disable_plugins', disablePlugins);
  registry.register('update_plugin', (params) => {
    const item = requireItem(db, params.id as string | undefined, params.name as string | undefined);
    if (item.type !== 'plugin') throw new ExtensionError('Plugin not found.', 'not_found');
    const updated: ExtensionItem = { ...item, plugin: item.plugin ? { ...item.plugin, updateAvailable: false } : item.plugin };
    writeItem(db, updated);
    notify('plugins_changed', { plugin: updated });
    return { plugin: updated };
  });
  registry.register('update_all_plugins', () => {
    const plugins = listAll({ type: 'plugin' }).map((item) =>
      item.plugin?.updateAvailable ? { ...item, plugin: { ...item.plugin, updateAvailable: false } } : item,
    );
    for (const item of plugins) if (item.installed) writeItem(db, item);
    notify('plugins_changed', { plugins });
    return { plugins };
  });

  registry.register(EXTENSION_COMMANDS.marketplacesList, () => ({ marketplaces: readMarketplaces(db) }));
  registry.register('list_plugin_marketplaces', () => ({ marketplaces: readMarketplaces(db) }));
  registry.register(EXTENSION_COMMANDS.marketplacesAdd, (params) => {
    const source = String(params.source ?? '').trim();
    if (!source) throw new ExtensionError('Couldn’t add marketplace. Marketplace source is required.', 'invalid_request');
    const marketplaces = readMarketplaces(db);
    const name = String(params.name ?? source.replace(/^github\//, '').replace(/[#/].*$/, '')).toLowerCase();
    if (marketplaces.some((entry) => entry.source === source || entry.name === name)) {
      throw new ExtensionError('Couldn’t add marketplace. Marketplace source is required.', 'already_exists');
    }
    const created: PluginMarketplace = { name, source, available: true, pluginCount: 0 };
    marketplaces.push(created);
    writeMarketplaces(db, marketplaces);
    notify('marketplaces_changed', { marketplaces });
    return { marketplace: created, marketplaces };
  });
  registry.register('add_plugin_marketplace', (params) => {
    const source = String(params.source ?? '').trim();
    if (!source) throw new ExtensionError('Couldn’t add marketplace. Marketplace source is required.', 'invalid_request');
    const marketplaces = readMarketplaces(db);
    const name = String(params.name ?? source.replace(/^github\//, '').replace(/[#/].*$/, '')).toLowerCase();
    if (!marketplaces.some((entry) => entry.source === source || entry.name === name)) {
      marketplaces.push({ name, source, available: true, pluginCount: 0 });
      writeMarketplaces(db, marketplaces);
    }
    notify('marketplaces_changed', { marketplaces });
    return { marketplaces };
  });
  registry.register(EXTENSION_COMMANDS.marketplacesRemove, (params) => {
    const name = String(params.name ?? '').trim();
    const marketplaces = readMarketplaces(db);
    const target = marketplaces.find((entry) => entry.name === name);
    if (!target) throw new ExtensionError('Marketplace not found.', 'not_found');
    if (target.managed || target.team || target.isDefault) throw new ExtensionError('This marketplace cannot be removed.', 'forbidden');
    const next = marketplaces.filter((entry) => entry.name !== name);
    writeMarketplaces(db, next);
    notify('marketplaces_changed', { marketplaces: next });
    return { marketplaces: next };
  });
  registry.register('remove_plugin_marketplace', (params) => {
    const name = String(params.name ?? '').trim();
    const marketplaces = readMarketplaces(db).filter((entry) => entry.name !== name);
    writeMarketplaces(db, marketplaces);
    notify('marketplaces_changed', { marketplaces });
    return { marketplaces };
  });
  registry.register('authenticate_plugin_marketplace', (params) => {
    const name = String(params.name ?? '').trim();
    const marketplaces = readMarketplaces(db);
    const target = marketplaces.find((entry) => entry.name === name);
    if (!target) throw new ExtensionError('Marketplace not found.', 'not_found');
    target.available = true;
    writeMarketplaces(db, marketplaces);
    return { marketplace: target };
  });
  registry.register(EXTENSION_COMMANDS.marketplacesBrowse, (params) => {
    const name = String(params.name ?? '').trim();
    const marketplaces = readMarketplaces(db);
    const marketplace = marketplaces.find((entry) => entry.name === name);
    if (!marketplace) throw new ExtensionError('Marketplace not found.', 'not_found');
    if (!marketplace.available) throw new ExtensionError('Sign in to access this marketplace and load its plugins.', 'authorization_required');
    const plugins = listAll({ type: 'plugin' }).filter((item) => item.plugin?.marketplace === name);
    return { marketplace, plugins };
  });
  registry.register('browse_plugin_marketplace', (params) => {
    const name = String(params.name ?? '').trim();
    const marketplace = readMarketplaces(db).find((entry) => entry.name === name);
    if (!marketplace) throw new ExtensionError('Marketplace not found.', 'not_found');
    const plugins = listAll({ type: 'plugin' }).filter((item) => item.plugin?.marketplace === name);
    return { marketplace, plugins };
  });

  registry.register('list_agent_extensions', () => ({ extensions: listAll({ type: 'agent-extension' }) }));
  registry.register('set_agent_extension_enabled', (params) => {
    const item = requireItem(db, params.extension_id as string | undefined, (params.name ?? params.rawName) as string | undefined);
    if (item.type !== 'agent-extension') throw new ExtensionError('Extension not found.', 'not_found');
    const updated: ExtensionItem = { ...item, enabled: params.enabled !== false };
    writeItem(db, updated);
    notify('extensions_changed', { item: updated });
    return { extension: updated };
  });

  registry.register('list_canvas_catalog', () => ({ canvases: listAll({ type: 'canvas' }) }));

  registry.register('get_plugin_artwork', (params) => {
    const item = findItem(db, params.id as string | undefined, params.name as string | undefined);
    return { artwork: item?.icon ? { src: item.icon, treatment: item.iconTreatment ?? 'contained' } : null };
  });
}

export default registerCommands;

import type { DatabaseSync } from 'node:sqlite';
import {
  RpcError,
  EXTENSIONS_EVENT_NAMES,
  EXTENSIONS_RPC,
  isExtensionKind,
  type ConnectorConnectResult,
  type ConnectorDisconnectResult,
  type ConnectorRecord,
  type ConnectorStatus,
  type ConnectorsListResult,
  type ExtensionConfig,
  type ExtensionGetResult,
  type ExtensionInstallResult,
  type ExtensionKind,
  type ExtensionRecord,
  type ExtensionsListResult,
  type ExtensionSetEnabledResult,
  type ExtensionUninstallResult,
  type ExtensionUpdateConfigResult,
  type McpListServersResult,
  type McpRemoveServerResult,
  type McpSaveServerResult,
  type McpServerRecord,
  type McpTransport,
  type SkillRecord,
  type SkillScope,
  type SkillsListResult,
} from '@copilot-rebuild/shared';
import type { CommandContext, CommandRegistry } from '../registry';
import { parseJson } from '../db';

export interface ExtensionsCommandDeps {
  db: DatabaseSync;
}

interface ExtensionRow {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  publisher: string | null;
  kind: string;
  installed: number;
  enabled: number;
  config: string | null;
}

interface SeedEntry {
  slug: string;
  name: string;
  description: string;
  publisher: string;
  kind: ExtensionKind;
  installed: boolean;
  enabled: boolean;
  config: ExtensionConfig;
}

const SEED_ENTRIES: SeedEntry[] = [
  {
    slug: 'canvas-extensions',
    name: 'Canvas Extensions',
    description: 'Interactive surfaces for focused workflows.',
    publisher: 'GitHub',
    kind: 'extension',
    installed: true,
    enabled: true,
    config: { version: '1.4.0', category: 'Canvas', tags: ['canvas', 'interactive'], homepage: 'https://github.com/github/copilot-extensions' },
  },
  {
    slug: 'gist-sharing',
    name: 'Gist Sharing',
    description: 'Share generated canvases and extensions through GitHub Gists.',
    publisher: 'GitHub',
    kind: 'extension',
    installed: true,
    enabled: true,
    config: { version: '1.1.0', category: 'Sharing', tags: ['gist', 'share'], homepage: 'https://github.com/github/copilot-extensions' },
  },
  {
    slug: 'marketplace-browser',
    name: 'Marketplace Browser',
    description: 'Install packaged capabilities from your marketplaces.',
    publisher: 'GitHub',
    kind: 'extension',
    installed: true,
    enabled: false,
    config: { version: '0.9.2', category: 'Catalog', tags: ['marketplace', 'plugins'] },
  },
  {
    slug: 'skill-import',
    name: 'Skill Import',
    description: 'Install skills from a folder, ZIP archive, or GitHub URL.',
    publisher: 'GitHub',
    kind: 'extension',
    installed: false,
    enabled: true,
    config: { version: '1.0.0', category: 'Skills', tags: ['skills', 'import'] },
  },
  {
    slug: 'canvas-budget-guard',
    name: 'Canvas Budget Guard',
    description: 'Monitor canvas extension memory and CPU usage.',
    publisher: 'GitHub',
    kind: 'extension',
    installed: false,
    enabled: true,
    config: { version: '1.0.3', category: 'Canvas', tags: ['canvas', 'performance'] },
  },
  {
    slug: 'org-catalog',
    name: 'Organization Catalog',
    description: 'Browse plugins and MCP servers provided by your organization.',
    publisher: 'GitHub',
    kind: 'extension',
    installed: false,
    enabled: true,
    config: { version: '1.2.1', category: 'Catalog', tags: ['organization', 'catalog'] },
  },
  {
    slug: 'github',
    name: 'GitHub MCP Server',
    description: 'Manage repositories, issues, and pull requests from Copilot.',
    publisher: 'GitHub',
    kind: 'mcp',
    installed: true,
    enabled: true,
    config: {
      transport: 'http',
      url: 'https://api.githubcopilot.com/mcp/',
      toolCount: 28,
      category: 'Developer tools',
      tags: ['github', 'pull requests', 'issues'],
    },
  },
  {
    slug: 'playwright',
    name: 'Playwright',
    description: 'Test and automate web apps in browsers.',
    publisher: 'Microsoft',
    kind: 'mcp',
    installed: true,
    enabled: true,
    config: {
      transport: 'stdio',
      command: 'npx',
      args: ['-y', '@playwright/mcp@latest'],
      toolCount: 12,
      category: 'Browser',
      tags: ['navigate', 'browser'],
    },
  },
  {
    slug: 'figma',
    name: 'Figma',
    description: 'Inspect and implement Figma designs faster.',
    publisher: 'Figma',
    kind: 'mcp',
    installed: true,
    enabled: true,
    config: {
      transport: 'http',
      url: 'https://mcp.figma.com/mcp',
      toolCount: 9,
      category: 'Design',
      tags: ['context', 'interfaces'],
    },
  },
  {
    slug: 'azure-devops',
    name: 'Azure DevOps',
    description: 'Manage Azure DevOps repositories, work items, and pipelines from Copilot.',
    publisher: 'Microsoft',
    kind: 'mcp',
    installed: true,
    enabled: false,
    config: {
      transport: 'stdio',
      command: 'npx',
      args: ['-y', '@azure-devops/mcp'],
      toolCount: 21,
      category: 'Developer tools',
      tags: ['azure', 'pipelines'],
    },
  },
  {
    slug: 'context7',
    name: 'Context7',
    description: 'Pull up-to-date library documentation and code examples.',
    publisher: 'Upstash',
    kind: 'mcp',
    installed: true,
    enabled: false,
    config: {
      transport: 'http',
      url: 'https://mcp.context7.com/mcp',
      toolCount: 6,
      category: 'Documentation',
      tags: ['docs', 'libraries'],
    },
  },
  {
    slug: 'code-review',
    name: 'Code Review',
    description: 'Review changed files for bugs, security issues, and missing tests.',
    publisher: 'GitHub',
    kind: 'skill',
    installed: true,
    enabled: true,
    config: { scope: 'builtin', version: '1.2.0', slashCommand: 'review', argumentHint: '[path]', tags: ['review', 'security'] },
  },
  {
    slug: 'git-commit',
    name: 'Git Commit',
    description: 'Draft and create a commit from staged changes.',
    publisher: 'GitHub',
    kind: 'skill',
    installed: true,
    enabled: true,
    config: { scope: 'builtin', version: '1.0.0', slashCommand: 'commit', argumentHint: '[-m message]', tags: ['git'] },
  },
  {
    slug: 'pull-request-description',
    name: 'Pull Request Description',
    description: 'Summarize the branch and write a clear pull request description.',
    publisher: 'GitHub',
    kind: 'skill',
    installed: true,
    enabled: true,
    config: { scope: 'builtin', version: '1.1.0', slashCommand: 'pr', argumentHint: '[base-branch]', tags: ['pull requests'] },
  },
  {
    slug: 'docs-writer',
    name: 'Docs Writer',
    description: 'Update README and subsystem docs to match code changes.',
    publisher: 'GitHub',
    kind: 'skill',
    installed: true,
    enabled: true,
    config: { scope: 'user', version: '0.4.0', slashCommand: 'docs', argumentHint: '[scope]', source: 'github' },
  },
  {
    slug: 'skill-creator',
    name: 'Skill Creator',
    description: 'Scaffold a new SKILL.md and folder structure for a custom skill.',
    publisher: 'GitHub',
    kind: 'skill',
    installed: true,
    enabled: false,
    config: { scope: 'builtin', version: '1.0.0', slashCommand: 'create-skill', argumentHint: '<name>', source: 'github' },
  },
  {
    slug: 'github-account',
    name: 'GitHub',
    description: 'Access repositories, issues, and pull requests.',
    publisher: 'GitHub',
    kind: 'connector',
    installed: true,
    enabled: true,
    config: {
      category: 'Developer tools',
      scopes: ['repo', 'read:user'],
      account: 'octocat',
      connectionStatus: 'connected',
      connectedAt: '2026-01-15T09:30:00.000Z',
    },
  },
  {
    slug: 'slack',
    name: 'Slack',
    description: 'Send messages and read channels in your workspace.',
    publisher: 'Salesforce',
    kind: 'connector',
    installed: false,
    enabled: true,
    config: { category: 'Communication', scopes: ['channels:read', 'chat:write'] },
  },
  {
    slug: 'notion',
    name: 'Notion',
    description: 'Search pages and databases in your Notion workspace.',
    publisher: 'Notion Labs',
    kind: 'connector',
    installed: false,
    enabled: true,
    config: { category: 'Knowledge', scopes: ['read_content', 'search'] },
  },
  {
    slug: 'linear',
    name: 'Linear',
    description: 'Create and triage issues in Linear.',
    publisher: 'Linear',
    kind: 'connector',
    installed: false,
    enabled: true,
    config: { category: 'Developer tools', scopes: ['read', 'write'], connectionStatus: 'authorization_required' },
  },
  {
    slug: 'google-drive',
    name: 'Google Drive',
    description: 'Read documents and spreadsheets from Google Drive.',
    publisher: 'Google',
    kind: 'connector',
    installed: false,
    enabled: true,
    config: { category: 'Knowledge', scopes: ['drive.readonly'] },
  },
  {
    slug: 'azure',
    name: 'Azure',
    description: 'Plan, deploy, troubleshoot, and manage Azure resources with skills and MCP tools.',
    publisher: 'Microsoft',
    kind: 'plugin',
    installed: false,
    enabled: true,
    config: {
      version: '1.0.0',
      category: 'Cloud',
      source: 'azure@awesome-copilot',
      marketplaceSource: 'github/awesome-copilot',
      sourceUrl: 'https://github.com/microsoft/azure-skills',
      tags: ['azure', 'cloud'],
    },
  },
  {
    slug: 'workiq',
    name: 'WorkIQ',
    description: 'Find answers across Microsoft 365 emails, meetings, documents, and Teams messages.',
    publisher: 'Microsoft',
    kind: 'plugin',
    installed: false,
    enabled: true,
    config: {
      version: '1.2.0',
      category: 'Productivity',
      source: 'workiq@copilot-plugins',
      marketplaceSource: 'github/copilot-plugins',
      sourceUrl: 'https://github.com/microsoft/work-iq',
      tags: ['microsoft 365', 'search'],
    },
  },
  {
    slug: 'awesome-copilot',
    name: 'Awesome Copilot',
    description: 'A curated collection of custom agents, instructions, and skills for Copilot.',
    publisher: 'GitHub',
    kind: 'plugin',
    installed: true,
    enabled: true,
    config: {
      version: '2.1.0',
      category: 'Developer tools',
      source: 'awesome-copilot@awesome-copilot',
      marketplaceSource: 'github/awesome-copilot',
      sourceUrl: 'https://github.com/github/awesome-copilot',
      tags: ['agents', 'skills'],
    },
  },
  {
    slug: 'black-duck-security',
    name: 'Black Duck Security Scanner',
    description: 'AI-powered security scanning for vulnerability detection.',
    publisher: 'Black Duck',
    kind: 'plugin',
    installed: false,
    enabled: true,
    config: {
      version: '1.0.1',
      category: 'Security',
      source: 'black-duck-security@copilot-plugins',
      marketplaceSource: 'github/copilot-plugins',
      sourceUrl: 'https://github.com/blackduck-inc/security-scan-plugin',
      tags: ['security', 'vulnerabilities'],
    },
  },
];

const ID_PREFIX: Record<ExtensionKind, string> = {
  extension: 'ext',
  mcp: 'mcp',
  skill: 'skill',
  connector: 'conn',
  plugin: 'plugin',
};

const MCP_TRANSPORTS: readonly McpTransport[] = ['stdio', 'http', 'sse'];
const SKILL_SCOPES: readonly SkillScope[] = ['builtin', 'user', 'project', 'plugin'];
const CONNECTOR_STATUSES: readonly ConnectorStatus[] = ['connected', 'disconnected', 'authorization_required', 'pending'];

function seedExtensions(db: DatabaseSync): void {
  const existing = db.prepare('SELECT COUNT(*) AS count FROM extensions').get() as { count: number };
  if (existing.count > 0) return;
  const insert = db.prepare(
    'INSERT INTO extensions (id, slug, name, description, publisher, kind, installed, enabled, config) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  );
  for (const entry of SEED_ENTRIES) {
    insert.run(
      `${ID_PREFIX[entry.kind]}-${entry.slug}`,
      entry.slug,
      entry.name,
      entry.description,
      entry.publisher,
      entry.kind,
      entry.installed ? 1 : 0,
      entry.enabled ? 1 : 0,
      JSON.stringify(entry.config),
    );
  }
}

function readConfig(row: ExtensionRow): ExtensionConfig {
  const parsed = parseJson<Record<string, unknown>>(row.config, {});
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as ExtensionConfig) : {};
}

function toExtensionRecord(row: ExtensionRow): ExtensionRecord {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description ?? '',
    publisher: row.publisher ?? '',
    kind: row.kind as ExtensionKind,
    installed: row.installed === 1,
    enabled: row.enabled === 1,
    config: readConfig(row),
  };
}

function resolveTransport(explicit: unknown, command: string | undefined, url: string | undefined): McpTransport {
  if (typeof explicit === 'string' && (MCP_TRANSPORTS as readonly string[]).includes(explicit)) {
    return explicit as McpTransport;
  }
  if (url) return url.endsWith('/sse') ? 'sse' : 'http';
  return 'stdio';
}

function toMcpServer(row: ExtensionRow): McpServerRecord {
  const config = readConfig(row);
  const command = typeof config.command === 'string' && config.command.length > 0 ? config.command : undefined;
  const url = typeof config.url === 'string' && config.url.length > 0 ? config.url : undefined;
  const args = Array.isArray(config.args) ? config.args.filter((value): value is string => typeof value === 'string') : undefined;
  const toolCount = typeof config.toolCount === 'number' ? config.toolCount : undefined;
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description ?? '',
    publisher: row.publisher ?? '',
    transport: resolveTransport(config.transport, command, url),
    command,
    args,
    url,
    enabled: row.enabled === 1,
    toolCount,
    config,
  };
}

function deriveConnectorStatus(row: ExtensionRow, config: ExtensionConfig): ConnectorStatus {
  const configured = config.connectionStatus;
  if (typeof configured === 'string' && (CONNECTOR_STATUSES as readonly string[]).includes(configured)) {
    return configured as ConnectorStatus;
  }
  return row.installed === 1 ? 'connected' : 'disconnected';
}

function toConnectorRecord(row: ExtensionRow): ConnectorRecord {
  const config = readConfig(row);
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description ?? '',
    publisher: row.publisher ?? '',
    category: typeof config.category === 'string' ? config.category : 'General',
    status: deriveConnectorStatus(row, config),
    scopes: Array.isArray(config.scopes) ? config.scopes.filter((value): value is string => typeof value === 'string') : [],
    account: typeof config.account === 'string' ? config.account : undefined,
    connectedAt: typeof config.connectedAt === 'string' ? config.connectedAt : undefined,
    enabled: row.enabled === 1,
    config,
  };
}

function toSkillRecord(row: ExtensionRow): SkillRecord {
  const config = readConfig(row);
  const scope = typeof config.scope === 'string' && (SKILL_SCOPES as readonly string[]).includes(config.scope) ? (config.scope as SkillScope) : 'builtin';
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description ?? '',
    publisher: row.publisher ?? '',
    scope,
    version: typeof config.version === 'string' ? config.version : undefined,
    slashCommand: typeof config.slashCommand === 'string' ? config.slashCommand : undefined,
    argumentHint: typeof config.argumentHint === 'string' ? config.argumentHint : undefined,
    enabled: row.enabled === 1,
    config,
  };
}

function requireSlug(params: unknown): string {
  const slug = (params as { slug?: unknown } | null | undefined)?.slug;
  if (typeof slug !== 'string' || slug.trim().length === 0) {
    throw new RpcError('BAD_REQUEST', 'Extension slug is required');
  }
  return slug.trim();
}

function requireTargetId(params: unknown, label: string): string {
  const id = (params as { id?: unknown } | null | undefined)?.id;
  if (typeof id !== 'string' || id.trim().length === 0) {
    throw new RpcError('BAD_REQUEST', `${label} id is required`);
  }
  return id.trim();
}

function findRowBySlug(db: DatabaseSync, slug: string): ExtensionRow | undefined {
  return db.prepare('SELECT * FROM extensions WHERE slug = ?').get(slug) as ExtensionRow | undefined;
}

function findRowByKindAndTarget(db: DatabaseSync, kind: ExtensionKind, target: string): ExtensionRow | undefined {
  return db.prepare('SELECT * FROM extensions WHERE kind = ? AND (id = ? OR slug = ?)').get(kind, target, target) as
    | ExtensionRow
    | undefined;
}

function listRowsByKind(db: DatabaseSync, kind: ExtensionKind): ExtensionRow[] {
  return db.prepare('SELECT * FROM extensions WHERE kind = ? ORDER BY name COLLATE NOCASE ASC').all(kind) as unknown as ExtensionRow[];
}

function slugify(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'server';
}

function uniqueSlug(db: DatabaseSync, kind: ExtensionKind, base: string, excludeId?: string): string {
  const rows = db.prepare('SELECT id, slug FROM extensions WHERE kind = ?').all(kind) as { id: string; slug: string }[];
  const taken = new Set(rows.filter((row) => row.id !== excludeId).map((row) => row.slug));
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

function normalizeOptionalString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function validateUrl(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new RpcError('BAD_REQUEST', 'Server URL must be a valid http:// or https:// URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new RpcError('BAD_REQUEST', 'Server URL must be a valid http:// or https:// URL');
  }
}

function normalizeStringList(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new RpcError('BAD_REQUEST', 'Expected a list of strings');
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map((item) => item.trim());
}

function normalizeHeaders(value: unknown): Record<string, string> | undefined {
  if (value === undefined) return undefined;
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new RpcError('BAD_REQUEST', 'Headers must be an object of string values');
  }
  const headers: Record<string, string> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (typeof raw === 'string' && key.trim().length > 0) headers[key.trim()] = raw;
  }
  return headers;
}

function notifyChanged(ctx: CommandContext, kind: ExtensionKind, slug?: string): void {
  ctx.broadcast(EXTENSIONS_EVENT_NAMES.changed, { kind, slug });
}

function updateConfigJson(db: DatabaseSync, id: string, config: ExtensionConfig): void {
  db.prepare('UPDATE extensions SET config = ? WHERE id = ?').run(JSON.stringify(config), id);
}

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const { db } = deps as ExtensionsCommandDeps;
  seedExtensions(db);

  registry.register(EXTENSIONS_RPC.list, (params: unknown, _ctx: CommandContext): ExtensionsListResult => {
    const requestedKind = (params as { kind?: unknown } | null | undefined)?.kind;
    if (requestedKind !== undefined && !isExtensionKind(requestedKind)) {
      throw new RpcError('BAD_REQUEST', `Unknown extension kind: ${String(requestedKind)}`);
    }
    const rows = requestedKind
      ? listRowsByKind(db, requestedKind)
      : (db.prepare('SELECT * FROM extensions ORDER BY name COLLATE NOCASE ASC').all() as unknown as ExtensionRow[]);
    return { extensions: rows.map(toExtensionRecord) };
  });

  registry.register(EXTENSIONS_RPC.get, (params: unknown): ExtensionGetResult => {
    const slug = requireSlug(params);
    const row = findRowBySlug(db, slug);
    if (!row) throw new RpcError('NOT_FOUND', `Extension not found: ${slug}`);
    return { extension: toExtensionRecord(row) };
  });

  registry.register(EXTENSIONS_RPC.install, (params: unknown, ctx: CommandContext): ExtensionInstallResult => {
    const slug = requireSlug(params);
    const row = findRowBySlug(db, slug);
    if (!row) throw new RpcError('NOT_FOUND', `Extension not found: ${slug}`);
    db.prepare('UPDATE extensions SET installed = 1 WHERE id = ?').run(row.id);
    notifyChanged(ctx, toExtensionRecord(row).kind, slug);
    return { extension: toExtensionRecord(findRowBySlug(db, slug)!) };
  });

  registry.register(EXTENSIONS_RPC.uninstall, (params: unknown, ctx: CommandContext): ExtensionUninstallResult => {
    const slug = requireSlug(params);
    const row = findRowBySlug(db, slug);
    if (!row) throw new RpcError('NOT_FOUND', `Extension not found: ${slug}`);
    db.prepare('UPDATE extensions SET installed = 0 WHERE id = ?').run(row.id);
    notifyChanged(ctx, toExtensionRecord(row).kind, slug);
    return { extension: toExtensionRecord(findRowBySlug(db, slug)!) };
  });

  registry.register(EXTENSIONS_RPC.setEnabled, (params: unknown, ctx: CommandContext): ExtensionSetEnabledResult => {
    const slug = requireSlug(params);
    const enabled = (params as { enabled?: unknown } | null | undefined)?.enabled;
    if (typeof enabled !== 'boolean') throw new RpcError('BAD_REQUEST', 'enabled must be a boolean');
    const row = findRowBySlug(db, slug);
    if (!row) throw new RpcError('NOT_FOUND', `Extension not found: ${slug}`);
    db.prepare('UPDATE extensions SET enabled = ? WHERE id = ?').run(enabled ? 1 : 0, row.id);
    notifyChanged(ctx, toExtensionRecord(row).kind, slug);
    return { extension: toExtensionRecord(findRowBySlug(db, slug)!) };
  });

  registry.register(EXTENSIONS_RPC.updateConfig, (params: unknown, ctx: CommandContext): ExtensionUpdateConfigResult => {
    const slug = requireSlug(params);
    const patch = (params as { config?: unknown } | null | undefined)?.config;
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      throw new RpcError('BAD_REQUEST', 'config must be an object');
    }
    const row = findRowBySlug(db, slug);
    if (!row) throw new RpcError('NOT_FOUND', `Extension not found: ${slug}`);
    updateConfigJson(db, row.id, { ...(patch as ExtensionConfig) });
    notifyChanged(ctx, toExtensionRecord(row).kind, slug);
    return { extension: toExtensionRecord(findRowBySlug(db, slug)!) };
  });

  registry.register(EXTENSIONS_RPC.mcpListServers, (): McpListServersResult => {
    return { servers: listRowsByKind(db, 'mcp').map(toMcpServer) };
  });

  registry.register(EXTENSIONS_RPC.mcpSaveServer, (params: unknown, ctx: CommandContext): McpSaveServerResult => {
    const input = (params ?? {}) as {
      id?: unknown;
      name?: unknown;
      command?: unknown;
      url?: unknown;
      enabled?: unknown;
      transport?: unknown;
      args?: unknown;
      headers?: unknown;
    };
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name) throw new RpcError('BAD_REQUEST', 'Server name is required');

    const idTarget = normalizeOptionalString(input.id);
    let existing: ExtensionRow | undefined;
    if (idTarget) {
      existing = findRowByKindAndTarget(db, 'mcp', idTarget);
      if (!existing) throw new RpcError('NOT_FOUND', `MCP server not found: ${idTarget}`);
    }

    const config: ExtensionConfig = existing ? readConfig(existing) : {};
    if (input.command !== undefined) {
      const command = normalizeOptionalString(input.command);
      if (command) config.command = command;
      else delete config.command;
    }
    if (input.url !== undefined) {
      const url = normalizeOptionalString(input.url);
      if (url) config.url = url;
      else delete config.url;
    }
    if (input.args !== undefined) {
      const args = normalizeStringList(input.args);
      if (args && args.length > 0) config.args = args;
      else delete config.args;
    } else if (input.command !== undefined && !normalizeOptionalString(input.command)) {
      delete config.args;
    }
    if (input.headers !== undefined) {
      const headers = normalizeHeaders(input.headers);
      if (headers && Object.keys(headers).length > 0) config.headers = headers;
      else delete config.headers;
    }
    if (config.url) validateUrl(config.url);
    if (!config.command && !config.url) {
      throw new RpcError('BAD_REQUEST', 'Provide a command for a stdio server or a URL for an HTTP server');
    }
    if (input.transport !== undefined && !(MCP_TRANSPORTS as readonly unknown[]).includes(input.transport)) {
      throw new RpcError('BAD_REQUEST', `Unsupported MCP transport: ${String(input.transport)}`);
    }
    config.transport = resolveTransport(input.transport, config.command, config.url);

    const enabled = typeof input.enabled === 'boolean' ? input.enabled : existing ? existing.enabled === 1 : true;

    if (existing) {
      db.prepare('UPDATE extensions SET name = ?, enabled = ?, config = ? WHERE id = ?').run(
        name,
        enabled ? 1 : 0,
        JSON.stringify(config),
        existing.id,
      );
      notifyChanged(ctx, 'mcp', existing.slug);
      return { server: toMcpServer(findRowByKindAndTarget(db, 'mcp', existing.id)!) };
    }

    const slug = uniqueSlug(db, 'mcp', slugify(name));
    const id = uniqueId(db, `${ID_PREFIX.mcp}-${slug}`);
    db.prepare(
      'INSERT INTO extensions (id, slug, name, description, publisher, kind, installed, enabled, config) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)',
    ).run(id, slug, name, 'Custom MCP server', 'Custom', 'mcp', enabled ? 1 : 0, JSON.stringify(config));
    notifyChanged(ctx, 'mcp', slug);
    return { server: toMcpServer(findRowByKindAndTarget(db, 'mcp', id)!) };
  });

  registry.register(EXTENSIONS_RPC.mcpRemoveServer, (params: unknown, ctx: CommandContext): McpRemoveServerResult => {
    const target = requireTargetId(params, 'Server');
    const row = findRowByKindAndTarget(db, 'mcp', target);
    if (!row) throw new RpcError('NOT_FOUND', `MCP server not found: ${target}`);
    db.prepare('DELETE FROM extensions WHERE id = ?').run(row.id);
    notifyChanged(ctx, 'mcp', row.slug);
    return { removed: true };
  });

  registry.register(EXTENSIONS_RPC.connectorsList, (): ConnectorsListResult => {
    return { connectors: listRowsByKind(db, 'connector').map(toConnectorRecord) };
  });

  registry.register(EXTENSIONS_RPC.connectorsConnect, (params: unknown, ctx: CommandContext): ConnectorConnectResult => {
    const target = requireTargetId(params, 'Connector');
    const row = findRowByKindAndTarget(db, 'connector', target);
    if (!row) throw new RpcError('NOT_FOUND', `Connector not found: ${target}`);
    const config: ExtensionConfig = {
      ...readConfig(row),
      connectionStatus: 'connected',
      connectedAt: new Date().toISOString(),
    };
    if (typeof config.account !== 'string' || config.account.length === 0) config.account = 'octocat';
    db.prepare('UPDATE extensions SET installed = 1, enabled = 1, config = ? WHERE id = ?').run(JSON.stringify(config), row.id);
    notifyChanged(ctx, 'connector', row.slug);
    return { connector: toConnectorRecord(findRowByKindAndTarget(db, 'connector', row.id)!) };
  });

  registry.register(EXTENSIONS_RPC.connectorsDisconnect, (params: unknown, ctx: CommandContext): ConnectorDisconnectResult => {
    const target = requireTargetId(params, 'Connector');
    const row = findRowByKindAndTarget(db, 'connector', target);
    if (!row) throw new RpcError('NOT_FOUND', `Connector not found: ${target}`);
    const config: ExtensionConfig = { ...readConfig(row), connectionStatus: 'disconnected' };
    delete config.connectedAt;
    db.prepare('UPDATE extensions SET installed = 0, config = ? WHERE id = ?').run(JSON.stringify(config), row.id);
    notifyChanged(ctx, 'connector', row.slug);
    return { connector: toConnectorRecord(findRowByKindAndTarget(db, 'connector', row.id)!) };
  });

  registry.register(EXTENSIONS_RPC.skillsList, (): SkillsListResult => {
    return { skills: listRowsByKind(db, 'skill').map(toSkillRecord) };
  });
}

function uniqueId(db: DatabaseSync, base: string): string {
  const exists = (id: string): boolean => Boolean(db.prepare('SELECT 1 AS found FROM extensions WHERE id = ?').get(id));
  if (!exists(base)) return base;
  let suffix = 2;
  while (exists(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

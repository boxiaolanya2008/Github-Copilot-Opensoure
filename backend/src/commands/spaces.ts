import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_SPACE_ID,
  DEFAULT_SPACE_LAYOUT,
  DEFAULT_SPACE_NAME,
  MAX_DASHBOARD_NAME_LENGTH,
  NEW_DASHBOARD_NAME,
  SPACES_RECORD_COLLECTION,
  SPACE_COMMANDS,
  WIDGET_SOURCES_KV_KEY,
  createSpaceLayout,
  defaultSpaceRecord,
  findWidget,
  isBuiltinWidgetKind,
  widgetCatalog,
  widgetIdsOf,
  type SpaceBuiltinWidget,
  type SpaceCatalogEntry,
  type SpaceGetResponse,
  type SpaceListItem,
  type SpaceRecord,
  type SpaceRecordWidget,
  type SpaceSummary,
  type SpaceWidget,
  type SpaceWidgetCatalog,
  type SpaceWidgetDatasets,
  type SpacesListResponse,
  type SpacesReorderResponse,
  type SpacesSaveResponse,
  type WidgetChartSeries,
  type WidgetDataset,
  type WidgetSourceRef,
  type WidgetSourceServer,
} from '../../../shared/src/domain/spaces';
import { readKv, writeKv } from '../db';
import type { CommandRegistry } from '../registry';

interface SpacesDeps {
  db: DatabaseSync;
  broadcast: (payload: unknown) => void;
}

const LAST_SPACE_KV_KEY = 'spaces:last-space-id';
const SEEDED_KV_KEY = 'spaces:seeded';
const ORDER_KV_KEY = 'spaces:order';

function datasetsKey(spaceId: string): string {
  return `spaces:datasets:${spaceId}`;
}

function rowToSpace(row: { data: string }): SpaceRecord | null {
  try {
    const parsed = JSON.parse(row.data) as SpaceRecord;
    if (!parsed || typeof parsed.id !== 'string' || typeof parsed.name !== 'string') return null;
    return normalizeSpaceRecord(parsed);
  } catch {
    return null;
  }
}

function normalizeSpaceRecord(space: SpaceRecord): SpaceRecord {
  const widgets = Array.isArray(space.widgets) ? space.widgets : [];
  const builtinWidgets = (Array.isArray(space.builtinWidgets) ? space.builtinWidgets : []).filter((widget) =>
    isBuiltinWidgetKind(widget.kind),
  );
  const customWidgets = Array.isArray(space.customWidgets) ? space.customWidgets : [];
  const layout = createSpaceLayout([...widgets, ...builtinWidgets, ...customWidgets], {
    ...DEFAULT_SPACE_LAYOUT,
    ...(space.layout ?? {}),
    columns: space.layout?.columns?.length ? space.layout.columns : DEFAULT_SPACE_LAYOUT.columns,
    columnWidths: space.layout?.columnWidths?.length ? space.layout.columnWidths : DEFAULT_SPACE_LAYOUT.columnWidths,
    sizes: space.layout?.sizes ?? {},
    weights: space.layout?.weights ?? {},
  });
  return {
    id: space.id,
    name: space.name,
    widgets,
    builtinWidgets,
    customWidgets,
    layout,
    ...(space.updatedAt ? { updatedAt: space.updatedAt } : {}),
  };
}

function applySpaceOrder(db: DatabaseSync, spaces: SpaceRecord[]): SpaceRecord[] {
  const order = readKv<string[]>(db, ORDER_KV_KEY, []);
  if (!Array.isArray(order) || order.length === 0) return spaces;
  const byId = new Map(spaces.map((space) => [space.id, space]));
  const ordered: SpaceRecord[] = [];
  for (const id of order) {
    const space = byId.get(id);
    if (!space) continue;
    ordered.push(space);
    byId.delete(id);
  }
  for (const space of spaces) {
    if (byId.has(space.id)) ordered.push(space);
  }
  return ordered;
}

function listSpaceRows(db: DatabaseSync): SpaceRecord[] {
  const rows = db
    .prepare('SELECT data FROM records WHERE collection = ? ORDER BY rowid ASC')
    .all(SPACES_RECORD_COLLECTION) as Array<{ data: string }>;
  return applySpaceOrder(
    db,
    rows.map(rowToSpace).filter((space): space is SpaceRecord => space !== null),
  );
}

function writeSpaceOrder(db: DatabaseSync, spaces: SpaceRecord[]): void {
  writeKv(db, ORDER_KV_KEY, spaces.map((space) => space.id));
}

function getSpaceRow(db: DatabaseSync, id: string): SpaceRecord | null {
  const row = db
    .prepare('SELECT data FROM records WHERE collection = ? AND id = ?')
    .get(SPACES_RECORD_COLLECTION, id) as { data: string } | undefined;
  return row ? rowToSpace(row) : null;
}

function persistSpace(db: DatabaseSync, space: SpaceRecord): void {
  const updatedAt = new Date().toISOString();
  const stored: SpaceRecord = { ...space, updatedAt };
  db.prepare(
    `INSERT INTO records (collection, id, data, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
  ).run(SPACES_RECORD_COLLECTION, stored.id, JSON.stringify(stored), updatedAt);
}

function deleteSpaceRow(db: DatabaseSync, id: string): void {
  db.prepare('DELETE FROM records WHERE collection = ? AND id = ?').run(SPACES_RECORD_COLLECTION, id);
}

function ensureSeeded(deps: SpacesDeps): SpaceRecord[] {
  const existing = listSpaceRows(deps.db);
  if (readKv<boolean>(deps.db, SEEDED_KV_KEY, false)) return existing;
  const seed = defaultSpaceRecord(DEFAULT_SPACE_ID, DEFAULT_SPACE_NAME);
  persistSpace(deps.db, seed);
  const datasets = buildDatasets(seed, {});
  writeKv(deps.db, datasetsKey(seed.id), datasets);
  writeKv(deps.db, SEEDED_KV_KEY, true);
  writeSpaceOrder(deps.db, [seed]);
  return [seed];
}

function resolveLastSpaceId(db: DatabaseSync, spaces: SpaceRecord[]): string | null {
  const stored = readKv<string | null>(db, LAST_SPACE_KV_KEY, null);
  if (stored && spaces.some((space) => space.id === stored)) return stored;
  return spaces[0]?.id ?? null;
}

const DEMO_REPOS = ['octo-org/copilot-desktop', 'octo-org/copilot-core', 'octo-org/copilot-web'];

function demoRecords(widget: SpaceRecordWidget): SpaceListItem[] {
  const query = widget.view.query.toLowerCase();
  const repoFor = (index: number) => DEMO_REPOS[index % DEMO_REPOS.length];
  if (widget.itemType === 'pr') {
    const base: SpaceListItem[] = [
      {
        id: 'pr-482',
        kind: 'pr',
        number: 482,
        title: 'Add dashboard widget layout persistence',
        repoFullName: repoFor(0),
        author: query.includes('author:@me') ? 'octocat' : 'hubot',
        state: 'open',
        labels: ['copilot', 'dashboard'],
        updatedLabel: 'Updated 2 hours ago',
        url: 'https://github.com/octo-org/copilot-desktop/pull/482',
      },
      {
        id: 'pr-476',
        kind: 'pr',
        number: 476,
        title: 'Fix WebSocket reconnect backoff when the transport drops',
        repoFullName: repoFor(1),
        author: query.includes('author:@me') ? 'octocat' : 'mona',
        state: 'draft',
        labels: ['transport'],
        updatedLabel: 'Updated yesterday',
        url: 'https://github.com/octo-org/copilot-core/pull/476',
      },
      {
        id: 'pr-451',
        kind: 'pr',
        number: 451,
        title: 'Render spaces contributions calendar with keyboard access',
        repoFullName: repoFor(2),
        author: query.includes('author:@me') ? 'octocat' : 'hubot',
        state: 'open',
        labels: ['accessibility'],
        updatedLabel: 'Updated 3 days ago',
        url: 'https://github.com/octo-org/copilot-web/pull/451',
      },
    ];
    if (query.includes('review-requested')) {
      return base.map((item, index) => ({ ...item, labels: ['review-requested', ...(item.labels ?? []).slice(0, 1)], description: index === 0 ? 'Review requested from @octocat' : undefined }));
    }
    return base;
  }
  return [
    {
      id: 'issue-311',
      kind: 'issue',
      number: 311,
      title: 'Dashboard columns overflow when five columns are added',
      repoFullName: repoFor(0),
      author: query.includes('assignee:@me') ? 'octocat' : 'mona',
      state: 'open',
      labels: ['bug', 'dashboard'],
      updatedLabel: 'Updated 4 hours ago',
      url: 'https://github.com/octo-org/copilot-desktop/issues/311',
    },
    {
      id: 'issue-298',
      kind: 'issue',
      number: 298,
      title: 'Widget filters reset after reopening a dashboard',
      repoFullName: repoFor(1),
      author: query.includes('mentions:@me') ? 'hubot' : 'octocat',
      state: 'open',
      labels: ['dashboard'],
      updatedLabel: 'Updated yesterday',
      url: 'https://github.com/octo-org/copilot-core/issues/298',
    },
    {
      id: 'issue-274',
      kind: 'issue',
      number: 274,
      title: 'Restore saved widget layout after the app reconnects',
      repoFullName: repoFor(2),
      author: 'mona',
      state: 'open',
      labels: ['enhancement'],
      updatedLabel: 'Updated 5 days ago',
      url: 'https://github.com/octo-org/copilot-web/issues/274',
    },
  ];
}

function demoChart(kind: string): WidgetChartSeries[] {
  const values =
    kind === 'ci-speed'
      ? [14, 12, 16, 11, 13, 10, 9, 12, 11, 8, 10, 9]
      : kind === 'pr-volume'
        ? [4, 7, 5, 9, 6, 8, 11, 7, 9, 12, 10, 8]
        : kind === 'backlog-aging'
          ? [12, 13, 15, 14, 16, 18, 17, 16, 15, 14, 13, 12]
          : [3, 6, 4, 7, 5, 8, 6, 5, 7, 6, 4, 5];
  const closed = values.map((value, index) => Math.max(0, value - 2 - (index % 3)));
  const labels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const points = values.map((value, index) => ({ label: labels[index], value }));
  if (kind === 'issue-flow') {
    return [
      { name: 'Opened', points },
      { name: 'Closed', points: closed.map((value, index) => ({ label: labels[index], value })) },
    ];
  }
  return [{ name: kind === 'ci-speed' ? 'Minutes' : kind === 'pr-volume' ? 'Pull requests' : 'Open issues', points }];
}

function demoDataset(widget: SpaceWidget, space: SpaceRecord): WidgetDataset {
  if (widget.type === 'widget') {
    const items = demoRecords(widget);
    return { type: 'records', items, totalCount: items.length, query: widget.view.query };
  }
  if (widget.type === 'builtin') {
    switch (widget.kind) {
      case 'ci-speed':
      case 'issue-flow':
      case 'backlog-aging':
      case 'pr-volume':
        return { type: 'chart', series: demoChart(widget.kind), unit: widget.kind === 'ci-speed' ? 'Minutes' : undefined };
      case 'automations':
        return {
          type: 'automations',
          tasks: [
            { id: 'automation-1', name: 'Triage new issues', workflow: 'triage.yml', status: 'enabled', lastRunLabel: 'Succeeded 3 hours ago' },
            { id: 'automation-2', name: 'Update dependency PRs', workflow: 'dependencies.yml', status: 'paused', lastRunLabel: 'Paused yesterday' },
          ],
        };
      case 'deployments':
        return {
          type: 'deployments',
          deployments: [
            { id: 'dep-1', environment: 'production', status: 'succeeded', sha: 'c5bb098', actor: 'octocat', createdLabel: '2 hours ago' },
            { id: 'dep-2', environment: 'staging', status: 'running', sha: '4f2a91c', actor: 'hubot', createdLabel: '12 minutes ago' },
            { id: 'dep-3', environment: 'preview', status: 'queued', sha: '9b71e04', actor: 'mona', createdLabel: '5 minutes ago' },
          ],
        };
      case 'actions':
        return {
          type: 'actions',
          runs: [
            { id: 9001, workflow: 'CI', number: 1248, title: 'Add dashboard widget layout persistence', status: 'completed', conclusion: 'success', event: 'pull_request', branch: 'spaces-widgets', actor: 'octocat', createdLabel: '1 hour ago' },
            { id: 9002, workflow: 'CI', number: 1247, title: 'Fix WebSocket reconnect backoff', status: 'in_progress', event: 'push', branch: 'transport-backoff', actor: 'hubot', createdLabel: '20 minutes ago' },
            { id: 9003, workflow: 'Deploy', number: 512, title: 'Deploy staging', status: 'queued', event: 'workflow_dispatch', branch: 'main', actor: 'mona', createdLabel: '2 minutes ago' },
          ],
        };
      case 'merge-queue':
        return {
          type: 'merge-queue',
          configured: true,
          entries: [
            { id: 'mq-1', number: 482, title: 'Add dashboard widget layout persistence', author: 'octocat', state: 'QUEUED', estimatedLabel: 'Estimated merge shortly', repoFullName: DEMO_REPOS[0] },
            { id: 'mq-2', number: 476, title: 'Fix WebSocket reconnect backoff', author: 'mona', state: 'MERGEABLE', estimatedLabel: 'Ready to merge', repoFullName: DEMO_REPOS[1] },
          ],
        };
      case 'code-scanning':
        return {
          type: 'security-alerts',
          alerts: [
            { id: 'alert-1', kind: 'secret-scanning', severity: 'critical', state: 'open', title: 'GitHub personal access token exposed in source', repository: DEMO_REPOS[0], location: 'src/config.ts:14', number: 12 },
            { id: 'alert-2', kind: 'code-scanning', severity: 'high', state: 'open', title: 'Potential prototype pollution', repository: DEMO_REPOS[1], location: 'src/lib/merge.ts:88', number: 7 },
            { id: 'alert-3', kind: 'dependabot', severity: 'medium', state: 'open', title: 'Moderate severity vulnerability in ws', repository: DEMO_REPOS[2], location: 'package-lock.json', number: 34 },
          ],
        };
      case 'trending-repositories':
        return {
          type: 'trending',
          repositories: [
            { owner: 'github', name: 'copilot-desktop', description: 'GitHub Copilot desktop application', language: 'TypeScript', stars: '12.4k', forks: '980', periodStars: '420 stars today', url: 'https://github.com/github/copilot-desktop' },
            { owner: 'octo-org', name: 'widget-kit', description: 'Dashboard widgets for GitHub data', language: 'TypeScript', stars: '3.1k', forks: '214', periodStars: '150 stars today', url: 'https://github.com/octo-org/widget-kit' },
          ],
          developers: [],
        };
      case 'trending-developers':
        return {
          type: 'trending',
          repositories: [],
          developers: [
            { username: 'octocat', name: 'The Octocat', popularRepository: 'octo-org/hello-world', popularRepositoryUrl: 'https://github.com/octo-org/hello-world', url: 'https://github.com/octocat' },
            { username: 'mona', name: 'Mona Lisa', popularRepository: 'octo-org/widget-kit', popularRepositoryUrl: 'https://github.com/octo-org/widget-kit', url: 'https://github.com/mona' },
          ],
        };
      case 'visual-timeline':
        return {
          type: 'visual-timeline',
          items: [
            { key: 'release-v2.4.0', kind: 'release', title: 'v2.4.0', tagName: 'v2.4.0', isPrerelease: false, author: 'octocat', createdLabel: 'Released 2 days ago', repoFullName: DEMO_REPOS[0] },
            { key: 'commit-c5bb098', kind: 'commit', title: 'Add dashboard widget layout persistence', reference: 'c5bb098', author: 'mona', createdLabel: '3 days ago', repoFullName: DEMO_REPOS[0] },
            { key: 'pr-482', kind: 'pr', title: 'Add dashboard widget layout persistence', reference: '#482', author: 'octocat', createdLabel: '4 days ago', repoFullName: DEMO_REPOS[0] },
          ],
        };
      case 'contributions':
        return { type: 'contributions', ...demoContributions(space) };
    }
  }
  return demoCustomDataset(widget);
}

function demoContributions(_space: SpaceRecord): {
  login: string;
  calendar: { totalContributions: number; weeks: Array<{ days: Array<{ date: string; count: number; level: 0 | 1 | 2 | 3 | 4 }> }> };
  repositories: Array<{ nameWithOwner: string; count: number }>;
} {
  const weeks: Array<{ days: Array<{ date: string; count: number; level: 0 | 1 | 2 | 3 | 4 }> }> = [];
  const start = Date.UTC(2025, 11, 29);
  let total = 0;
  for (let week = 0; week < 52; week += 1) {
    const days: Array<{ date: string; count: number; level: 0 | 1 | 2 | 3 | 4 }> = [];
    for (let day = 0; day < 7; day += 1) {
      const date = new Date(start + (week * 7 + day) * 86_400_000).toISOString().slice(0, 10);
      const count = (week * 7 + day) % 5 === 0 ? 0 : (week + day) % 6;
      total += count;
      const level = (count === 0 ? 0 : count <= 1 ? 1 : count <= 3 ? 2 : count <= 4 ? 3 : 4) as 0 | 1 | 2 | 3 | 4;
      days.push({ date, count, level });
    }
    weeks.push({ days });
  }
  return {
    login: 'octocat',
    calendar: { totalContributions: total, weeks },
    repositories: [
      { nameWithOwner: DEMO_REPOS[0], count: 128 },
      { nameWithOwner: DEMO_REPOS[1], count: 74 },
      { nameWithOwner: DEMO_REPOS[2], count: 41 },
    ],
  };
}

function demoCustomDataset(widget: Extract<SpaceWidget, { type: 'custom' }>): WidgetDataset {
  const block = widget.spec?.blocks[0];
  const id = block?.id ?? `${widget.id}-block`;
  const kind = block?.kind ?? 'list';
  if (block) {
    if (kind === 'list' || kind === 'table') {
      const items: SpaceListItem[] = [
        { id: `${widget.id}-item-1`, kind: 'issue', number: 311, title: 'Dashboard columns overflow when five columns are added', repoFullName: DEMO_REPOS[0], author: 'octocat', state: 'open', labels: ['bug'], updatedLabel: 'Updated 4 hours ago' },
        { id: `${widget.id}-item-2`, kind: 'pr', number: 482, title: 'Add dashboard widget layout persistence', repoFullName: DEMO_REPOS[1], author: 'hubot', state: 'open', labels: ['dashboard'], updatedLabel: 'Updated 2 hours ago' },
      ];
      return { type: 'custom', blocks: [{ id, kind, status: 'ok', title: block.title ?? widget.name, items }] };
    }
    return { type: 'custom', blocks: [{ id, kind, status: 'ok', title: block.title ?? widget.name, series: demoChart('pr-volume'), xLabels: [], unit: undefined }] };
  }
  return { type: 'custom', blocks: [{ id, kind: 'list', status: 'ok', title: widget.name, items: [] }] };
}

function buildDatasets(space: SpaceRecord, existing: SpaceWidgetDatasets): SpaceWidgetDatasets {
  const datasets: SpaceWidgetDatasets = {};
  for (const id of widgetIdsOf(space)) {
    const widget = findWidget(space, id);
    if (!widget) continue;
    datasets[id] = existing[id] ?? demoDataset(widget, space);
  }
  return datasets;
}

function readDatasets(db: DatabaseSync, spaceId: string): SpaceWidgetDatasets {
  return readKv<SpaceWidgetDatasets>(db, datasetsKey(spaceId), {});
}

function toSummary(space: SpaceRecord): SpaceSummary {
  return { id: space.id, name: space.name };
}

function requireSpace(db: DatabaseSync, id: string): SpaceRecord {
  const space = getSpaceRow(db, id);
  if (!space) throw new Error('This dashboard no longer exists.');
  return space;
}

function requireSpaceId(params: Record<string, unknown>): string {
  const id = typeof params.spaceId === 'string' ? params.spaceId : typeof params.id === 'string' ? params.id : '';
  if (!id) throw new Error('A dashboard id is required.');
  return id;
}

function parseSpacePayload(params: Record<string, unknown>, spaceId: string): SpaceRecord {
  const raw = (params.space ?? params) as Partial<SpaceRecord>;
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, MAX_DASHBOARD_NAME_LENGTH) : NEW_DASHBOARD_NAME;
  const widgets = Array.isArray(raw.widgets) ? raw.widgets : [];
  const builtinWidgets = Array.isArray(raw.builtinWidgets) ? raw.builtinWidgets : [];
  const customWidgets = Array.isArray(raw.customWidgets) ? raw.customWidgets.filter((widget): widget is Extract<SpaceWidget, { type: 'custom' }> => widget?.type === 'custom') : [];
  return normalizeSpaceRecord({
    id: spaceId,
    name,
    widgets: widgets.filter((widget): widget is SpaceRecordWidget => widget?.type === 'widget'),
    builtinWidgets: builtinWidgets.filter((widget): widget is SpaceBuiltinWidget => widget?.type === 'builtin'),
    customWidgets,
    layout: raw.layout ?? DEFAULT_SPACE_LAYOUT,
  });
}

function readSources(db: DatabaseSync): WidgetSourceServer[] {
  const raw = readKv<unknown>(db, WIDGET_SOURCES_KV_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter((entry): entry is WidgetSourceServer => {
    if (!entry || typeof entry !== 'object') return false;
    const server = entry as Partial<WidgetSourceServer>;
    return typeof server.name === 'string' && typeof server.label === 'string';
  });
}

function catalogWithSources(db: DatabaseSync): SpaceWidgetCatalog {
  const catalog = widgetCatalog();
  const sources: WidgetSourceRef[] = readSources(db).map((server) => ({ server }));
  const sourceEntries: SpaceCatalogEntry[] = sources.map(({ server }) => ({
    id: `source-${server.name}`,
    family: 'custom',
    title: server.label,
    sourceLabel: server.label,
    description: 'Describe this widget',
  }));
  return { entries: [...catalog.entries, ...sourceEntries], sources };
}

function validateServer(value: unknown): WidgetSourceServer {
  if (!value || typeof value !== 'object') throw new Error('A widget source is required.');
  const server = value as Partial<WidgetSourceServer>;
  if (typeof server.name !== 'string' || !server.name.trim()) throw new Error('An MCP server name is required.');
  if (typeof server.label !== 'string' || !server.label.trim()) throw new Error('An MCP server label is required.');
  return {
    name: server.name.trim(),
    label: server.label.trim(),
    config: server.config && typeof server.config === 'object' ? server.config : {},
  };
}

export function registerCommands(registry: CommandRegistry, deps: SpacesDeps): void {
  registry.register(SPACE_COMMANDS.listSpaces, (): SpacesListResponse => {
    const spaces = ensureSeeded(deps);
    return { spaces: spaces.map(toSummary), lastSpaceId: resolveLastSpaceId(deps.db, spaces) };
  });

  registry.register(SPACE_COMMANDS.getSpace, (params): SpaceGetResponse => {
    ensureSeeded(deps);
    const requested = typeof params.spaceId === 'string' ? params.spaceId : typeof params.id === 'string' ? params.id : '';
    const fallback = resolveLastSpaceId(deps.db, listSpaceRows(deps.db)) ?? DEFAULT_SPACE_ID;
    const space = getSpaceRow(deps.db, requested || fallback);
    if (!space) throw new Error('This dashboard no longer exists.');
    const existing = readDatasets(deps.db, space.id);
    const datasets = buildDatasets(space, existing);
    writeKv(deps.db, datasetsKey(space.id), datasets);
    writeKv(deps.db, LAST_SPACE_KV_KEY, space.id);
    return { space, datasets };
  });

  registry.register(SPACE_COMMANDS.createSpace, (params): SpacesSaveResponse => {
    ensureSeeded(deps);
    const rawName = typeof params.name === 'string' ? params.name.trim() : '';
    const name = (rawName || NEW_DASHBOARD_NAME).slice(0, MAX_DASHBOARD_NAME_LENGTH);
    const space: SpaceRecord = {
      id: randomUUID(),
      name,
      widgets: [],
      builtinWidgets: [],
      customWidgets: [],
      layout: { ...DEFAULT_SPACE_LAYOUT, columns: [[], [], []], columnWidths: [1, 1, 1] },
    };
    persistSpace(deps.db, space);
    writeSpaceOrder(deps.db, listSpaceRows(deps.db));
    const datasets: SpaceWidgetDatasets = {};
    writeKv(deps.db, datasetsKey(space.id), datasets);
    deps.broadcast({ type: 'space_created', space: toSummary(space) });
    return { space, datasets };
  });

  registry.register(SPACE_COMMANDS.updateSpace, (params): SpacesSaveResponse => {
    const id = requireSpaceId(params);
    const space = requireSpace(deps.db, id);
    let name = space.name;
    if (params.name !== undefined) {
      if (typeof params.name !== 'string' || !params.name.trim()) throw new Error('A dashboard name cannot be empty.');
      const trimmed = params.name.trim();
      if (Array.from(trimmed).length > MAX_DASHBOARD_NAME_LENGTH) throw new Error('A dashboard name must contain between 1 and 80 characters.');
      name = trimmed;
    }
    const updated = normalizeSpaceRecord({ ...space, name });
    persistSpace(deps.db, updated);
    const existing = readDatasets(deps.db, id);
    const datasets = buildDatasets(updated, existing);
    writeKv(deps.db, datasetsKey(id), datasets);
    deps.broadcast({ type: 'space_updated', space: updated });
    return { space: updated, datasets };
  });

  registry.register(SPACE_COMMANDS.saveSpace, (params): SpacesSaveResponse => {
    ensureSeeded(deps);
    const requested = typeof params.spaceId === 'string' ? params.spaceId : typeof params.id === 'string' ? params.id : '';
    const raw = (params.space ?? {}) as Partial<SpaceRecord>;
    const spaceId = requested || (typeof raw.id === 'string' && raw.id) || DEFAULT_SPACE_ID;
    const existing = getSpaceRow(deps.db, spaceId);
    if (!existing && !raw.id && spaceId !== DEFAULT_SPACE_ID) throw new Error('This dashboard no longer exists.');
    const next = existing ? parseSpacePayload(params, spaceId) : parseSpacePayload({ ...params, space: { ...(params.space as object ?? {}), name: raw.name ?? NEW_DASHBOARD_NAME } }, spaceId);
    persistSpace(deps.db, next);
    const existingDatasets = readDatasets(deps.db, spaceId);
    const datasets = buildDatasets(next, existingDatasets);
    writeKv(deps.db, datasetsKey(spaceId), datasets);
    writeKv(deps.db, LAST_SPACE_KV_KEY, spaceId);
    deps.broadcast({ type: 'space_updated', space: next });
    return { space: next, datasets };
  });

  registry.register(SPACE_COMMANDS.deleteSpace, (params) => {
    ensureSeeded(deps);
    const id = requireSpaceId(params);
    requireSpace(deps.db, id);
    deleteSpaceRow(deps.db, id);
    const spaces = listSpaceRows(deps.db);
    writeSpaceOrder(deps.db, spaces);
    const lastSpaceId = resolveLastSpaceId(deps.db, spaces);
    if (lastSpaceId) writeKv(deps.db, LAST_SPACE_KV_KEY, lastSpaceId);
    deps.broadcast({ type: 'space_deleted', spaceId: id });
    return { deleted: true, lastSpaceId, spaces: spaces.map(toSummary) };
  });

  registry.register(SPACE_COMMANDS.reorderSpaces, (params): SpacesReorderResponse => {
    ensureSeeded(deps);
    const spaces = listSpaceRows(deps.db);
    const rawIds = params.ids ?? params.spaceIds;
    if (!Array.isArray(rawIds) || rawIds.some((id) => typeof id !== 'string')) {
      throw new Error('Cannot reorder dashboards at invalid positions.');
    }
    const ids = rawIds as string[];
    const knownIds = new Set(spaces.map((space) => space.id));
    if (ids.length !== knownIds.size || new Set(ids).size !== ids.length || ids.some((id) => !knownIds.has(id))) {
      throw new Error('Cannot reorder dashboards at invalid positions.');
    }
    writeSpaceOrder(deps.db, ids.map((id) => spaces.find((space) => space.id === id)!));
    const reordered = listSpaceRows(deps.db);
    deps.broadcast({ type: 'spaces_reordered', spaces: reordered.map(toSummary) });
    return { spaces: reordered.map(toSummary) };
  });

  registry.register(SPACE_COMMANDS.widgetsCatalog, () => catalogWithSources(deps.db));

  registry.register(SPACE_COMMANDS.installWidgetSource, (params) => {
    const server = validateServer(params.server);
    const sources = readSources(deps.db);
    const next = [...sources.filter((entry) => entry.name !== server.name), server];
    writeKv(deps.db, WIDGET_SOURCES_KV_KEY, next);
    deps.broadcast({ type: 'widget_sources_changed', sources: next.map((entry) => ({ server: entry })) });
    return { sources: next.map((entry) => ({ server: entry })), catalog: catalogWithSources(deps.db) };
  });
}


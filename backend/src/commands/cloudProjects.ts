import type { DatabaseSync } from 'node:sqlite';
import { RpcError } from '@copilot-rebuild/shared';
import {
  AUTONOMY_OPTIONS,
  CLOUD_PROJECT_CHANGED_EVENT,
  CLOUD_PROJECT_DEFAULT_AGENT,
  CLOUD_PROJECT_DEFAULT_GOAL_LABEL,
  CLOUD_PROJECT_DESCRIPTION_MAX,
  CLOUD_PROJECT_GOAL_LABEL_MAX,
  CLOUD_PROJECT_INSTRUCTION_MAX,
  CLOUD_PROJECT_MAX_METRICS,
  CLOUD_PROJECT_MAX_REPOSITORIES,
  CLOUD_PROJECT_NAME_MAX,
  GOAL_PREVIEW_STATES,
  OVERVIEW_PREVIEW_STATES,
  RECOVERY_NOTICES,
  TAB_PREVIEW_STATES,
  cloudProjectId,
  createDefaultGoals,
  createDefaultSettings,
  metricUnitForKind,
  validateGoalMetricInput,
  validateGoalText,
  validateWorkerLimit,
  type CloudProject,
  type CloudProjectChangeEvent,
  type CloudProjectCreateParams,
  type CloudProjectDeleteParams,
  type CloudProjectGetParams,
  type CloudProjectGoalMetric,
  type CloudProjectGoals,
  type CloudProjectPatch,
  type CloudProjectPreviews,
  type CloudProjectSettings,
  type CloudProjectUpdateParams,
} from '@copilot-rebuild/shared';
import type { CommandRegistry } from '../registry';
import { parseJson } from '../db';

interface CloudProjectsDeps {
  db: DatabaseSync;
  bus?: { broadcast: (method: string, params?: unknown) => void };
}

interface CloudProjectRow {
  id: string;
  repo: string;
  agent: string;
  goals: string;
  settings: string;
}

const SEED_MARKER_KEY = 'cloudProjects.seeded';
const REPO_PATTERN = /^[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)?$/;
const AGENT_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/;
const FALLBACK_REPOSITORIES = ['octocat/hello-world', 'octocat/spoon-knife', 'octocat/linguist'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, field: string): string {
  if (typeof value !== 'string') throw new RpcError('BAD_REQUEST', `${field} must be a string`);
  return value;
}

function normalizeRepo(raw: unknown): string {
  const repo = asString(raw, 'repo').trim();
  if (!repo) throw new RpcError('BAD_REQUEST', 'repo is required');
  if (repo.length > 140 || !REPO_PATTERN.test(repo)) {
    throw new RpcError('BAD_REQUEST', 'repo must be a repository name like owner/name');
  }
  return repo;
}

function normalizeAgent(raw: unknown): string {
  const agent = asString(raw, 'agent').trim();
  if (!agent) throw new RpcError('BAD_REQUEST', 'agent is required');
  if (!AGENT_PATTERN.test(agent)) {
    throw new RpcError('BAD_REQUEST', 'agent must be a short identifier using letters, digits, ".", "_" or "-"');
  }
  return agent;
}

function normalizeProjectName(raw: unknown): string {
  const name = asString(raw, 'settings.name').trim();
  if (!name) throw new RpcError('BAD_REQUEST', 'Project name is required');
  if (name.length > CLOUD_PROJECT_NAME_MAX) {
    throw new RpcError('BAD_REQUEST', `Project name must be at most ${CLOUD_PROJECT_NAME_MAX} characters`);
  }
  return name;
}

function deriveProjectName(repo: string, agent: string): string {
  const leaf = repo.split('/').pop() ?? repo;
  const words = leaf
    .split(/[-_.\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1));
  const base = words.join(' ') || 'Untitled project';
  return agent === CLOUD_PROJECT_DEFAULT_AGENT ? base : `${base} · ${agent}`;
}

function normalizeRepositories(raw: unknown): string[] {
  if (!Array.isArray(raw)) throw new RpcError('BAD_REQUEST', 'settings.repositories must be an array');
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    const repo = normalizeRepo(item);
    const key = repo.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(repo);
  }
  if (result.length > CLOUD_PROJECT_MAX_REPOSITORIES) {
    throw new RpcError('BAD_REQUEST', `Select at most ${CLOUD_PROJECT_MAX_REPOSITORIES} repositories.`);
  }
  return result;
}

function normalizeGoalMetric(raw: unknown): CloudProjectGoalMetric {
  if (!isRecord(raw)) throw new RpcError('BAD_REQUEST', 'Each goal metric must be an object');
  const name = asString(raw.name ?? '', 'metric.name').trim();
  const metric = asString(raw.metric, 'metric.metric') as CloudProjectGoalMetric['metric'];
  const target = typeof raw.target === 'number' ? raw.target : Number(raw.target);
  const window = asString(raw.window ?? 'week', 'metric.window') as CloudProjectGoalMetric['window'];
  const problem = validateGoalMetricInput({ name, metric, target, window });
  if (problem) throw new RpcError('BAD_REQUEST', problem);
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `metric-${Math.random().toString(36).slice(2, 10)}`;
  return { id, name, metric, target, window, unit: metricUnitForKind(metric) };
}

function normalizeMetrics(raw: unknown): CloudProjectGoalMetric[] {
  if (!Array.isArray(raw)) throw new RpcError('BAD_REQUEST', 'goals.metrics must be an array');
  const metrics = raw.map(normalizeGoalMetric);
  if (metrics.length > CLOUD_PROJECT_MAX_METRICS) {
    throw new RpcError('BAD_REQUEST', `A project can track at most ${CLOUD_PROJECT_MAX_METRICS} goal metrics.`);
  }
  const ids = new Set<string>();
  for (const metric of metrics) {
    if (ids.has(metric.id)) metric.id = `metric-${Math.random().toString(36).slice(2, 10)}`;
    ids.add(metric.id);
  }
  return metrics;
}

function normalizePreviews(raw: unknown, base: CloudProjectPreviews): CloudProjectPreviews {
  if (!isRecord(raw)) throw new RpcError('BAD_REQUEST', 'settings.previews must be an object');
  const next: CloudProjectPreviews = { ...base };
  if (raw.goal !== undefined) {
    if (!GOAL_PREVIEW_STATES.some((option) => option.value === raw.goal)) {
      throw new RpcError('BAD_REQUEST', 'Unknown goal preview state');
    }
    next.goal = raw.goal as CloudProjectPreviews['goal'];
  }
  if (raw.overview !== undefined) {
    if (!OVERVIEW_PREVIEW_STATES.some((option) => option.value === raw.overview)) {
      throw new RpcError('BAD_REQUEST', 'Unknown overview preview state');
    }
    next.overview = raw.overview as CloudProjectPreviews['overview'];
  }
  if (raw.automations !== undefined) {
    if (!TAB_PREVIEW_STATES.some((option) => option.value === raw.automations)) {
      throw new RpcError('BAD_REQUEST', 'Unknown automations preview state');
    }
    next.automations = raw.automations as CloudProjectPreviews['automations'];
  }
  if (raw.sessions !== undefined) {
    if (!TAB_PREVIEW_STATES.some((option) => option.value === raw.sessions)) {
      throw new RpcError('BAD_REQUEST', 'Unknown sessions preview state');
    }
    next.sessions = raw.sessions as CloudProjectPreviews['sessions'];
  }
  if (raw.recoveryNotice !== undefined) {
    if (!RECOVERY_NOTICES.some((option) => option.value === raw.recoveryNotice)) {
      throw new RpcError('BAD_REQUEST', 'Unknown recovery notice state');
    }
    next.recoveryNotice = raw.recoveryNotice as CloudProjectPreviews['recoveryNotice'];
  }
  return next;
}

function applySettingsPatch(base: CloudProjectSettings, patch: unknown, now: string): CloudProjectSettings {
  if (!isRecord(patch)) throw new RpcError('BAD_REQUEST', 'settings must be an object');
  const next: CloudProjectSettings = {
    ...base,
    appearance: { ...base.appearance },
    output: { ...base.output },
    previews: { ...base.previews },
    updatedAt: now,
  };
  if (patch.name !== undefined) next.name = normalizeProjectName(patch.name);
  if (patch.description !== undefined) {
    const description = asString(patch.description, 'settings.description').trim();
    if (description.length > CLOUD_PROJECT_DESCRIPTION_MAX) {
      throw new RpcError('BAD_REQUEST', `Description must be at most ${CLOUD_PROJECT_DESCRIPTION_MAX} characters`);
    }
    next.description = description;
  }
  if (patch.repositories !== undefined) next.repositories = normalizeRepositories(patch.repositories);
  if (patch.autonomy !== undefined) {
    if (!AUTONOMY_OPTIONS.some((option) => option.value === patch.autonomy)) {
      throw new RpcError('BAD_REQUEST', 'Unknown autonomy setting');
    }
    next.autonomy = patch.autonomy as CloudProjectSettings['autonomy'];
  }
  if (patch.instruction !== undefined) {
    const instruction = asString(patch.instruction, 'settings.instruction');
    if (instruction.length > CLOUD_PROJECT_INSTRUCTION_MAX) {
      throw new RpcError('BAD_REQUEST', `Instructions must be at most ${CLOUD_PROJECT_INSTRUCTION_MAX} characters`);
    }
    next.instruction = instruction;
  }
  if (patch.workerLimit !== undefined) {
    const limit = typeof patch.workerLimit === 'number' ? patch.workerLimit : Number(patch.workerLimit);
    const problem = validateWorkerLimit(limit);
    if (problem) throw new RpcError('BAD_REQUEST', problem);
    next.workerLimit = limit;
  }
  if (patch.goalLabel !== undefined) {
    const goalLabel = asString(patch.goalLabel, 'settings.goalLabel').trim();
    if (goalLabel.length > CLOUD_PROJECT_GOAL_LABEL_MAX) {
      throw new RpcError('BAD_REQUEST', `Goal label must be at most ${CLOUD_PROJECT_GOAL_LABEL_MAX} characters`);
    }
    next.goalLabel = goalLabel || CLOUD_PROJECT_DEFAULT_GOAL_LABEL;
  }
  if (patch.appearance !== undefined) {
    if (!isRecord(patch.appearance)) throw new RpcError('BAD_REQUEST', 'settings.appearance must be an object');
    if (patch.appearance.icon !== undefined) {
      const icon = asString(patch.appearance.icon, 'settings.appearance.icon').trim();
      if (!icon || icon.length > 40) throw new RpcError('BAD_REQUEST', 'Choose a valid project icon');
      next.appearance.icon = icon;
    }
    if (patch.appearance.color !== undefined) {
      const color = asString(patch.appearance.color, 'settings.appearance.color').trim();
      if (!color || color.length > 40) throw new RpcError('BAD_REQUEST', 'Choose a valid project color');
      next.appearance.color = color;
    }
  }
  if (patch.output !== undefined) {
    if (!isRecord(patch.output)) throw new RpcError('BAD_REQUEST', 'settings.output must be an object');
    for (const key of ['pullRequests', 'issues', 'reports'] as const) {
      if (patch.output[key] !== undefined) {
        if (typeof patch.output[key] !== 'boolean') {
          throw new RpcError('BAD_REQUEST', `settings.output.${key} must be a boolean`);
        }
        next.output[key] = patch.output[key] as boolean;
      }
    }
  }
  if (patch.previews !== undefined) next.previews = normalizePreviews(patch.previews, next.previews);
  return next;
}

function applyGoalsPatch(base: CloudProjectGoals, patch: unknown, now: string): CloudProjectGoals {
  if (!isRecord(patch)) throw new RpcError('BAD_REQUEST', 'goals must be an object');
  const next: CloudProjectGoals = { ...base, updatedAt: now, updatedBy: 'you' };
  if (patch.text !== undefined) {
    const text = asString(patch.text, 'goals.text');
    const problem = validateGoalText(text, base.maxBytes);
    if (problem) throw new RpcError('BAD_REQUEST', problem);
    next.text = text;
  }
  if (patch.metrics !== undefined) next.metrics = normalizeMetrics(patch.metrics);
  if (patch.updatedBy === 'you' || patch.updatedBy === 'agent' || patch.updatedBy === null) {
    next.updatedBy = patch.updatedBy;
  }
  return next;
}

function rowToProject(row: CloudProjectRow): CloudProject {
  const now = new Date(0).toISOString();
  const defaults = createDefaultSettings(now, { name: row.id });
  const settings = { ...defaults, ...parseJson<Partial<CloudProjectSettings>>(row.settings, {}) };
  settings.appearance = { ...defaults.appearance, ...(settings.appearance ?? {}) };
  settings.output = { ...defaults.output, ...(settings.output ?? {}) };
  settings.previews = { ...defaults.previews, ...(settings.previews ?? {}) };
  if (!Array.isArray(settings.repositories)) settings.repositories = [];
  const goals = { ...createDefaultGoals(), ...parseJson<Partial<CloudProjectGoals>>(row.goals, {}) };
  if (!Array.isArray(goals.metrics)) goals.metrics = [];
  return { id: row.id, repo: row.repo, agent: row.agent, goals, settings };
}

function readRepositories(db: DatabaseSync): string[] {
  try {
    const rows = db.prepare('SELECT owner, name FROM repositories ORDER BY updated_at DESC LIMIT 8').all() as Array<{
      owner?: unknown;
      name?: unknown;
    }>;
    const names = rows
      .map((row) => {
        const owner = typeof row.owner === 'string' ? row.owner.trim() : '';
        const name = typeof row.name === 'string' ? row.name.trim() : '';
        if (!name) return '';
        if (owner && name.includes('/')) return name;
        return owner ? `${owner}/${name}` : name;
      })
      .filter((name) => name && REPO_PATTERN.test(name));
    return names;
  } catch {
    return [];
  }
}

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const { db, bus } = deps as CloudProjectsDeps;

  const emitChange = (event: CloudProjectChangeEvent): void => {
    bus?.broadcast(CLOUD_PROJECT_CHANGED_EVENT, event);
  };

  const selectAll = (): CloudProjectRow[] =>
    db.prepare('SELECT id, repo, agent, goals, settings FROM cloud_projects ORDER BY repo COLLATE NOCASE ASC, agent COLLATE NOCASE ASC').all() as unknown as CloudProjectRow[];

  const selectById = (id: string): CloudProjectRow | undefined =>
    db.prepare('SELECT id, repo, agent, goals, settings FROM cloud_projects WHERE id = ?').get(id) as unknown as CloudProjectRow | undefined;

  const insertProject = (project: CloudProject): void => {
    db.prepare('INSERT INTO cloud_projects (id, repo, agent, goals, settings) VALUES (?, ?, ?, ?, ?)').run(
      project.id,
      project.repo,
      project.agent,
      JSON.stringify(project.goals),
      JSON.stringify(project.settings),
    );
  };

  const seedDemoProjects = (): void => {
    const marker = db.prepare('SELECT value FROM settings WHERE key = ?').get(SEED_MARKER_KEY) as { value?: string } | undefined;
    if (marker) return;
    const existing = db.prepare('SELECT COUNT(*) AS n FROM cloud_projects').get() as { n: number };
    if (existing.n > 0) {
      db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(SEED_MARKER_KEY, JSON.stringify(true));
      return;
    }
    const fromTable = readRepositories(db);
    const repositories = fromTable.length > 0 ? fromTable : FALLBACK_REPOSITORIES;
    const primary = repositories[0];
    const secondary = repositories[1] ?? primary;
    const tertiary = repositories[2] ?? primary;
    const now = new Date().toISOString();

    const demos: CloudProject[] = [
      {
        id: cloudProjectId(primary, 'copilot'),
        repo: primary,
        agent: 'copilot',
        goals: createDefaultGoals({
          text: 'Ship improvements customers love. Keep checkout reliable with no failed payouts and a p95 response under 2s.',
          updatedAt: now,
          updatedBy: 'you',
          metrics: [
            { id: 'metric-success', name: 'Success rate', metric: 'success_rate', target: 95, window: 'week', unit: '%' },
            {
              id: 'metric-merged',
              name: 'Pull requests merged a day',
              metric: 'pull_requests_merged_per_day',
              target: 2,
              window: 'day',
              unit: 'per_day',
            },
          ],
        }),
        settings: createDefaultSettings(now, {
          name: deriveProjectName(primary, 'copilot'),
          description: 'Keeps the main branch healthy and ships customer-facing fixes.',
          repositories: [primary],
          autonomy: 'self_manage',
          instruction: 'Prefer small pull requests with a clear test plan. Ask before changing public APIs.',
          workerLimit: 3,
          goalLabel: 'copilot',
        }),
      },
      {
        id: cloudProjectId(primary, 'reviewer'),
        repo: primary,
        agent: 'reviewer',
        goals: createDefaultGoals({
          text: 'Review incoming pull requests within the day and flag risky changes before they merge.',
          updatedAt: now,
          updatedBy: 'agent',
          metrics: [
            { id: 'metric-completed', name: 'Completed runs', metric: 'completed_runs', target: 10, window: 'week', unit: 'count' },
          ],
        }),
        settings: createDefaultSettings(now, {
          name: deriveProjectName(primary, 'reviewer'),
          description: 'Reviews pull requests and leaves a concise summary on each one.',
          repositories: [primary, secondary],
          autonomy: 'propose',
          instruction: '',
          workerLimit: 2,
          goalLabel: 'review',
          appearance: { icon: 'shield', color: 'purple' },
        }),
      },
      {
        id: cloudProjectId(secondary, 'copilot'),
        repo: secondary,
        agent: 'copilot',
        goals: createDefaultGoals({
          text: 'Triage new issues, reproduce bugs and propose fixes for the most reported ones.',
          updatedAt: null,
          updatedBy: null,
          metrics: [
            { id: 'metric-failed', name: 'Failed runs', metric: 'failed_runs', target: 0, window: 'week', unit: 'count' },
          ],
        }),
        settings: createDefaultSettings(now, {
          name: deriveProjectName(secondary, 'copilot'),
          description: 'Triages issues and keeps labels and milestones up to date.',
          repositories: [secondary, tertiary],
          autonomy: 'propose',
          instruction: 'Label bugs with area and priority. Link duplicate issues instead of closing them.',
          workerLimit: 1,
          goalLabel: 'triage',
          appearance: { icon: 'bug', color: 'green' },
          output: { pullRequests: true, issues: true, reports: true },
          previews: { recoveryNotice: 'needs-attention' },
        }),
      },
    ];
    for (const project of demos) insertProject(project);
    db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(SEED_MARKER_KEY, JSON.stringify(true));
  };

  registry.register('cloudProjects.list', () => {
    seedDemoProjects();
    return { projects: selectAll().map(rowToProject) };
  });

  registry.register('cloudProjects.get', (rawParams: unknown) => {
    seedDemoProjects();
    if (!isRecord(rawParams)) throw new RpcError('BAD_REQUEST', 'params must be an object');
    const id = asString(rawParams.id, 'id').trim();
    if (!id) throw new RpcError('BAD_REQUEST', 'id is required');
    const row = selectById(id);
    if (!row) throw new RpcError('NOT_FOUND', `Cloud project not found: ${id}`);
    return { project: rowToProject(row) };
  });

  registry.register('cloudProjects.create', (rawParams: unknown) => {
    seedDemoProjects();
    if (!isRecord(rawParams)) throw new RpcError('BAD_REQUEST', 'params must be an object');
    const params = rawParams as Partial<CloudProjectCreateParams> & Record<string, unknown>;
    const repo = normalizeRepo(params.repo);
    const agent = normalizeAgent(params.agent ?? CLOUD_PROJECT_DEFAULT_AGENT);
    const id = cloudProjectId(repo, agent);
    if (selectById(id)) {
      throw new RpcError('CONFLICT', `A cloud project for ${repo} with agent ${agent} already exists`);
    }
    const now = new Date().toISOString();
    let settings = createDefaultSettings(now, {
      name: deriveProjectName(repo, agent),
      repositories: [repo],
    });
    if (params.settings !== undefined) settings = applySettingsPatch(settings, params.settings, now);
    if (!settings.repositories.includes(repo)) settings.repositories = [repo, ...settings.repositories].slice(0, CLOUD_PROJECT_MAX_REPOSITORIES);
    let goals = createDefaultGoals({ updatedAt: now, updatedBy: 'you' });
    if (params.goals !== undefined) goals = applyGoalsPatch(goals, params.goals, now);
    const project: CloudProject = { id, repo, agent, goals, settings };
    insertProject(project);
    emitChange({ action: 'created', id, project });
    return { project };
  });

  registry.register('cloudProjects.update', (rawParams: unknown) => {
    seedDemoProjects();
    if (!isRecord(rawParams)) throw new RpcError('BAD_REQUEST', 'params must be an object');
    const { id: rawId, patch } = rawParams as Partial<CloudProjectUpdateParams> & Record<string, unknown>;
    const id = asString(rawId, 'id').trim();
    if (!id) throw new RpcError('BAD_REQUEST', 'id is required');
    const existingRow = selectById(id);
    if (!existingRow) throw new RpcError('NOT_FOUND', `Cloud project not found: ${id}`);
    if (!isRecord(patch)) throw new RpcError('BAD_REQUEST', 'patch must be an object');
    const typedPatch = patch as CloudProjectPatch;
    const existing = rowToProject(existingRow);
    const now = new Date().toISOString();

    const repo = typedPatch.repo !== undefined ? normalizeRepo(typedPatch.repo) : existing.repo;
    const agent = typedPatch.agent !== undefined ? normalizeAgent(typedPatch.agent) : existing.agent;
    const nextId = cloudProjectId(repo, agent);
    if (nextId !== id && selectById(nextId)) {
      throw new RpcError('CONFLICT', `A cloud project for ${repo} with agent ${agent} already exists`);
    }
    const goals = typedPatch.goals !== undefined ? applyGoalsPatch(existing.goals, typedPatch.goals, now) : existing.goals;
    const settings =
      typedPatch.settings !== undefined
        ? applySettingsPatch(existing.settings, typedPatch.settings, now)
        : { ...existing.settings, updatedAt: now };
    if (typedPatch.repo !== undefined || typedPatch.agent !== undefined) {
      settings.repositories = settings.repositories.filter((item) => item !== existing.repo);
      if (!settings.repositories.includes(repo)) settings.repositories = [repo, ...settings.repositories].slice(0, CLOUD_PROJECT_MAX_REPOSITORIES);
    }

    const project: CloudProject = { id: nextId, repo, agent, goals, settings };
    db.prepare('UPDATE cloud_projects SET id = ?, repo = ?, agent = ?, goals = ?, settings = ? WHERE id = ?').run(
      project.id,
      project.repo,
      project.agent,
      JSON.stringify(project.goals),
      JSON.stringify(project.settings),
      id,
    );
    emitChange({ action: 'updated', id: nextId, project });
    return { project };
  });

  registry.register('cloudProjects.delete', (rawParams: unknown) => {
    seedDemoProjects();
    if (!isRecord(rawParams)) throw new RpcError('BAD_REQUEST', 'params must be an object');
    const id = asString((rawParams as Partial<CloudProjectDeleteParams>).id, 'id').trim();
    if (!id) throw new RpcError('BAD_REQUEST', 'id is required');
    const existing = selectById(id);
    if (!existing) throw new RpcError('NOT_FOUND', `Cloud project not found: ${id}`);
    db.prepare('DELETE FROM cloud_projects WHERE id = ?').run(id);
    emitChange({ action: 'deleted', id });
    return { id, deleted: true };
  });
}

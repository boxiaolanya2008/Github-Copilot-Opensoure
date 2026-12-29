import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { RpcError } from '@copilot-rebuild/shared';
import {
  createDefaultWorkspaceLayout,
  isWorkspaceStatus,
  normalizeWorkspaceLayout,
  parseWorkspaceLayout,
  type Workspace,
  type WorkspaceChangedEvent,
  type WorkspaceStatus,
} from '@copilot-rebuild/shared';
import type { CommandContext, CommandRegistry } from '../registry';

export interface WorkspaceCommandDeps {
  db: DatabaseSync;
}

const CLOSED_STATUSES: WorkspaceStatus[] = ['closed', 'archived'];

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new RpcError('BAD_REQUEST', `${label} must be an object`);
  }
  return value as Record<string, unknown>;
}

function requireId(value: unknown): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new RpcError('BAD_REQUEST', 'Workspace id is required');
  }
  return value.trim();
}

function requireNonEmptyString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new RpcError('BAD_REQUEST', `${field} must be a non-empty string`);
  }
  return value.trim();
}

function slugSegment(value: string): string {
  return value.trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'workspace';
}

function rowToWorkspace(row: Record<string, unknown>): Workspace {
  const status = isWorkspaceStatus(row.status) ? row.status : 'ready';
  return {
    id: String(row.id ?? ''),
    repositoryId: String(row.repo_id ?? ''),
    name: String(row.name ?? ''),
    branch: String(row.branch ?? 'main'),
    path: String(row.path ?? ''),
    status,
    layout: parseWorkspaceLayout(typeof row.layout === 'string' ? row.layout : null),
    createdAt: String(row.created_at ?? ''),
  };
}

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const { db } = deps as WorkspaceCommandDeps;

  const selectById = (id: string): Workspace | null => {
    const row = db.prepare('SELECT * FROM workspaces WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    return row ? rowToWorkspace(row) : null;
  };

  const requireWorkspace = (id: string): Workspace => {
    const workspace = selectById(id);
    if (!workspace) throw new RpcError('NOT_FOUND', `Workspace not found: ${id}`);
    return workspace;
  };

  const broadcast = (ctx: CommandContext, event: WorkspaceChangedEvent): void => {
    ctx.broadcast('workspaces.changed', event);
  };

  registry.register('workspaces.list', (_params, _ctx) => {
    const rows = db
      .prepare(
        `SELECT * FROM workspaces
         ORDER BY CASE WHEN status IN ('closed', 'archived') THEN 1 ELSE 0 END, created_at DESC`,
      )
      .all() as Record<string, unknown>[];
    return rows.map(rowToWorkspace);
  });

  registry.register('workspaces.get', (params, _ctx) => {
    const { id } = asRecord(params, 'params');
    return requireWorkspace(requireId(id));
  });

  registry.register('workspaces.open', (params, ctx) => {
    const { repoId, branch } = asRecord(params, 'params');
    const normalizedRepoId = requireNonEmptyString(repoId, 'repoId');
    const repo = db.prepare('SELECT * FROM repositories WHERE id = ?').get(normalizedRepoId) as
      | Record<string, unknown>
      | undefined;

    const defaultBranch =
      typeof repo?.default_branch === 'string' && repo.default_branch.trim().length > 0
        ? repo.default_branch.trim()
        : 'main';
    const requestedBranch = typeof branch === 'string' && branch.trim().length > 0 ? branch.trim() : defaultBranch;

    const existing = db
      .prepare(
        `SELECT * FROM workspaces
         WHERE repo_id = ? AND branch = ? AND status NOT IN ('closed', 'archived')
         ORDER BY created_at DESC LIMIT 1`,
      )
      .get(normalizedRepoId, requestedBranch) as Record<string, unknown> | undefined;
    if (existing) return rowToWorkspace(existing);

    const repoName =
      typeof repo?.name === 'string' && repo.name.trim().length > 0
        ? repo.name.trim()
        : normalizedRepoId.split('/').filter(Boolean).pop() || normalizedRepoId;
    const owner = typeof repo?.owner === 'string' && repo.owner.trim().length > 0 ? repo.owner.trim() : null;

    const id = `ws-${randomUUID().slice(0, 8)}`;
    const createdAt = new Date().toISOString();
    const path = owner
      ? `~/Copilot/workspaces/${slugSegment(owner)}/${slugSegment(repoName)}/${slugSegment(requestedBranch)}`
      : `~/Copilot/workspaces/${slugSegment(repoName)}/${slugSegment(requestedBranch)}`;
    const layout = createDefaultWorkspaceLayout();

    db.prepare(
      `INSERT INTO workspaces (id, repo_id, name, branch, path, status, layout, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, normalizedRepoId, repoName, requestedBranch, path, 'ready', JSON.stringify(layout), createdAt);

    const workspace: Workspace = {
      id,
      repositoryId: normalizedRepoId,
      name: repoName,
      branch: requestedBranch,
      path,
      status: 'ready',
      layout,
      createdAt,
    };
    broadcast(ctx, { type: 'opened', workspace });
    return workspace;
  });

  registry.register('workspaces.close', (params, ctx) => {
    const { id } = asRecord(params, 'params');
    const workspace = requireWorkspace(requireId(id));
    if (CLOSED_STATUSES.includes(workspace.status)) return workspace;

    db.prepare('UPDATE workspaces SET status = ? WHERE id = ?').run('closed', workspace.id);
    const updated = requireWorkspace(workspace.id);
    broadcast(ctx, { type: 'closed', workspace: updated });
    return updated;
  });

  registry.register('workspaces.update', (params, ctx) => {
    const { id, patch } = asRecord(params, 'params');
    const workspace = requireWorkspace(requireId(id));
    const fields = asRecord(patch, 'patch');

    const assignments: string[] = [];
    const values: Array<string> = [];

    if (fields.name !== undefined) {
      assignments.push('name = ?');
      values.push(requireNonEmptyString(fields.name, 'patch.name'));
    }
    if (fields.branch !== undefined) {
      assignments.push('branch = ?');
      values.push(requireNonEmptyString(fields.branch, 'patch.branch'));
    }
    if (fields.path !== undefined) {
      assignments.push('path = ?');
      values.push(requireNonEmptyString(fields.path, 'patch.path'));
    }
    if (fields.status !== undefined) {
      if (!isWorkspaceStatus(fields.status)) {
        throw new RpcError('BAD_REQUEST', `Unknown workspace status: ${String(fields.status)}`);
      }
      assignments.push('status = ?');
      values.push(fields.status);
    }
    if (fields.layout !== undefined) {
      asRecord(fields.layout, 'patch.layout');
      assignments.push('layout = ?');
      values.push(JSON.stringify(normalizeWorkspaceLayout(fields.layout)));
    }

    if (assignments.length === 0) {
      throw new RpcError('BAD_REQUEST', 'No updatable workspace fields were provided');
    }

    db.prepare(`UPDATE workspaces SET ${assignments.join(', ')} WHERE id = ?`).run(...values, workspace.id);
    const updated = requireWorkspace(workspace.id);
    broadcast(ctx, { type: 'updated', workspace: updated });
    return updated;
  });

  registry.register('workspaces.saveLayout', (params, ctx) => {
    const { id, layout } = asRecord(params, 'params');
    const workspace = requireWorkspace(requireId(id));
    asRecord(layout, 'layout');
    const normalized = normalizeWorkspaceLayout(layout);

    db.prepare('UPDATE workspaces SET layout = ? WHERE id = ?').run(JSON.stringify(normalized), workspace.id);
    const updated = requireWorkspace(workspace.id);
    broadcast(ctx, { type: 'layout', workspace: updated });
    return updated;
  });
}

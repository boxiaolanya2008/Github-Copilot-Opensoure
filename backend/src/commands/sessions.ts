import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  RpcError,
  DEFAULT_SESSION_MODEL,
  SESSION_EVENT_NAMES,
  SESSION_RPC,
  isKnownSessionStatus,
  normalizeSessionTitle,
  type Message,
  type MessageKind,
  type MessageRole,
  type Session,
  type SessionFilter,
  type SessionPatch,
  type SessionStatus,
  type SessionsCancelParams,
  type SessionsCancelResult,
  type SessionsCreateParams,
  type SessionsCreateResult,
  type SessionsDeleteParams,
  type SessionsDeleteResult,
  type SessionsGetParams,
  type SessionsGetResult,
  type SessionsListParams,
  type SessionsListResult,
  type SessionsModelsResult,
  type SessionsSendMessageParams,
  type SessionsSendMessageResult,
  type SessionsUpdatedEvent,
  type SessionsUpdateParams,
  type SessionsUpdateResult,
} from '@copilot-rebuild/shared';
import { createAgentEngine, type AgentEngine } from '../engine';
import type { CommandContext, CommandRegistry } from '../registry';

export interface SessionsCommandDeps {
  db: DatabaseSync;
  bus?: { broadcast: (method: string, params?: unknown) => void };
  engine?: AgentEngine;
}

interface SessionRow {
  id: string;
  title: string | null;
  model: string | null;
  status: string | null;
  workspace_id: string | null;
  repo_id: string | null;
  created_at: string;
  updated_at: string;
  message_count?: number;
}

interface MessageRow {
  id: string;
  session_id: string;
  role: string;
  content: string;
  kind: string | null;
  tool_name: string | null;
  created_at: string;
}

const ROLES: MessageRole[] = ['user', 'assistant', 'tool', 'system'];
const KINDS: MessageKind[] = ['text', 'tool-call', 'tool-result', 'status', 'plan', 'error'];

function toSession(row: SessionRow): Session {
  return {
    id: row.id,
    title: normalizeSessionTitle(row.title),
    model: row.model || DEFAULT_SESSION_MODEL,
    status: isKnownSessionStatus(row.status) ? row.status : 'idle',
    workspaceId: row.workspace_id ?? null,
    repoId: row.repo_id ?? null,
    messageCount: Number(row.message_count ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toMessage(row: MessageRow): Message {
  const role = ROLES.includes(row.role as MessageRole) ? (row.role as MessageRole) : 'assistant';
  const kind = KINDS.includes((row.kind ?? '') as MessageKind) ? (row.kind as MessageKind) : 'text';
  return {
    id: row.id,
    sessionId: row.session_id,
    role,
    content: row.content,
    kind,
    toolName: row.tool_name ?? null,
    createdAt: row.created_at,
  };
}

function publish(ctx: CommandContext, method: string, params: unknown): void {
  if (typeof ctx.broadcast === 'function') ctx.broadcast(method, params);
  else ctx.emit(method, params);
}

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const { db, bus } = deps as SessionsCommandDeps;
  let engine: AgentEngine | null = (deps as SessionsCommandDeps).engine ?? null;

  function getEngine(ctx: CommandContext): AgentEngine {
    if (!engine) {
      engine = createAgentEngine({
        db,
        broadcast: bus?.broadcast ?? ((method, params) => publish(ctx, method, params)),
      });
    }
    return engine;
  }

  const sessionSelect = `
    SELECT s.*, (SELECT COUNT(*) FROM messages m WHERE m.session_id = s.id) AS message_count
    FROM sessions s
  `;

  function findSessionRow(id: string): SessionRow | undefined {
    return db.prepare(`${sessionSelect} WHERE s.id = ?`).get(id) as SessionRow | undefined;
  }

  function requireSession(id: string): SessionRow {
    const row = findSessionRow(id);
    if (!row) throw new RpcError('NOT_FOUND', `Session not found: ${id}`);
    return row;
  }

  function listSessionMessages(sessionId: string): Message[] {
    const rows = db
      .prepare('SELECT * FROM messages WHERE session_id = ? ORDER BY created_at ASC, rowid ASC')
      .all(sessionId) as unknown as MessageRow[];
    return rows.map(toMessage);
  }

  registry.register<SessionsListParams, SessionsListResult>(SESSION_RPC.list, (params) => {
    const filter: SessionFilter = params?.filter ?? {};
    const clauses: string[] = [];
    const values: Array<string | null> = [];

    if (filter.status && filter.status !== 'all') {
      clauses.push('s.status = ?');
      values.push(filter.status);
    }
    if (filter.workspaceId) {
      clauses.push('s.workspace_id = ?');
      values.push(filter.workspaceId);
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db
      .prepare(`${sessionSelect} ${where} ORDER BY s.updated_at DESC, s.rowid DESC`)
      .all(...values) as unknown as SessionRow[];
    const query = filter.query?.trim().toLowerCase() ?? '';
    const sessions = rows
      .map(toSession)
      .filter((session) => {
        if (!query) return true;
        return (
          session.title.toLowerCase().includes(query) ||
          session.model.toLowerCase().includes(query) ||
          session.id.toLowerCase().includes(query)
        );
      });
    return { sessions };
  });

  registry.register<SessionsGetParams, SessionsGetResult>(SESSION_RPC.get, (params) => {
    const id = params?.id;
    if (!id) throw new RpcError('BAD_REQUEST', 'sessions.get requires an id');
    const session = toSession(requireSession(id));
    return { session, messages: listSessionMessages(id) };
  });

  registry.register<SessionsCreateParams, SessionsCreateResult>(SESSION_RPC.create, (params, ctx) => {
    const now = new Date().toISOString();
    const id = `ses-${randomUUID().slice(0, 12)}`;
    const title = normalizeSessionTitle(params?.title);
    const model = params?.model?.trim() || DEFAULT_SESSION_MODEL;
    const workspaceId = params?.workspaceId ?? null;
    const repoId = params?.repoId ?? null;
    db.prepare(
      'INSERT INTO sessions (id, title, model, status, workspace_id, repo_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(id, title, model, 'idle', workspaceId, repoId, now, now);
    const session: Session = {
      id,
      title,
      model,
      status: 'idle',
      workspaceId,
      repoId,
      messageCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    publish(ctx, SESSION_EVENT_NAMES.updated, { session } satisfies SessionsUpdatedEvent);
    return { session };
  });

  registry.register<SessionsUpdateParams, SessionsUpdateResult>(SESSION_RPC.update, (params, ctx) => {
    const id = params?.id;
    if (!id) throw new RpcError('BAD_REQUEST', 'sessions.update requires an id');
    const current = requireSession(id);
    const patch: SessionPatch = params?.patch ?? {};
    const nextTitle = patch.title !== undefined ? normalizeSessionTitle(patch.title) : current.title;
    const nextModel =
      patch.model !== undefined ? patch.model.trim() || current.model || DEFAULT_SESSION_MODEL : current.model;
    const nextStatus: SessionStatus =
      patch.status !== undefined && isKnownSessionStatus(patch.status)
        ? patch.status
        : isKnownSessionStatus(current.status)
          ? current.status
          : 'idle';
    const nextWorkspace = patch.workspaceId !== undefined ? patch.workspaceId : current.workspace_id;
    const nextRepo = patch.repoId !== undefined ? patch.repoId : current.repo_id;
    const updatedAt = new Date().toISOString();

    if (engine?.isRunning(id) && nextStatus !== 'working') engine.cancelRun(id);

    db.prepare(
      'UPDATE sessions SET title = ?, model = ?, status = ?, workspace_id = ?, repo_id = ?, updated_at = ? WHERE id = ?',
    ).run(nextTitle, nextModel, nextStatus, nextWorkspace, nextRepo, updatedAt, id);

    const session = toSession({
      ...current,
      title: nextTitle,
      model: nextModel,
      status: nextStatus,
      workspace_id: nextWorkspace,
      repo_id: nextRepo,
      updated_at: updatedAt,
    });
    publish(ctx, SESSION_EVENT_NAMES.updated, { session } satisfies SessionsUpdatedEvent);
    return { session };
  });

  registry.register<SessionsDeleteParams, SessionsDeleteResult>(SESSION_RPC.delete, (params, ctx) => {
    const id = params?.id;
    if (!id) throw new RpcError('BAD_REQUEST', 'sessions.delete requires an id');
    requireSession(id);
    if (engine?.isRunning(id)) engine.cancelRun(id);
    db.prepare('DELETE FROM messages WHERE session_id = ?').run(id);
    db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
    publish(ctx, SESSION_EVENT_NAMES.deleted, { id });
    return { id, deleted: true };
  });

  registry.register<void, SessionsModelsResult>(SESSION_RPC.models, (_params, ctx) => ({
    models: getEngine(ctx).listModels().map((model) => ({
      id: model.id,
      label: model.name,
      description: model.description,
      provider: model.provider,
    })),
  }));

  registry.register<SessionsSendMessageParams, SessionsSendMessageResult>(SESSION_RPC.sendMessage, (params, ctx) => {
    const sessionId = params?.sessionId;
    const text = typeof params?.text === 'string' ? params.text.trim() : '';
    if (!sessionId) throw new RpcError('BAD_REQUEST', 'sessions.sendMessage requires a sessionId');
    if (!text) throw new RpcError('BAD_REQUEST', 'Message text is required');
    requireSession(sessionId);
    return getEngine(ctx).startRun(sessionId, text, { attachments: params?.attachments });
  });

  registry.register<SessionsCancelParams, SessionsCancelResult>(SESSION_RPC.cancel, (params, ctx) => {
    const sessionId = params?.sessionId;
    if (!sessionId) throw new RpcError('BAD_REQUEST', 'sessions.cancel requires a sessionId');
    requireSession(sessionId);
    const activeEngine = engine;
    if (activeEngine?.isRunning(sessionId)) {
      activeEngine.cancelRun(sessionId);
    } else if (activeEngine) {
      const row = requireSession(sessionId);
      const status = toSession(row).status;
      if (status === 'working' || status === 'loading' || status === 'answer-required') {
        const updatedAt = new Date().toISOString();
        db.prepare('UPDATE sessions SET status = ?, updated_at = ? WHERE id = ?').run('interrupted', updatedAt, sessionId);
        const session = toSession({ ...row, status: 'interrupted', updated_at: updatedAt });
        publish(ctx, SESSION_EVENT_NAMES.updated, { session } satisfies SessionsUpdatedEvent);
        return { session };
      }
    }
    return { session: toSession(requireSession(sessionId)) };
  });
}

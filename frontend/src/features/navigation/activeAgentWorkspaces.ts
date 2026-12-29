import type { Session } from '@shared/domain/sessions';
import type { Workspace } from '@shared/domain/workspaces';

export interface AgentWorkspaceSummary {
  id: string;
  name: string;
}

const ACTIVE_SESSION_STATUSES: ReadonlySet<Session['status']> = new Set<Session['status']>(['working', 'loading']);
const INACTIVE_WORKSPACE_STATUSES: ReadonlySet<Workspace['status']> = new Set<Workspace['status']>(['archived', 'closed', 'missing']);

function pickLatestSessionByWorkspace(sessions: Session[]): Map<string, Session> {
  const latest = new Map<string, Session>();
  for (const session of sessions) {
    if (!session.workspaceId || !ACTIVE_SESSION_STATUSES.has(session.status)) continue;
    const current = latest.get(session.workspaceId);
    if (!current || Date.parse(session.updatedAt) > Date.parse(current.updatedAt)) {
      latest.set(session.workspaceId, session);
    }
  }
  return latest;
}

export function getActiveAgentWorkspaces(workspaces: Workspace[], sessions: Session[]): AgentWorkspaceSummary[] {
  const activeSessions = pickLatestSessionByWorkspace(sessions);
  if (activeSessions.size === 0) return [];
  const workspaceById = new Map(workspaces.map((workspace) => [workspace.id, workspace]));
  const summaries: AgentWorkspaceSummary[] = [];
  for (const workspaceId of activeSessions.keys()) {
    const workspace = workspaceById.get(workspaceId);
    if (!workspace || INACTIVE_WORKSPACE_STATUSES.has(workspace.status)) continue;
    summaries.push({ id: workspace.id, name: workspace.name });
  }
  return summaries.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export function hasActiveAgentWorkspaces(workspaces: Workspace[], sessions: Session[]): boolean {
  return getActiveAgentWorkspaces(workspaces, sessions).length > 0;
}

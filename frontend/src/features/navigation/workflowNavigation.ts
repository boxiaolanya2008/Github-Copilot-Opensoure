import { chatPath, workspacePath } from './paths';

export type WorkflowRunNavigationReason =
  | 'session_pending'
  | 'session_missing'
  | 'workspace_loading'
  | 'workspace_reused'
  | 'session_deleted'
  | 'workspace_deleted'
  | 'workspace_worktree_missing'
  | 'session_archived'
  | 'workspace_archived';

export const WORKFLOW_RUN_REASON_LABELS: Record<WorkflowRunNavigationReason, string> = {
  session_pending: 'Preparing session',
  session_missing: 'No session for this run',
  workspace_loading: 'Loading session',
  workspace_reused: 'Workspace used by a newer run',
  session_deleted: 'Session deleted',
  workspace_deleted: 'Session deleted',
  workspace_worktree_missing: 'Session files missing',
  session_archived: 'Session archived',
  workspace_archived: 'Session archived',
};

export interface WorkflowRunTarget {
  id: string;
  sessionId?: string | null;
  workspaceId?: string | null;
  status?: string | null;
}

export function describeWorkflowRunReason(reason: WorkflowRunNavigationReason): string {
  return WORKFLOW_RUN_REASON_LABELS[reason];
}

export function isArchivedRunReason(reason: WorkflowRunNavigationReason): boolean {
  return reason === 'session_archived' || reason === 'workspace_archived';
}

export function resolveWorkflowRunPath(run: WorkflowRunTarget): string | null {
  if (run.sessionId) return chatPath(run.sessionId);
  if (run.status === 'pending' || run.status === 'running') return null;
  return run.workspaceId ? workspacePath(run.workspaceId) : null;
}

export function pickLatestRunForTarget<T extends { sessionId?: string | null; workspaceId?: string | null; startedAt: string }>(
  runs: T[],
  targetField: 'session' | 'workspace',
  targetId: string,
): T | undefined {
  return runs.reduce<T | undefined>((latest, run) => {
    const matches = targetField === 'workspace' ? run.workspaceId === targetId : run.sessionId === targetId;
    if (!matches) return latest;
    if (!latest || Date.parse(run.startedAt) > Date.parse(latest.startedAt)) return run;
    return latest;
  }, undefined);
}

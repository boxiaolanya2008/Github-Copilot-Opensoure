export type WorkflowRunUnavailableReason =
  | 'session_pending'
  | 'session_missing'
  | 'workspace_loading'
  | 'workspace_reused'
  | 'session_deleted'
  | 'workspace_deleted'
  | 'workspace_worktree_missing'
  | 'session_archived'
  | 'workspace_archived';

export interface WorkflowRunSummary {
  id: string;
  taskId?: string;
  workflowId?: string;
  workspaceId?: string;
  sessionId?: string;
  status: 'pending' | 'running' | 'succeeded' | 'failed' | 'cancelled' | string;
  startedAt: string;
  sessionExists?: boolean;
  sessionArchivedAt?: string;
  workspaceExists?: boolean;
  workspaceWorktreeMissing?: boolean;
  workspaceArchivedAt?: string;
  takenOverAt?: string;
  sessionType?: string;
  workflowTakenOverAt?: string;
  errorMessage?: string;
}

const TRUST_REPOSITORY_ERROR_MESSAGE = 'Trust this repository to run this automation with Allow All';

export function isFailedAutomationTrustRun(run: WorkflowRunSummary): boolean {
  return run.status === 'failed' && run.errorMessage === TRUST_REPOSITORY_ERROR_MESSAGE;
}

export interface WorkflowTaskSummary {
  id: string;
  workspaceId?: string;
  workflowId?: string | null;
  workflowTakenOverAt?: string;
  sessionType?: string;
}

export interface WorkspaceSummary {
  id: string;
  archivedAt?: string | null;
}

export interface WorkflowSessionSummary {
  id: string;
  workspaceId?: string;
  status?: string;
  startedAt: string;
}

export type RunPanelTarget =
  | { kind: 'chat'; sessionId: string }
  | { kind: 'workspace'; workspaceId: string };

const UNAVAILABLE_REASON_LABELS: Record<WorkflowRunUnavailableReason, string> = {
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

export function describeWorkflowRunUnavailableReason(reason: WorkflowRunUnavailableReason): string {
  return UNAVAILABLE_REASON_LABELS[reason];
}

export function isArchivedRunReason(reason: WorkflowRunUnavailableReason): boolean {
  return reason === 'session_archived' || reason === 'workspace_archived';
}

export function findLatestRunByWorkspace(runs: Iterable<WorkflowRunSummary>): Map<string, WorkflowRunSummary> {
  const latest = new Map<string, WorkflowRunSummary>();
  for (const run of runs) {
    if (!run.workspaceId || (!run.sessionId && run.status !== 'pending' && run.status !== 'running')) continue;
    const existing = latest.get(run.workspaceId);
    if (!existing || Date.parse(run.startedAt) > Date.parse(existing.startedAt)) {
      latest.set(run.workspaceId, run);
    }
  }
  return latest;
}

export function getWorkspaceArchivalReason(run: WorkflowRunSummary): WorkflowRunUnavailableReason | null {
  if (run.workspaceId !== undefined && run.workspaceExists === false) return 'workspace_deleted';
  if (run.workspaceWorktreeMissing === true) return 'workspace_worktree_missing';
  if (run.workspaceArchivedAt === undefined) return null;
  return 'workspace_archived';
}

export function isWorkspaceReused(
  run: WorkflowRunSummary,
  latestWorkspaceRun: WorkflowRunSummary | undefined,
  workspaceSessionId: string | undefined,
): boolean {
  return Boolean(
    (workspaceSessionId && run.sessionId !== workspaceSessionId) ||
      (latestWorkspaceRun &&
        run.id !== latestWorkspaceRun.id &&
        run.workspaceId !== undefined &&
        run.workspaceId === latestWorkspaceRun.workspaceId),
  );
}

export function getRunSessionUnavailableReason(
  run: WorkflowRunSummary,
  latestWorkspaceRun?: WorkflowRunSummary,
  workspaceSessionId?: string,
): WorkflowRunUnavailableReason | null {
  if (run.sessionExists === false) return 'session_deleted';
  const workspaceReason = getWorkspaceArchivalReason(run);
  if (workspaceReason !== null) return workspaceReason;
  if (run.sessionArchivedAt === undefined) {
    return isWorkspaceReused(run, latestWorkspaceRun, workspaceSessionId) ? 'workspace_reused' : null;
  }
  return 'session_archived';
}

export function getRunUnavailableReason(
  run: WorkflowRunSummary,
  runs: Iterable<WorkflowRunSummary>,
  workspace: WorkspaceSummary | undefined,
  workspaceSessionId: string | undefined,
): WorkflowRunUnavailableReason | null {
  const latestWorkspaceRun =
    run.sessionId && run.workspaceId ? findLatestRunByWorkspace(runs).get(run.workspaceId) : undefined;
  const sessionReason =
    run.sessionId && run.workspaceId
      ? getRunSessionUnavailableReason(run, latestWorkspaceRun, workspaceSessionId)
      : null;
  if (sessionReason) return sessionReason;
  if (!run.sessionId) {
    return run.status === 'pending' || run.status === 'running' ? 'session_pending' : 'session_missing';
  }
  if (run.workspaceId) {
    if (!workspace) return 'workspace_loading';
    if (workspace.archivedAt != null) return 'workspace_archived';
    if (!workspaceSessionId) return 'workspace_loading';
  }
  return null;
}

export interface ResolveRunPanelOptions {
  currentWorkspace?: WorkspaceSummary & { workspaceId?: string };
  targetWorkspace?: (WorkspaceSummary & { workspaceId?: string }) | undefined;
  runs?: Iterable<WorkflowRunSummary>;
  workspaceSessionId?: string;
}

export function resolveRunPanelTarget(
  run: WorkflowRunSummary,
  options: ResolveRunPanelOptions = {},
): RunPanelTarget | null {
  const sessionId = run.sessionId;
  if (!sessionId && !run.workspaceId && isFailedAutomationTrustRun(run)) return null;
  if (run.workspaceId === undefined && sessionId !== undefined) {
    return getRunSessionUnavailableReason(run) === null ? { kind: 'chat', sessionId } : null;
  }
  const latestWorkspaceRun = options.runs ? findLatestRunByWorkspace(options.runs).get(run.workspaceId ?? '') : undefined;
  if (
    (sessionId && run.workspaceId && isWorkspaceReused(run, latestWorkspaceRun, options.workspaceSessionId)) ||
    getWorkspaceArchivalReason(run) !== null
  ) {
    return null;
  }
  const workspaceId = run.workspaceId ?? options.currentWorkspace?.workspaceId;
  const currentWorkspace = options.currentWorkspace;
  const targetWorkspace = options.targetWorkspace;
  if (!workspaceId || !targetWorkspace || targetWorkspace.archivedAt != null || !currentWorkspace) return null;
  if (
    currentWorkspace.id === run.id ||
    (run.workspaceId !== undefined && run.workspaceId !== targetWorkspace.workspaceId)
  ) {
    return null;
  }
  return { kind: 'workspace', workspaceId };
}

export function resolveTakenOverRunPath(
  run: WorkflowRunSummary,
  options: ResolveRunPanelOptions = {},
): string | null {
  if (run.takenOverAt == null) return null;
  const target = resolveRunPanelTarget(run, options);
  if (!target) return null;
  return target.kind === 'workspace' ? `/workspaces/${target.workspaceId}` : `/chats/${target.sessionId}`;
}

export function findLatestRunForTarget(
  runs: Iterable<WorkflowRunSummary>,
  targetKind: 'workspace' | 'chat',
  targetId: string,
): WorkflowRunSummary | undefined {
  let latest: WorkflowRunSummary | undefined;
  for (const run of runs) {
    const matches = targetKind === 'workspace' ? run.workspaceId === targetId : run.sessionId === targetId;
    if (matches && (!latest || Date.parse(run.startedAt) > Date.parse(latest.startedAt))) latest = run;
  }
  return latest;
}

export interface ResolveWorkflowRunOptions {
  runs: Iterable<WorkflowRunSummary>;
  tasks: Map<string, WorkflowTaskSummary>;
  workspaceSummaries: Map<string, WorkspaceSummary & { workspaceId?: string }>;
}

export function resolveWorkflowRunPath(
  taskId: string,
  runId: string | undefined,
  options: ResolveWorkflowRunOptions,
): string {
  const task = options.tasks.get(taskId);
  const runs = Array.from(options.runs);
  const run = runs.find((candidate) => candidate.id === runId);
  if (!run) return `/workflows/${taskId}`;
  const workspaceId = run.workspaceId ?? task?.workspaceId;
  const workspace = workspaceId ? options.workspaceSummaries.get(workspaceId) : undefined;
  const runUnavailable = getRunUnavailableReason(run, runs, workspace, undefined);
  if (run.sessionId && !runUnavailable) {
    return run.workspaceId ? `/workspaces/${run.workspaceId}` : `/chats/${run.sessionId}`;
  }
  return `/workflows/${taskId}/${run.id}`;
}

export function resolveWorkspaceOrWorkflowPath(
  kind: 'workspace' | 'chat',
  target: WorkspaceSummary | WorkflowRunSummary,
): string | null {
  const isWorkspaceTarget = kind === 'workspace';
  const workflowTarget = target as WorkflowRunSummary;
  const isWorkflowLike =
    !isWorkspaceTarget &&
    workflowTarget.workflowTakenOverAt == null &&
    (workflowTarget.workflowId != null || workflowTarget.sessionType === 'workflow');
  if (isWorkspaceTarget) return `/workspaces/${target.id}`;
  if (isWorkflowLike) return `/workflows/${target.id}`;
  return null;
}

export interface SessionExpectationStore {
  sessions: Map<string, unknown>;
  expectSession: (sessionId: string) => void;
  forgetExpectedSession: (sessionId: string) => void;
  requestSessionList?: () => void;
}

export function expectSessionForNavigation(store: SessionExpectationStore, sessionId: string): void {
  store.expectSession(sessionId);
  if (!store.sessions.has(sessionId)) store.requestSessionList?.();
  setTimeout(() => store.forgetExpectedSession(sessionId), 10000);
}

export interface RouterHistorySlice {
  history: string[];
  cursor: number;
  replace: (path: string, options?: { identityOnly?: boolean }) => void;
}

export function replaceHistoryEntryIfCurrent(
  history: RouterHistorySlice,
  pathname: string,
  nextPath: string,
): void {
  if (history.history[history.cursor] === pathname) history.replace(nextPath, { identityOnly: true });
}

export type SessionStatus =
  | 'answer-required'
  | 'failed'
  | 'interrupted'
  | 'paused'
  | 'working'
  | 'loading'
  | 'completed'
  | 'merge-ready'
  | 'agent-merge-updates'
  | 'idle';

export const SESSION_STATUS_PRIORITY: Record<SessionStatus, number> = {
  'answer-required': 0,
  failed: 1,
  interrupted: 2,
  paused: 3,
  working: 4,
  loading: 5,
  completed: 6,
  'merge-ready': 7,
  'agent-merge-updates': 8,
  idle: 9,
};

export const SESSION_STATUS_ORDER: SessionStatus[] = [
  'answer-required',
  'failed',
  'interrupted',
  'paused',
  'working',
  'loading',
  'completed',
  'merge-ready',
  'agent-merge-updates',
  'idle',
];

export const SESSION_STATUS_LABELS: Record<SessionStatus, string> = {
  'answer-required': 'Needs answer',
  failed: 'Failed',
  interrupted: 'Interrupted',
  paused: 'Paused',
  working: 'Working',
  loading: 'Loading',
  completed: 'Completed',
  'merge-ready': 'Merge ready',
  'agent-merge-updates': 'Agent merge updates',
  idle: 'Idle',
};

export type SessionStatusTone = 'danger' | 'warning' | 'accent' | 'success' | 'neutral' | 'purple';

export const SESSION_STATUS_TONES: Record<SessionStatus, SessionStatusTone> = {
  'answer-required': 'warning',
  failed: 'danger',
  interrupted: 'warning',
  paused: 'neutral',
  working: 'accent',
  loading: 'accent',
  completed: 'success',
  'merge-ready': 'success',
  'agent-merge-updates': 'purple',
  idle: 'neutral',
};

export function isKnownSessionStatus(value: unknown): value is SessionStatus {
  return typeof value === 'string' && value in SESSION_STATUS_PRIORITY;
}

export function sessionStatusLabel(status: SessionStatus): string {
  return SESSION_STATUS_LABELS[status] ?? status;
}

export function sessionStatusTone(status: SessionStatus): SessionStatusTone {
  return SESSION_STATUS_TONES[status] ?? 'neutral';
}

export function isSessionActive(status: SessionStatus): boolean {
  return status === 'working' || status === 'loading' || status === 'answer-required';
}

export function isSessionRunning(status: SessionStatus): boolean {
  return status === 'working' || status === 'loading';
}

export function combineSessionStatuses(statuses: SessionStatus[]): SessionStatus | null {
  let result: SessionStatus | null = null;
  for (const status of statuses) {
    if (result === null || SESSION_STATUS_PRIORITY[status] < SESSION_STATUS_PRIORITY[result]) {
      result = status;
    }
  }
  return result;
}

export type MessageRole = 'user' | 'assistant' | 'tool' | 'system';

export type MessageKind = 'text' | 'tool-call' | 'tool-result' | 'status' | 'plan' | 'error';

export type SessionAttachmentKind = 'file' | 'image' | 'paste' | 'reference';

export interface SessionAttachment {
  id: string;
  name: string;
  kind: SessionAttachmentKind;
  size?: number;
  path?: string;
}

export interface Session {
  id: string;
  title: string;
  model: string;
  status: SessionStatus;
  workspaceId: string | null;
  repoId: string | null;
  messageCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  sessionId: string;
  role: MessageRole;
  content: string;
  kind: MessageKind;
  toolName: string | null;
  createdAt: string;
  attachments?: SessionAttachment[];
}

export type SessionPatch = Partial<Pick<Session, 'title' | 'model' | 'status' | 'workspaceId' | 'repoId'>>;

export interface SessionFilter {
  query?: string;
  status?: SessionStatus | 'all';
  workspaceId?: string | null;
}

export const NEW_SESSION_TITLE = 'New session';
export const LEGACY_NEW_SESSION_TITLE = 'New chat';
export const DEFAULT_SESSION_MODEL = 'gpt-5.6-sol';

export interface SessionModelOption {
  id: string;
  label: string;
  description: string;
  provider?: string;
}

export const SESSION_MODEL_OPTIONS: SessionModelOption[] = [
  { id: 'auto', label: 'Auto', description: 'Automatically picks the best available model for the task', provider: 'github' },
  { id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol', description: 'Flagship reasoning model for complex refactors and multi-file changes', provider: 'openai' },
  { id: 'gpt-5.6-sol-fast', label: 'GPT-5.6 Sol Fast', description: 'Faster responses for iterative edits and quick follow-ups', provider: 'openai' },
  { id: 'gpt-5.6-terra', label: 'GPT-5.6 Terra', description: 'Balanced model for everyday coding tasks', provider: 'openai' },
  { id: 'claude-sonnet-4.6', label: 'Claude Sonnet 4.6', description: 'Balanced coding and review', provider: 'anthropic' },
];

export const SESSION_EMPTY_HINTS: string[] = [
  'This session is your scratch pad. Try things here.',
  'Sessions are a good place to think out loud.',
  'Type / to explore session commands.',
  'Pick a repository in the composer to reference its files with @.',
  'Drop a document into a session to get a summary or analysis.',
  'Need to write something? Describe it and iterate from there.',
  'Paste your bullet points and turn them into something polished.',
  'Paste some code to get help debugging, refactoring, or adding tests.',
  'Paste JSON and get types, a schema, or sample data back.',
  'Feeling stuck? Describe the problem and work through it together.',
];

export const SESSION_SLASH_COMMANDS: Array<{ command: string; description: string }> = [
  { command: '/plan', description: 'Draft an implementation plan before changing code' },
  { command: '/compact', description: 'Summarize older turns to free context' },
  { command: '/fix', description: 'Fix a problem in the current workspace' },
  { command: '/clear', description: 'Clear the current draft and start over' },
];

export function normalizeSessionTitle(title: string | null | undefined): string {
  const trimmed = (title ?? '').trim();
  if (!trimmed) return NEW_SESSION_TITLE;
  return trimmed.slice(0, 200);
}

export function sessionDisplayTitle(title: string | null | undefined): string {
  const trimmed = (title ?? '').trim();
  if (!trimmed || trimmed === LEGACY_NEW_SESSION_TITLE) return NEW_SESSION_TITLE;
  return trimmed;
}

export function deriveSessionTitle(prompt: string, maxLength = 60): string {
  const firstLine = prompt
    .replace(/\s+/g, ' ')
    .trim()
    .split(/[.?!\n]/)[0]
    .trim();
  if (!firstLine) return NEW_SESSION_TITLE;
  return firstLine.length > maxLength ? `${firstLine.slice(0, maxLength - 1)}…` : firstLine;
}

export function messageRoleLabel(role: MessageRole): string {
  switch (role) {
    case 'user':
      return 'You';
    case 'assistant':
      return 'Copilot';
    case 'tool':
      return 'Tool';
    case 'system':
      return 'System';
  }
}

export interface SessionPullRequestFact {
  kind: 'pull-request';
  state: 'open' | 'closed' | 'merged' | 'draft';
  mergeReady: boolean;
  agentMerge: boolean;
}

export type SessionFact =
  | SessionPullRequestFact
  | { kind: 'location'; category: string }
  | { kind: 'schedule' }
  | { kind: 'workflow' }
  | { kind: 'own-window' }
  | { kind: 'pinned' };

export const SESSION_RPC = {
  list: 'sessions.list',
  get: 'sessions.get',
  create: 'sessions.create',
  update: 'sessions.update',
  delete: 'sessions.delete',
  sendMessage: 'sessions.sendMessage',
  cancel: 'sessions.cancel',
  models: 'sessions.models',
} as const;

export type SessionRpcMethod = (typeof SESSION_RPC)[keyof typeof SESSION_RPC];

export const SESSION_EVENT_NAMES = {
  message: 'sessions.message',
  updated: 'sessions.updated',
  deleted: 'sessions.deleted',
  status: 'sessions.status',
  delta: 'sessions.delta',
} as const;

export interface SessionsListParams {
  filter?: SessionFilter;
}

export interface SessionsListResult {
  sessions: Session[];
}

export interface SessionsGetParams {
  id: string;
}

export interface SessionsGetResult {
  session: Session;
  messages: Message[];
}

export interface SessionsCreateParams {
  title?: string;
  model?: string;
  workspaceId?: string | null;
  repoId?: string | null;
}

export interface SessionsCreateResult {
  session: Session;
}

export interface SessionsUpdateParams {
  id: string;
  patch: SessionPatch;
}

export interface SessionsUpdateResult {
  session: Session;
}

export interface SessionsDeleteParams {
  id: string;
}

export interface SessionsDeleteResult {
  id: string;
  deleted: true;
}

export interface SessionsSendMessageParams {
  sessionId: string;
  text: string;
  attachments?: SessionAttachment[];
}

export interface SessionsSendMessageResult {
  session: Session;
  userMessage: Message;
  assistantMessage: Message | null;
}

export interface SessionsCancelParams {
  sessionId: string;
}

export interface SessionsCancelResult {
  session: Session;
}

export interface SessionsModelsResult {
  models: SessionModelOption[];
}

export interface SessionsMessageEvent {
  sessionId: string;
  message: Message;
}

export interface SessionsUpdatedEvent {
  session: Session;
}

export interface SessionsDeletedEvent {
  id: string;
}

export type SessionRunStatus = 'running' | 'done' | 'error' | 'cancelled';

export interface SessionsStatusEvent {
  sessionId: string;
  status: SessionRunStatus;
}

export interface SessionsDeltaEvent {
  sessionId: string;
  messageId: string;
  delta: string;
}

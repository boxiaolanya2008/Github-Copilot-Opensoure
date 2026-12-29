import {
  SESSION_STATUS_PRIORITY,
  type SessionPullRequestFact,
  type SessionStatus,
} from '@shared/domain/sessions';

export type SessionSurface = 'sidebar-row' | 'working-list' | 'palette' | 'recent' | 'folder' | 'tab' | 'grid';
export type SessionHoverGroup = 'ws' | 'composer-list-row' | 'side-chat-row' | 'task-row' | 'shell-row';
export type SessionSurfaceWidth = 'narrow' | 'wide';

export interface SessionFactInput {
  unread?: boolean;
  children?: SessionStatus[];
  pullRequest?: SessionPullRequestFact['state'];
  mergeReady?: boolean;
  agentMerge?: boolean;
  location?: string;
  scheduled?: boolean;
  workflowOwned?: boolean;
  ownWindow?: boolean;
  pinned?: boolean;
}

export type SessionFact =
  | { kind: 'pull-request'; state: NonNullable<SessionPullRequestFact['state']>; mergeReady: boolean; agentMerge: boolean }
  | { kind: 'location'; category: string }
  | { kind: 'schedule' }
  | { kind: 'workflow' }
  | { kind: 'own-window' }
  | { kind: 'pinned' };

export interface SessionStatusSource {
  status: SessionStatus;
  facts: SessionFactInput;
}

export interface SessionTrailingItemFact {
  kind: 'fact';
  fact: SessionFact;
}

export interface SessionTrailingItemLabel {
  kind: 'label';
}

export interface SessionTrailingItemActions {
  kind: 'actions';
}

export type SessionTrailingItem = SessionTrailingItemFact | SessionTrailingItemLabel | SessionTrailingItemActions;

export interface SessionTrailingEdge {
  kind: 'none' | 'status';
  mark?: SessionStatus;
}

export interface SessionTrailingLayout {
  leading: { kind: 'identity' | 'gap' | 'none' };
  inner: SessionTrailingItem[];
  edge: SessionTrailingEdge;
}

export const SESSION_WIDE_SURFACE_MIN_WIDTH = 240;

export function getSessionStatusPriority(status: SessionStatus): number {
  return SESSION_STATUS_PRIORITY[status];
}

export function applyWorkingPriority(status: SessionStatus, isWorking: boolean): SessionStatus {
  return isWorking && getSessionStatusPriority('working') < getSessionStatusPriority(status) ? 'working' : status;
}

const HOVER_SLOT_DEFAULTS: Partial<Record<SessionSurface, SessionTrailingItem | null>> = {
  'sidebar-row': { kind: 'label' },
  'working-list': { kind: 'actions' },
  palette: null,
  recent: null,
};

export const SESSION_SURFACE_FACT_LIMIT: Record<SessionSurfaceWidth, number> = {
  wide: 2,
  narrow: 1,
};

export const SESSION_TRAILING_SLOT_CLASSES: Record<SessionHoverGroup, { rest: string; hover: string }> = {
  ws: {
    rest: 'flex group-hover/ws:hidden group-focus-visible/ws:hidden group-data-[roving-focused=true]/ws:hidden group-has-[:focus-visible]/ws:hidden',
    hover: 'hidden group-hover/ws:flex group-focus-visible/ws:flex group-data-[roving-focused=true]/ws:flex group-has-[:focus-visible]/ws:flex',
  },
  'composer-list-row': {
    rest: 'flex group-hover/composer-list-row:hidden group-focus-within/composer-list-row:hidden [@media(hover:none)]:hidden',
    hover: 'flex sr-only group-hover/composer-list-row:not-sr-only group-focus-within/composer-list-row:not-sr-only [@media(hover:none)]:not-sr-only',
  },
  'side-chat-row': {
    rest: 'flex group-hover/side-chat-row:hidden group-focus-within/side-chat-row:hidden [@media(hover:none)]:hidden',
    hover: 'flex sr-only group-hover/side-chat-row:not-sr-only group-focus-within/side-chat-row:not-sr-only [@media(hover:none)]:not-sr-only',
  },
  'task-row': {
    rest: 'flex group-hover/task-row:hidden group-focus-within/task-row:hidden [@media(hover:none)]:hidden',
    hover: 'flex sr-only group-hover/task-row:not-sr-only group-focus-within/task-row:not-sr-only [@media(hover:none)]:not-sr-only',
  },
  'shell-row': {
    rest: 'flex group-hover/shell-row:hidden group-focus-within/shell-row:hidden [@media(hover:none)]:hidden',
    hover: 'flex sr-only group-hover/shell-row:not-sr-only group-focus-within/shell-row:not-sr-only [@media(hover:none)]:not-sr-only',
  },
};

export function resolveSurfaceWidth(width: number): SessionSurfaceWidth {
  return width < SESSION_WIDE_SURFACE_MIN_WIDTH ? 'narrow' : 'wide';
}

export function effectiveSessionStatus({ status, facts }: SessionStatusSource): { status: SessionStatus } | null {
  switch (status) {
    case 'answer-required':
    case 'failed':
    case 'interrupted':
    case 'paused':
    case 'working':
    case 'completed':
      return { status };
    case 'loading':
      return { status: 'working' };
    case 'merge-ready':
      return facts.unread ? { status: 'completed' } : null;
    case 'agent-merge-updates':
    case 'idle':
      return null;
  }
}

export function pickHighestPriorityStatus(statuses: SessionStatus[]): SessionStatus | null {
  let result: SessionStatus | null = null;
  for (const status of statuses) {
    if (result === null || getSessionStatusPriority(status) < getSessionStatusPriority(result)) result = status;
  }
  return result;
}

export function statusFromStatusLights(source: SessionStatusSource): SessionStatus | null {
  return effectiveSessionStatus(source)?.status ?? null;
}

export function pickHighestPriorityLight(sources: SessionStatusSource[]): SessionStatus | null {
  return pickHighestPriorityStatus(sources.map(statusFromStatusLights).filter((value): value is SessionStatus => value !== null));
}

export function aggregateSessionStatus(session: SessionStatusSource, surface: SessionSurface = 'sidebar-row'): SessionStatus {
  const children = session.facts.children ?? [];
  if (surface === 'folder') {
    return (
      pickHighestPriorityLight([session, ...children.map((status) => ({ status, facts: {} }))]) ?? 'idle'
    );
  }
  return pickHighestPriorityStatus([session.status, ...children]) ?? session.status;
}

export function buildPullRequestFact(
  input: Pick<SessionFactInput, 'pullRequest' | 'agentMerge'>,
  status: SessionStatus,
): SessionFact | null {
  if (!input.pullRequest) return null;
  return {
    kind: 'pull-request',
    state: input.pullRequest,
    mergeReady: status === 'merge-ready',
    agentMerge: input.agentMerge === true,
  };
}

export function buildSessionFacts(session: SessionStatusSource): SessionFact[] {
  const facts: SessionFact[] = [];
  const pullRequest = buildPullRequestFact(session.facts, session.status);
  if (pullRequest) facts.push(pullRequest);
  if (session.facts.location) facts.push({ kind: 'location', category: session.facts.location });
  if (session.facts.scheduled) facts.push({ kind: 'schedule' });
  if (session.facts.workflowOwned) facts.push({ kind: 'workflow' });
  if (session.facts.ownWindow) facts.push({ kind: 'own-window' });
  if (session.facts.pinned) facts.push({ kind: 'pinned' });
  return facts;
}

export function resolveSessionStatusMark(
  session: SessionStatusSource,
  surface: SessionSurface = 'sidebar-row',
): SessionStatus | null {
  const status = aggregateSessionStatus(session, surface);
  return effectiveSessionStatus({ status, facts: status === session.status ? session.facts : {} })?.status ?? null;
}

export interface SessionTrailingConfig {
  surface: SessionSurface;
  identity?: boolean;
}

export function resolveSessionTrailingLayout(
  session: SessionStatusSource,
  config: SessionTrailingConfig,
  mark: SessionStatus | null = resolveSessionStatusMark(session, config.surface),
): SessionTrailingLayout {
  const edge: SessionTrailingEdge = mark ? { kind: 'status', mark } : { kind: 'none' };
  switch (config.surface) {
    case 'folder':
      return { leading: { kind: 'identity' }, inner: [], edge };
    case 'tab':
      return { leading: { kind: 'none' }, inner: [], edge };
    case 'sidebar-row':
    case 'working-list':
    case 'palette':
    case 'recent':
    case 'grid':
      return {
        leading: config.identity ? { kind: 'identity' } : { kind: 'gap' },
        inner: resolveTrailingItems(session, { width: 'wide', hovered: false, surface: config.surface }),
        edge,
      };
  }
}

export interface TrailingItemsOptions {
  width: SessionSurfaceWidth;
  hovered: boolean;
  surface: SessionSurface;
}

export function resolveTrailingItems(session: SessionStatusSource, options: TrailingItemsOptions): SessionTrailingItem[] {
  const hoverSlot = options.hovered ? HOVER_SLOT_DEFAULTS[options.surface] : null;
  if (hoverSlot) return [hoverSlot];
  return buildSessionFacts(session)
    .slice(0, SESSION_SURFACE_FACT_LIMIT[options.width])
    .reverse()
    .map((fact) => ({ kind: 'fact', fact }));
}

export function getStatusAnnouncementLabel(
  status: SessionStatus,
  options: { announceIdle?: boolean; unread?: boolean } = {},
): string | null {
  switch (status) {
    case 'completed':
      return 'Unread result';
    case 'merge-ready':
      return options.unread ? 'Unread result' : options.announceIdle ? 'Idle' : null;
    case 'agent-merge-updates':
    case 'idle':
      return options.announceIdle ? 'Idle' : null;
    case 'working':
      return 'Working';
    case 'failed':
      return 'Failed';
    case 'answer-required':
      return 'Needs input';
    case 'interrupted':
      return 'Interrupted';
    case 'paused':
      return 'Paused';
    case 'loading':
      return 'Loading';
  }
}

export function getStatusBadgeLabel(status: SessionStatus): string | null {
  switch (status) {
    case 'working':
      return 'Working';
    case 'failed':
      return 'Failed';
    case 'completed':
      return 'Done';
    case 'agent-merge-updates':
      return null;
    case 'answer-required':
      return 'Needs input';
    case 'merge-ready':
      return 'Ready to merge';
    case 'interrupted':
      return 'Interrupted';
    case 'paused':
      return 'Paused';
    case 'loading':
      return 'Loading';
    case 'idle':
      return null;
  }
}

export interface StatusIndicator {
  indicatorKind: 'running' | 'needs_input' | 'merge_ready' | 'unread' | 'interrupted' | 'paused' | 'failed' | 'idle';
  unread?: boolean;
}

export function resolveStatusIndicator(status: SessionStatus): StatusIndicator {
  switch (status) {
    case 'loading':
    case 'working':
      return { indicatorKind: 'running' };
    case 'answer-required':
      return { indicatorKind: 'needs_input' };
    case 'merge-ready':
      return { indicatorKind: 'merge_ready' };
    case 'completed':
    case 'agent-merge-updates':
      return { indicatorKind: 'unread', unread: true };
    case 'interrupted':
      return { indicatorKind: 'interrupted' };
    case 'paused':
      return { indicatorKind: 'paused' };
    case 'failed':
      return { indicatorKind: 'failed' };
    case 'idle':
      return { indicatorKind: 'idle' };
  }
}

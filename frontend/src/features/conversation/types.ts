export type ConversationRole = 'user' | 'assistant' | 'tool' | 'system';

export type ConversationMessageKind =
  | 'text'
  | 'tool_call'
  | 'tool_result'
  | 'thought'
  | 'reasoning'
  | 'model_change'
  | 'system'
  | 'error'
  | (string & {});

export interface ConversationMessage {
  id: string;
  role: ConversationRole;
  content: string;
  kind?: ConversationMessageKind;
  toolName?: string;
  toolCallId?: string;
  arguments?: unknown;
  result?: unknown;
  success?: boolean;
  status?: string;
  modelId?: string;
  sessionId?: string;
  createdAt?: string;
  durationMs?: number;
  thoughtMs?: number;
  startedAt?: string;
  completedAt?: string;
  toolCallCount?: number;
}

export interface ConversationSessionSummary {
  id: string;
  title?: string;
  cwd?: string;
  workspaceId?: string;
  repositoryId?: string;
  model?: string;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ConversationSessionEvent {
  id?: string;
  type: string;
  timestamp?: string;
  kind?: string;
  data?: Record<string, unknown>;
}

export interface ConversationEventEnvelope {
  type: 'session_event';
  session_id: string;
  event?: ConversationSessionEvent;
  [key: string]: unknown;
}

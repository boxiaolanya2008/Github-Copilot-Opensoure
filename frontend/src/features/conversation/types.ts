import type { ReactNode } from 'react';

export type TimelineRole = 'user' | 'assistant' | 'tool' | 'system' | (string & {});

export type TimelineKind =
  | 'message'
  | 'reasoning'
  | 'tool'
  | 'error'
  | 'command'
  | 'system'
  | 'session-notification'
  | (string & {});

export type TimelineStatus = 'pending' | 'streaming' | 'running' | 'complete' | 'failed' | (string & {});

export interface TimelineAttachment {
  id?: string;
  name?: string;
  path?: string;
  type?: string;
  size?: number;
  previewUrl?: string;
}

export interface TimelineMessage {
  id: string;
  role: TimelineRole;
  content: string;
  kind?: TimelineKind;
  toolName?: string;
  toolCallId?: string;
  toolArguments?: unknown;
  toolResult?: string;
  createdAt?: string | number | Date;
  status?: TimelineStatus;
  reasoning?: string;
  attachments?: ReadonlyArray<TimelineAttachment>;
  isStreaming?: boolean;
}

export interface ConversationTimelineProps {
  messages: ReadonlyArray<TimelineMessage>;
  streaming?: boolean;
  emptyState?: ReactNode;
  onRetry?: (message: TimelineMessage) => void;
}

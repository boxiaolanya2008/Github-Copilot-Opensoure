import type { ReactNode } from 'react';

export type ComposerMode = 'interactive' | 'plan' | 'autopilot';

export type ComposerSurface = 'home' | 'chat' | 'workspace' | 'cloud-workspace' | 'folder-workspace';

export type ComposerAttachmentKind = 'file' | 'image' | 'folder';

export interface ComposerAttachment {
  id: string;
  kind: ComposerAttachmentKind;
  name: string;
  mimeType?: string;
  size?: number;
  path?: string;
  dataUrl?: string;
}

export interface ComposerModelOption {
  id: string;
  label: string;
  description?: string;
  providerName?: string;
  isDefault?: boolean;
}

export interface ComposerWorkspaceOption {
  id: string;
  name: string;
  path?: string;
}

export interface WorkspacePickerProps {
  value: string | null;
  onChange: (workspaceId: string | null) => void;
  className?: string;
}

export interface ComposerMentionItem {
  id: string;
  label: string;
  description?: string;
  kind: 'file' | 'folder' | 'skill' | 'issue' | 'session';
  path?: string;
  parentPath?: string;
}

export interface ComposerTriggerState {
  kind: 'command' | 'mention';
  trigger: '/' | '@' | '#' | '&';
  query: string;
  start: number;
  end: number;
}

export interface ComposerSubmitPayload {
  text: string;
  attachments: ComposerAttachment[];
  mode: ComposerMode;
  modelId: string;
  surface: ComposerSurface;
}

export interface ComposerEnvironmentOption {
  id: string;
  label: string;
  description?: string;
}

export interface MessageComposerProps {
  onSend: (text: string, attachments?: ComposerAttachment[]) => void;
  disabled?: boolean;
  models?: ComposerModelOption[];
  sessionId?: string;
  selectedModelId?: string;
  onModelChange?: (modelId: string) => void;
  onOpenSettings?: () => void;
  initialValue?: string;
  placeholder?: string;
  surface?: ComposerSurface;
  mode?: ComposerMode;
  onModeChange?: (mode: ComposerMode) => void;
  autoFocus?: boolean;
  busy?: boolean;
  onStop?: () => void;
  onSubmitCommand?: (command: string, argument: string) => boolean;
  mentionItems?: ComposerMentionItem[];
  environments?: ComposerEnvironmentOption[];
  selectedEnvironmentId?: string;
  onEnvironmentChange?: (id: string) => void;
  workspaceId?: string | null;
  onWorkspaceChange?: (workspaceId: string | null) => void;
  workspacePicker?: ReactNode;
  error?: string | null;
  repositoryLabel?: string;
  footerStart?: ReactNode;
  minRows?: number;
  showFooter?: boolean;
  className?: string;
  hintText?: string;
}

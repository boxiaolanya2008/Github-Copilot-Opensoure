export type AttachmentKind = 'image' | 'video' | 'file';

export interface ComposerAttachment {
  id: string;
  name: string;
  kind: AttachmentKind;
  size?: number;
  type?: string;
  previewUrl?: string;
}

export interface ComposerModel {
  id: string;
  name: string;
  description?: string;
  provider?: string;
}

export interface SkillOption {
  name: string;
  description?: string;
}

export interface MessageComposerProps {
  onSend: (text: string, attachments?: ComposerAttachment[]) => void;
  disabled?: boolean;
  models?: ComposerModel[];
  initialValue?: string;
  placeholder?: string;
  skills?: SkillOption[];
  selectedModelId?: string;
  onModelChange?: (modelId: string) => void;
  isStreaming?: boolean;
  onStop?: () => void;
}

export { MessageComposer } from './MessageComposer';
export { SLASH_COMMANDS, filterSlashCommands } from './slashCommands';
export { MODE_LABELS, MODE_DESCRIPTIONS, MODE_ORDER, SURFACE_PLACEHOLDERS, resolveComposerPlaceholder } from './composerStrings';
export { findComposerTrigger } from './mentions';
export { attachmentsFromFileList, attachmentFromFile } from './attachments';
export { useComposerModels, fetchComposerModels, normalizeModelOption, extractActiveModelId } from './useComposerModels';
export type { UseComposerModelsResult } from './useComposerModels';
export { useWorkspaceOptions, fetchWorkspaceOptions, normalizeWorkspaceOptions } from './useWorkspaces';
export type { UseWorkspacesResult } from './useWorkspaces';
export type {
  ComposerAttachment,
  ComposerAttachmentKind,
  ComposerEnvironmentOption,
  ComposerMentionItem,
  ComposerMode,
  ComposerModelOption,
  ComposerSubmitPayload,
  ComposerSurface,
  ComposerTriggerState,
  ComposerWorkspaceOption,
  MessageComposerProps,
  WorkspacePickerProps,
} from './types';

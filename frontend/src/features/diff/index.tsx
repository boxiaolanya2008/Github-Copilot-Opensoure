export { DiffViewer, type DiffViewerProps } from './DiffViewer';
export { DiffStat, type DiffStatProps, type DiffStatSize } from './DiffStat';
export { DiffHunkView, type DiffHunkViewProps } from './DiffHunkView';
export {
  InlineCommentCard,
  InlineCommentComposer,
  type InlineCommentCardProps,
  type InlineCommentComposerProps,
} from './InlineCommentCard';
export { DiffFileList, type DiffFileListProps } from './DiffFileList';
export { GitWorkspacePanel, type GitWorkspacePanelProps } from './GitWorkspacePanel';
export { GIT_STATUS_GLYPH, GIT_STATUS_LABEL, splitFilePath } from './fileStatus';
export type {
  DiffComment,
  DiffHunk,
  DiffLine,
  DiffLineKind,
  GitCheckoutResult,
  GitCommit,
  GitCommitResult,
  GitDiffResult,
  GitDiscardResult,
  GitFileChange,
  GitFileStatus,
  GitLogResult,
  GitStatusResult,
} from '@shared/domain/git';

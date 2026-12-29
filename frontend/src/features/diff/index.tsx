import { DiffViewer } from './DiffViewer';

export { DiffViewer } from './DiffViewer';
export type { DiffViewerProps } from './DiffViewer';
export { DiffStat } from './DiffStat';
export type { DiffStatProps } from './DiffStat';
export { DiffHunkView, DiffCodeRow } from './DiffHunkView';
export type { DiffHunkViewProps, DiffCodeRowProps } from './DiffHunkView';
export { DiffFileList } from './DiffFileList';
export type { DiffFileListProps } from './DiffFileList';
export { DiffFileHeader } from './DiffFileHeader';
export type { DiffFileHeaderProps } from './DiffFileHeader';
export { InlineCommentCard, formatCommentTime } from './InlineCommentCard';
export type { InlineCommentCardProps } from './InlineCommentCard';
export { DiffSurface } from './DiffSurface';
export type { DiffSurfaceProps } from './DiffSurface';
export { DiffHorizontalScrollbar } from './DiffHorizontalScrollbar';
export type { DiffHorizontalScrollbarProps } from './DiffHorizontalScrollbar';
export {
  getDiffDocumentManifest,
  getDiffDocumentRows,
  getInlineReviewComments,
  getWorkspaceFileDiff,
  saveInlineReviewComment,
  deleteInlineReviewComment,
  getGitStatus,
  getBranches,
  getWorkspaceChanges,
  getWorkspaceChangesSummary,
  diffWorkspace,
  getWorkspaceCommits,
  stageWorkspacePaths,
  discardWorkspacePaths,
  discardWorkspaceFile,
  checkoutWorkspaceBranch,
  commitWorkspaceChanges,
} from './gitClient';
export type { ManifestOptions } from './gitClient';

export default DiffViewer;

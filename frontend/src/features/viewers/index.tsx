import './viewers.css';

export { CodeFileViewer, type CodeFileViewerProps } from './CodeFileViewer';
export { MarkdownFileEditor, applyMarkdownFormat, type MarkdownFileEditorProps } from './MarkdownFileEditor';
export { FileTree, type FileTreeProps } from './FileTree';
export { FileViewBanner, type FileViewBannerProps } from './FileViewBanner';
export { DirectoryPicker, type DirectoryPickerProps } from './DirectoryPicker';
export { TruncatedPath, type TruncatedPathProps } from './TruncatedPath';
export { FileLabel, type FileLabelProps } from './FileLabel';
export {
  MarkdownPreview,
  BuiltinMarkdownPreview,
  useRemoteMarkdownView,
  type MarkdownPreviewProps,
  type MarkdownViewContract,
} from './markdownPreview';
export { tokenizeCode, getSyntaxProfile, type CodeToken, type CodeTokenKind } from './syntax';
export {
  MARKDOWN_FILE_EXTENSIONS,
  buildFileTree,
  collectDirectoryPaths,
  detectFileLanguage,
  fileExtension,
  filterFileTree,
  findFileNode,
  isMarkdownFile,
  joinFilePath,
  normalizeFilePath,
  pathAncestorDirectories,
  splitFilePath,
  truncateFilePath,
  type FileBannerTone,
  type FileConflictNotice,
  type FileContentSnapshot,
  type FileTreeNode,
  type FileTreeNodeKind,
  type FileViewMode,
} from '@shared/domain/files';

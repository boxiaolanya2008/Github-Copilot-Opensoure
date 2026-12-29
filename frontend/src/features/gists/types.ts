export interface GistFile {
  filename: string;
  content: string;
  truncated?: boolean;
}

export interface GistSummary {
  id: string;
  description: string | null;
  public: boolean;
  files: GistFile[];
  owner?: string;
  htmlUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export type GistSortOrder = 'name-asc' | 'name-desc' | 'updated' | 'created';

export interface GistsCanvasState {
  openGist: { id: string; filename?: string } | null;
  accountId: string | null;
  explorerOpen: boolean;
  sortOrder: GistSortOrder;
}

export interface GistDraftFile {
  key: string;
  filename: string;
  content: string;
  truncated?: boolean;
  originalFilename?: string;
  originalContent?: string;
}

export interface GistsCanvasProps {
  instanceId?: string;
  openGistId?: string;
  initialFilename?: string;
  initialGists?: GistSummary[];
  sessionId?: string;
  reloadRevision?: number;
  className?: string;
  onAttach?: (gist: GistSummary, file: GistFile) => void;
  onGistChange?: (gist: GistSummary) => void;
  onGistDeleted?: (gistId: string) => void;
}

export type GistTreeNode =
  | { kind: 'folder'; name: string; path: string; children: GistTreeNode[] }
  | { kind: 'file'; name: string; filename: string };

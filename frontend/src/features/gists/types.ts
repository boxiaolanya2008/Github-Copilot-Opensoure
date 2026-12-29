export type GistVisibility = 'public' | 'secret';

export interface GistFile {
  filename: string;
  content: string;
  language?: string;
  truncated?: boolean;
}

export interface Gist {
  id: string;
  description: string;
  visibility: GistVisibility;
  files: GistFile[];
  createdAt: string;
  updatedAt: string;
  owner?: string;
  htmlUrl?: string;
}

export type GistSortOrder = 'name-asc' | 'name-desc' | 'updated' | 'created';

export interface GistCanvasSelection {
  id: string;
  filename?: string;
}

export interface GistsCanvasPersistedState {
  openGist: GistCanvasSelection | null;
  accountId: string | null;
  explorerOpen: boolean;
  sortOrder: GistSortOrder;
}

export interface GistDraft {
  description: string;
  visibility: GistVisibility;
  filename: string;
  content: string;
}

export interface GistsCanvasProps {
  title?: string;
  gists?: Gist[];
  accountId?: string;
  initialSelection?: GistCanvasSelection | null;
  initialSortOrder?: GistSortOrder;
  initialExplorerOpen?: boolean;
  persistState?: boolean;
  readOnly?: boolean;
  loading?: boolean;
  error?: string | null;
  onOpenFile?: (gistId: string, filename: string) => void;
  onSelectionChange?: (selection: GistCanvasSelection | null) => void;
  onCreateGist?: (draft: GistDraft) => Promise<Gist | void> | Gist | void;
  onSaveGist?: (gist: Gist) => Promise<Gist | void> | Gist | void;
  onDeleteGist?: (gistId: string) => Promise<void> | void;
  onAttachToPrompt?: (gist: Gist, file: GistFile | null) => void;
  onGistsChange?: (gists: Gist[]) => void;
}

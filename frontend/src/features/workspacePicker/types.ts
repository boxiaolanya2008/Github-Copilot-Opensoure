export interface PickerWorkspace {
  id: string;
  name: string;
  path: string;
  isGit: boolean;
  branch: string | null;
  repoFullName: string | null;
}

export interface PickerDirectoryChoice {
  name: string;
  path: string;
}

export interface PickerDirectoryListing {
  path: string;
  parent: string | null;
  roots: PickerDirectoryChoice[];
  directories: PickerDirectoryChoice[];
}

export interface PickerRepository {
  id: string;
  fullName: string;
  name: string;
  owner: string;
  description: string | null;
  defaultBranch: string;
  isPrivate: boolean;
}

export interface WorkspacePickerProps {
  value: string | null;
  onChange: (workspaceId: string | null, workspace?: PickerWorkspace | null) => void;
  onNewSession?: (workspaceId: string) => void;
  className?: string;
  disabled?: boolean;
  placement?: 'top' | 'bottom';
  selectedWorkspace?: PickerWorkspace | null;
}

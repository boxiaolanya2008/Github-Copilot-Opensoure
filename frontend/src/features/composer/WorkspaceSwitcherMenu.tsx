import type { ComposerWorkspaceOption } from './types';
import { ComposerMenuItem } from './ComposerMenu';
import { CheckIcon, FolderIcon, PlusIcon } from './composerIcons';
import { sessionActions, sessionStore } from '@/stores/sessionStore';

export interface WorkspacePickerApiModule {
  pickLocalFolder?: (params?: { title?: string; initialPath?: string }) => Promise<{
    path: string | null;
    cancelled: boolean;
    error?: string;
  }>;
  openPickerWorkspaceByPath?: (path: string) => Promise<{ id: string; name: string; path: string }>;
}

const workspacePickerApiModules = import.meta.glob<WorkspacePickerApiModule>(
  '/src/features/workspacePicker/api.{ts,tsx}',
);

let apiPromise: Promise<WorkspacePickerApiModule | null> | null = null;

export function loadWorkspacePickerApi(): Promise<WorkspacePickerApiModule | null> {
  if (!apiPromise) {
    const loaders = Object.values(workspacePickerApiModules);
    apiPromise = Promise.all(loaders.map((loader) => loader().catch(() => null))).then((loaded) => {
      for (const mod of loaded) {
        if (mod && typeof mod.pickLocalFolder === 'function') return mod;
      }
      return null;
    });
  }
  return apiPromise;
}

interface SessionCreateResultLike {
  session_id?: string;
  session?: { id?: string };
}

type SessionWorkspaceCreator = (workspaceId: string, options?: { cwd?: string }) => Promise<SessionCreateResultLike>;

type SessionStoreWithWorkspaceCreator = typeof sessionStore & {
  createSessionInWorkspace?: SessionWorkspaceCreator;
};

type SessionActionsWithWorkspaceCreator = typeof sessionActions & {
  createSessionInWorkspace?: SessionWorkspaceCreator;
};

function sessionIdFrom(result: SessionCreateResultLike | null | undefined): string {
  if (typeof result?.session_id === 'string' && result.session_id.length > 0) return result.session_id;
  if (typeof result?.session?.id === 'string' && result.session.id.length > 0) return result.session.id;
  throw new Error('Session creation returned no session id.');
}

export async function createNewSession(): Promise<string> {
  const response = await sessionActions.createSession({ session_type: 'general_chat' });
  return sessionIdFrom(response);
}

export async function createSessionInWorkspace(workspace: Pick<ComposerWorkspaceOption, 'id' | 'path'>): Promise<string> {
  const options = workspace.path ? { cwd: workspace.path } : undefined;
  const store = sessionStore as SessionStoreWithWorkspaceCreator;
  if (typeof store.createSessionInWorkspace === 'function') {
    return sessionIdFrom(await store.createSessionInWorkspace(workspace.id, options));
  }
  const actions = sessionActions as SessionActionsWithWorkspaceCreator;
  if (typeof actions.createSessionInWorkspace === 'function') {
    return sessionIdFrom(await actions.createSessionInWorkspace(workspace.id, options));
  }
  const response = await sessionActions.createSession({
    workspaceId: workspace.id,
    workspace_id: workspace.id,
    session_type: 'general_chat',
    ...(workspace.path ? { cwd: workspace.path } : {}),
  });
  return sessionIdFrom(response);
}

const NOTE_CLASS = 'px-2 py-1.5 text-body-small text-muted';

export interface WorkspaceSwitcherMenuProps {
  workspaces: ComposerWorkspaceOption[];
  activeWorkspaceId: string | null;
  loading: boolean;
  error: string | null;
  actionError?: string | null;
  onSelectWorkspace: (workspace: ComposerWorkspaceOption) => void;
  onNewSessionInWorkspace: () => void;
  onBrowseFolders: () => void;
}

// Original menu structure: repository-picker-Jrrak9Kj.js (`rt`: trigger `Repository: …`, radio items per
// repository, add-folder / browse entries) plus App-CadoFbyw.js repository-group action label
// ``New session in ${name}`` (dataTestId `repository-group-create-from-action`).
export function WorkspaceSwitcherMenu({
  workspaces,
  activeWorkspaceId,
  loading,
  error,
  actionError = null,
  onSelectWorkspace,
  onNewSessionInWorkspace,
  onBrowseFolders,
}: WorkspaceSwitcherMenuProps) {
  const activeWorkspace = workspaces.find((workspace) => workspace.id === activeWorkspaceId) ?? null;
  const activeName = activeWorkspace?.name ?? activeWorkspaceId;
  const newSessionLabel = activeName ? `New session in ${activeName}` : 'New session in a new workspace';

  return (
    <>
      {loading ? <div className={NOTE_CLASS}>Loading workspaces…</div> : null}
      {error ? <div className={`${NOTE_CLASS} text-danger`}>{error}</div> : null}
      {!loading && !error && workspaces.length === 0 ? (
        <div className={NOTE_CLASS}>No workspaces yet. Open a folder from Workspaces to add one.</div>
      ) : null}
      {workspaces.length > 0 ? (
        <div className="px-2 py-1 text-caption font-medium text-muted">Workspaces</div>
      ) : null}
      {workspaces.map((workspace) => {
        const isActive = workspace.id === activeWorkspaceId;
        return (
          <ComposerMenuItem
            key={workspace.id}
            role="menuitemradio"
            ariaChecked={isActive}
            active={isActive}
            description={workspace.path}
            leadingVisual={isActive ? <CheckIcon size={16} /> : <span className="inline-block size-3.5" />}
            onSelect={() => onSelectWorkspace(workspace)}
          >
            {workspace.name}
          </ComposerMenuItem>
        );
      })}
      {actionError ? (
        <p role="alert" className="m-0 px-2 py-1.5 text-body-small text-danger">
          {actionError}
        </p>
      ) : null}
      <div className="my-1 border-t border-muted" role="separator" />
      <ComposerMenuItem leadingVisual={<PlusIcon size={16} />} onSelect={onNewSessionInWorkspace}>
        {newSessionLabel}
      </ComposerMenuItem>
      <ComposerMenuItem leadingVisual={<FolderIcon size={16} />} onSelect={onBrowseFolders}>
        Browse folders
      </ComposerMenuItem>
    </>
  );
}

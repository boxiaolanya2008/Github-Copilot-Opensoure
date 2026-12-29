import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { wsInvoke } from '@/protocol/client';
import { WorkspaceIcon, type WorkspaceIconName } from '@/features/workspaces/WorkspaceIcon';
import {
  detectGithubAccount,
  errorMessage,
  isGithubAuthError,
  listGithubRepositories,
  listPickerWorkspaces,
  openPickerWorkspaceByPath,
  openPickerWorkspaceByRepository,
  pickDirectoryListing,
  prepareSettingsTab,
} from './api';
import { WORKSPACE_PICKER_STRINGS as STRINGS } from './strings';
import type {
  PickerDirectoryListing,
  PickerRepository,
  PickerWorkspace,
  WorkspacePickerProps,
} from './types';

type PickerView = 'list' | 'folder' | 'github';

const NATIVE_PICKER_TIMEOUT_MS = 5 * 60 * 1000;

const PANEL_STRINGS = {
  browseFolders: 'Browse folders',
  workspaceFolders: 'Workspace folders',
  nativePickerFallback: 'Choose a folder below or enter its path.',
} as const;

interface PickerRowProps {
  icon: WorkspaceIconName;
  title: string;
  description?: string;
  trailing?: ReactNode;
  disabled?: boolean;
  muted?: boolean;
  onSelect: () => void;
  role?: 'menuitem' | 'menuitemradio' | 'option';
  ariaChecked?: boolean;
}

function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

const ROW_CLASS =
  'flex w-full min-w-0 cursor-default items-center gap-2 rounded-medium border-0 bg-transparent px-2 py-1.5 text-left text-body-ui text-default hover:bg-control-transparent-hover disabled:cursor-not-allowed disabled:opacity-50';
const PRIMARY_BUTTON_CLASS =
  'inline-flex h-7 shrink-0 cursor-pointer items-center justify-center rounded-medium border border-transparent bg-emphasis px-2.5 text-body-small text-on-emphasis hover:bg-neutral-emphasis disabled:cursor-not-allowed disabled:opacity-50';
const SECONDARY_BUTTON_CLASS =
  'inline-flex h-7 shrink-0 cursor-pointer items-center justify-center rounded-medium border border-muted bg-transparent px-2.5 text-body-small text-default hover:bg-control-transparent-hover disabled:cursor-not-allowed disabled:opacity-50';
const LINK_BUTTON_CLASS =
  'inline-flex h-7 cursor-pointer items-center gap-1 rounded-medium border-0 bg-transparent px-1.5 text-body-small text-default hover:bg-control-transparent-hover focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50';

function PickerRow({ icon, title, description, trailing, disabled, muted, onSelect, role = 'option', ariaChecked }: PickerRowProps) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={ariaChecked}
      disabled={disabled}
      onClick={onSelect}
      className={cx(ROW_CLASS, muted && 'text-muted')}
    >
      <WorkspaceIcon name={icon} size={14} className="shrink-0 text-muted" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate">{title}</span>
        {description ? <span className="truncate text-caption text-muted">{description}</span> : null}
      </span>
      {trailing ? <span className="flex shrink-0 items-center text-caption text-muted">{trailing}</span> : null}
    </button>
  );
}

interface NativeFolderPickerResult {
  path: string | null;
  cancelled: boolean;
  error?: string;
}

async function pickLocalFolder(): Promise<NativeFolderPickerResult> {
  const raw = await wsInvoke<unknown>(
    'pick_local_folder',
    { title: STRINGS.openFolderTitle },
    { timeoutMs: NATIVE_PICKER_TIMEOUT_MS },
  );
  const record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const path = typeof record.path === 'string' && record.path.trim().length > 0 ? record.path.trim() : null;
  const error = typeof record.error === 'string' && record.error.trim().length > 0 ? record.error.trim() : undefined;
  return { path, cancelled: record.cancelled === true, ...(error ? { error } : {}) };
}

export interface WorkspacePickerPanelProps {
  value: string | null;
  onSelect: (workspace: PickerWorkspace | null) => void;
  onConnectGithub: () => void;
  onWorkspacesLoaded?: (workspaces: PickerWorkspace[]) => void;
  maxHeightClassName?: string;
  showHeading?: boolean;
}

export function WorkspacePickerPanel({
  value,
  onSelect,
  onConnectGithub,
  onWorkspacesLoaded,
  maxHeightClassName = 'max-h-[min(440px,60vh)]',
  showHeading = true,
}: WorkspacePickerPanelProps) {
  const [view, setView] = useState<PickerView>('list');
  const [workspaces, setWorkspaces] = useState<PickerWorkspace[]>([]);
  const [loadingWorkspaces, setLoadingWorkspaces] = useState(true);
  const [workspacesError, setWorkspacesError] = useState<string | null>(null);

  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [repositories, setRepositories] = useState<PickerRepository[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [reposError, setReposError] = useState<string | null>(null);

  const [dirListing, setDirListing] = useState<PickerDirectoryListing | null>(null);
  const [dirInput, setDirInput] = useState('');
  const [dirLoading, setDirLoading] = useState(false);
  const [dirError, setDirError] = useState<string | null>(null);
  const [folderNotice, setFolderNotice] = useState<string | null>(null);

  const [pickingNative, setPickingNative] = useState(false);
  const [opening, setOpening] = useState(false);
  const [openingRepo, setOpeningRepo] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);

  const refreshWorkspaces = useCallback(async () => {
    setLoadingWorkspaces(true);
    setWorkspacesError(null);
    try {
      const list = await listPickerWorkspaces();
      setWorkspaces(list);
      onWorkspacesLoaded?.(list);
    } catch (error) {
      setWorkspacesError(errorMessage(error));
    } finally {
      setLoadingWorkspaces(false);
    }
  }, [onWorkspacesLoaded]);

  const refreshAccount = useCallback(async () => {
    setSignedIn(await detectGithubAccount());
  }, []);

  useEffect(() => {
    void refreshWorkspaces();
    void refreshAccount();
  }, [refreshWorkspaces, refreshAccount]);

  const upsertWorkspace = useCallback(
    (workspace: PickerWorkspace) => {
      setWorkspaces((previous) => [workspace, ...previous.filter((item) => item.id !== workspace.id)]);
      onWorkspacesLoaded?.([workspace]);
    },
    [onWorkspacesLoaded],
  );

  const browseDirectory = useCallback(async (path?: string) => {
    setDirLoading(true);
    setDirError(null);
    try {
      const listing = await pickDirectoryListing(path);
      setDirListing(listing);
      if (listing.path) setDirInput(listing.path);
    } catch (error) {
      setDirError(errorMessage(error));
    } finally {
      setDirLoading(false);
    }
  }, []);

  const openFolderView = useCallback(
    (notice?: string) => {
      setView('folder');
      setOpenError(null);
      setDirError(null);
      setDirListing(null);
      setDirInput('');
      setFolderNotice(notice ?? null);
      void browseDirectory();
    },
    [browseDirectory],
  );

  const handleOpenFolder = useCallback(
    async (rawPath: string) => {
      const path = rawPath.trim();
      if (path.length === 0) {
        setOpenError('Enter a folder path.');
        return;
      }
      setOpening(true);
      setOpenError(null);
      try {
        const workspace = await openPickerWorkspaceByPath(path);
        upsertWorkspace(workspace);
        onSelect(workspace);
      } catch (error) {
        setOpenError(errorMessage(error));
      } finally {
        setOpening(false);
      }
    },
    [onSelect, upsertWorkspace],
  );

  const handlePickLocalFolder = useCallback(async () => {
    if (pickingNative) return;
    setPickingNative(true);
    setOpenError(null);
    try {
      const result = await pickLocalFolder();
      if (result.cancelled) return;
      if (result.path) {
        await handleOpenFolder(result.path);
        return;
      }
      openFolderView(result.error ?? PANEL_STRINGS.nativePickerFallback);
    } catch {
      openFolderView(PANEL_STRINGS.nativePickerFallback);
    } finally {
      setPickingNative(false);
    }
  }, [pickingNative, handleOpenFolder, openFolderView]);

  const loadRepositories = useCallback(async () => {
    setLoadingRepos(true);
    setReposError(null);
    try {
      const list = await listGithubRepositories();
      setRepositories(list);
      setSignedIn(true);
    } catch (error) {
      if (isGithubAuthError(error)) {
        setSignedIn(false);
        setRepositories([]);
      } else {
        setReposError(errorMessage(error));
      }
    } finally {
      setLoadingRepos(false);
    }
  }, []);

  const openGithubView = useCallback(() => {
    setView('github');
    setOpenError(null);
    setReposError(null);
    if (signedIn !== false) void loadRepositories();
  }, [signedIn, loadRepositories]);

  const handleOpenRepository = useCallback(
    async (repository: PickerRepository) => {
      setOpening(true);
      setOpeningRepo(repository.fullName);
      setOpenError(null);
      try {
        const workspace = await openPickerWorkspaceByRepository(repository.fullName, repository.defaultBranch);
        upsertWorkspace(workspace);
        onSelect(workspace);
      } catch (error) {
        if (isGithubAuthError(error)) setSignedIn(false);
        setOpenError(errorMessage(error));
      } finally {
        setOpening(false);
        setOpeningRepo(null);
      }
    },
    [onSelect, upsertWorkspace],
  );

  const backButton = (
    <button type="button" onClick={() => setView('list')} className={LINK_BUTTON_CLASS}>
      <WorkspaceIcon name="chevron-right" size={12} className="rotate-180 text-muted" />
      <span>{STRINGS.back}</span>
    </button>
  );

  return (
    <div className={cx('flex min-h-0 flex-col overflow-y-auto overscroll-contain px-2 py-2', maxHeightClassName)}>
      {view === 'list' ? (
        <>
          {showHeading || value !== null ? (
            <div className={cx('flex items-center justify-between gap-2 px-2 py-1', !showHeading && 'justify-end')}>
              {showHeading ? <span className="text-caption font-medium text-muted">{STRINGS.whereToWork}</span> : null}
              {value !== null ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => onSelect(null)}
                  className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-medium border-0 bg-transparent px-1.5 text-caption text-muted hover:bg-control-transparent-hover hover:text-default"
                >
                  <WorkspaceIcon name="close" size={10} />
                  <span>{STRINGS.none}</span>
                </button>
              ) : null}
            </div>
          ) : null}

          {openError ? (
            <p role="alert" className="m-0 px-2 py-1 text-body-small text-danger">
              {openError}
            </p>
          ) : null}

          {!showHeading ? (
            <span className="px-2 pt-1 text-caption font-medium text-muted">{STRINGS.workspacesList}</span>
          ) : null}

          {loadingWorkspaces ? (
            <div role="status" className="px-2 py-2 text-body-small text-muted">
              {STRINGS.loadingWorkspaces}
            </div>
          ) : workspacesError ? (
            <div className="flex flex-col gap-1.5 px-2 py-2">
              <p role="alert" className="m-0 text-body-small text-danger">
                {workspacesError}
              </p>
              <button type="button" onClick={() => void refreshWorkspaces()} className={cx(LINK_BUTTON_CLASS, 'self-start px-0')}>
                {STRINGS.retry}
              </button>
            </div>
          ) : workspaces.length === 0 ? (
            <div className="flex flex-col gap-1 px-2 py-2 text-body-small">
              <span className="text-default">{STRINGS.noWorkspaces}</span>
              <span className="text-muted">{STRINGS.noWorkspacesHint}</span>
            </div>
          ) : (
            <div role="listbox" aria-label={STRINGS.workspacesList} className="flex flex-col gap-0.5">
              {workspaces.map((workspace) => {
                const isSelected = workspace.id === value;
                return (
                  <button
                    key={workspace.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    onClick={() => onSelect(workspace)}
                    className={cx(ROW_CLASS, isSelected && 'bg-control-transparent-hover')}
                  >
                    <WorkspaceIcon name={workspace.isGit ? 'repo' : 'workspace'} size={14} className="shrink-0 text-muted" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate">{workspace.name}</span>
                      <span className="truncate text-caption text-muted">{workspace.path || workspace.id}</span>
                    </span>
                    {isSelected ? <WorkspaceIcon name="chevron-right" size={12} className="shrink-0 text-muted" /> : null}
                  </button>
                );
              })}
            </div>
          )}

          <div className="my-1.5 border-t border-muted" />

          <div role="group" aria-label={PANEL_STRINGS.workspaceFolders} className="flex flex-col gap-0.5">
            {!showHeading ? (
              <span className="px-2 pt-1 text-caption font-medium text-muted">{PANEL_STRINGS.workspaceFolders}</span>
            ) : null}
            <PickerRow
              icon="add"
              role="menuitem"
              title={STRINGS.openFolder}
              trailing={pickingNative ? STRINGS.opening : undefined}
              disabled={pickingNative}
              onSelect={() => void handlePickLocalFolder()}
            />
            <button
              type="button"
              disabled={pickingNative}
              onClick={() => openFolderView()}
              className="inline-flex h-6 cursor-pointer items-center gap-1 self-start rounded-medium border-0 bg-transparent px-2 pl-6 text-caption text-muted hover:bg-control-transparent-hover hover:text-default disabled:cursor-not-allowed disabled:opacity-50"
            >
              {PANEL_STRINGS.browseFolders}
            </button>
            <PickerRow
              icon="repo"
              role="menuitem"
              title={STRINGS.githubRepositories}
              trailing={signedIn === false ? STRINGS.connectGithub : undefined}
              onSelect={openGithubView}
            />
          </div>
        </>
      ) : null}

      {view === 'folder' ? (
        <div role="group" aria-label={STRINGS.openFolderTitle} className="flex flex-col gap-2">
          <div className="flex items-center gap-1">
            {backButton}
            <span className="text-body-ui font-medium text-default">{STRINGS.openFolderTitle}</span>
          </div>
          {folderNotice ? (
            <p className="m-0 px-1 text-caption text-muted">{folderNotice}</p>
          ) : null}
          <form
            className="flex items-center gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              void handleOpenFolder(dirInput);
            }}
          >
            <input
              type="text"
              value={dirInput}
              onChange={(event) => setDirInput(event.target.value)}
              placeholder={STRINGS.folderPathPlaceholder}
              aria-label={STRINGS.folderPathLabel}
              autoComplete="off"
              spellCheck={false}
              className="h-7 min-w-0 flex-1 rounded-small border border-muted bg-control-transparent-rest px-2 text-body-small text-default outline-none placeholder:text-control-placeholder"
            />
            <button type="submit" disabled={opening || dirInput.trim().length === 0} className={PRIMARY_BUTTON_CLASS}>
              {opening ? STRINGS.opening : STRINGS.open}
            </button>
          </form>

          {openError ? (
            <p role="alert" className="m-0 px-1 text-body-small text-danger">
              {openError}
            </p>
          ) : null}

          {dirListing && dirListing.roots.length > 1 ? (
            <div className="flex flex-wrap items-center gap-1 px-1">
              {dirListing.roots.map((root) => (
                <button
                  key={root.path}
                  type="button"
                  onClick={() => void browseDirectory(root.path)}
                  className="cursor-pointer rounded-small border-0 bg-transparent px-1.5 py-0.5 text-caption text-muted hover:bg-control-transparent-hover hover:text-default"
                >
                  {root.name}
                </button>
              ))}
            </div>
          ) : null}

          {dirLoading ? (
            <div role="status" className="px-1 py-2 text-body-small text-muted">
              {STRINGS.loadingFolders}
            </div>
          ) : dirError ? (
            <div className="flex flex-col gap-1 px-1 py-2">
              <p role="alert" className="m-0 text-body-small text-danger">
                {dirError}
              </p>
              <button
                type="button"
                onClick={() => void browseDirectory(dirListing?.path || undefined)}
                className={cx(LINK_BUTTON_CLASS, 'self-start px-0')}
              >
                {STRINGS.retry}
              </button>
              <span className="text-caption text-muted">{STRINGS.retryFolderHint}</span>
            </div>
          ) : dirListing ? (
            <div
              role="listbox"
              aria-label={STRINGS.foldersList}
              className="flex max-h-56 flex-col gap-0.5 overflow-y-auto rounded-medium border border-muted p-1"
            >
              {dirListing.parent ? (
                <PickerRow
                  icon="workspace"
                  title=".."
                  onSelect={() => void browseDirectory(dirListing.parent ?? undefined)}
                />
              ) : null}
              {dirListing.directories.length === 0 ? (
                <div className="px-2 py-2 text-body-small text-muted">{STRINGS.noSubfolders}</div>
              ) : (
                dirListing.directories.map((directory) => (
                  <PickerRow
                    key={directory.path}
                    icon="workspace"
                    title={directory.name}
                    trailing={<WorkspaceIcon name="chevron-right" size={12} />}
                    onSelect={() => void browseDirectory(directory.path)}
                  />
                ))
              )}
            </div>
          ) : null}

          {dirListing?.path ? (
            <div className="flex items-center justify-between gap-2 px-1 pb-1">
              <span className="min-w-0 flex-1 truncate font-mono text-caption text-muted" title={dirListing.path}>
                {dirListing.path}
              </span>
              <button
                type="button"
                disabled={opening}
                onClick={() => void handleOpenFolder(dirListing.path)}
                className={SECONDARY_BUTTON_CLASS}
              >
                {opening ? STRINGS.opening : STRINGS.selectFolder}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {view === 'github' ? (
        <div role="group" aria-label={STRINGS.githubRepositories} className="flex flex-col gap-2">
          <div className="flex items-center gap-1">
            {backButton}
            <span className="text-body-ui font-medium text-default">{STRINGS.githubRepositories}</span>
          </div>

          {openError ? (
            <p role="alert" className="m-0 px-1 text-body-small text-danger">
              {openError}
            </p>
          ) : null}

          {signedIn === false ? (
            <div className="flex flex-col items-start gap-2 px-1 py-2 text-body-small">
              <span className="text-default">{STRINGS.connectGithub}</span>
              <span className="text-muted">{STRINGS.connectGithubHint}</span>
              <button type="button" onClick={onConnectGithub} className={PRIMARY_BUTTON_CLASS}>
                {STRINGS.connectGithub}
              </button>
            </div>
          ) : loadingRepos ? (
            <div role="status" className="px-1 py-2 text-body-small text-muted">
              {STRINGS.loadingRepositories}
            </div>
          ) : reposError ? (
            <div className="flex flex-col gap-1 px-1 py-2">
              <p role="alert" className="m-0 text-body-small text-danger">
                {reposError}
              </p>
              <button type="button" onClick={() => void loadRepositories()} className={cx(LINK_BUTTON_CLASS, 'self-start px-0')}>
                {STRINGS.retry}
              </button>
            </div>
          ) : repositories.length === 0 ? (
            <div className="px-1 py-2 text-body-small text-muted">{STRINGS.noRepositories}</div>
          ) : (
            <div
              role="listbox"
              aria-label={STRINGS.repositoriesList}
              className="flex max-h-64 flex-col gap-0.5 overflow-y-auto rounded-medium border border-muted p-1"
            >
              {repositories.map((repository) => {
                const busy = openingRepo === repository.fullName;
                return (
                  <PickerRow
                    key={repository.id}
                    icon="repo"
                    title={repository.fullName}
                    description={repository.description ?? (repository.isPrivate ? STRINGS.privateLabel : undefined)}
                    trailing={busy ? STRINGS.cloning : undefined}
                    disabled={opening}
                    onSelect={() => void handleOpenRepository(repository)}
                  />
                );
              })}
            </div>
          )}

          {signedIn === true && !loadingRepos && !reposError && repositories.length > 0 ? (
            <span className="px-1 text-caption text-muted">{STRINGS.cloneLocationHint}</span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function WorkspacePicker({
  value,
  onChange,
  className,
  disabled = false,
  placement = 'top',
  selectedWorkspace = null,
}: WorkspacePickerProps) {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState(false);
  const [knownWorkspaces, setKnownWorkspaces] = useState<PickerWorkspace[]>([]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (rootRef.current && event.target instanceof Node && rootRef.current.contains(event.target)) return;
      setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  const handleWorkspacesResolved = useCallback((resolved: PickerWorkspace[]) => {
    setKnownWorkspaces((previous) => {
      const resolvedIds = new Set(resolved.map((workspace) => workspace.id));
      return [...resolved, ...previous.filter((workspace) => !resolvedIds.has(workspace.id))];
    });
  }, []);

  const handleSelect = useCallback(
    (workspace: PickerWorkspace | null) => {
      if (workspace) handleWorkspacesResolved([workspace]);
      onChange(workspace ? workspace.id : null, workspace);
      setOpen(false);
    },
    [handleWorkspacesResolved, onChange],
  );

  const handleConnectGithub = useCallback(() => {
    prepareSettingsTab('account');
    setOpen(false);
    navigate('/settings');
  }, [navigate]);

  const selected = useMemo(() => {
    if (!value) return null;
    if (selectedWorkspace && selectedWorkspace.id === value) return selectedWorkspace;
    return knownWorkspaces.find((workspace) => workspace.id === value) ?? null;
  }, [value, selectedWorkspace, knownWorkspaces]);

  const triggerLabel = selected ? selected.name : value ? value : STRINGS.noWorkspaceSelected;

  return (
    <div ref={rootRef} className={cx('relative inline-block min-w-0', className)}>
      <button
        type="button"
        aria-label={`${STRINGS.ariaLabel}: ${triggerLabel}`}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((previous) => !previous)}
        className={cx(
          'flex h-7 max-w-[280px] cursor-pointer items-center gap-1 rounded-medium border-0 bg-transparent px-2 text-body-small text-default hover:bg-control-transparent-hover focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50',
          selected ? false : 'text-muted',
        )}
      >
        <WorkspaceIcon name={selected?.isGit ? 'repo' : 'workspace'} size={14} className="shrink-0" />
        <span className="min-w-0 truncate">{triggerLabel}</span>
        {selected?.branch ? (
          <span className="hidden min-w-0 max-w-[110px] truncate font-mono text-caption text-muted sm:inline">{selected.branch}</span>
        ) : null}
        <WorkspaceIcon name="chevron-down" size={12} className="shrink-0" />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label={STRINGS.ariaLabel}
          className={cx(
            'absolute z-context-menu flex w-[380px] max-w-[calc(100vw-1rem)] flex-col rounded-large surface-floating bg-clip-padding shadow-[var(--shadow-floating-border-medium)]',
            placement === 'top' ? 'bottom-full left-0 mb-1' : 'top-full left-0 mt-1',
          )}
        >
          <WorkspacePickerPanel
            value={value}
            onSelect={handleSelect}
            onConnectGithub={handleConnectGithub}
            onWorkspacesLoaded={handleWorkspacesResolved}
          />
        </div>
      ) : null}
    </div>
  );
}

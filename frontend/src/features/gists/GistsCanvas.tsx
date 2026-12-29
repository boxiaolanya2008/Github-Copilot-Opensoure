import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { createGist, deleteGist as deleteGistRequest, gistErrorMessage, isGistAuthError, listGists, updateGist } from './gistsApi';
import { loadGistsCanvasState, saveGistsCanvasState } from './gistsCanvasState';
import {
  buildGistTree,
  createDraftKey,
  filesInFolder,
  gistDeleteMessage,
  gistFileDeleteMessage,
  gistFileCountLabel,
  gistFolderDeleteMessage,
  gistTitle,
  gistWebUrl,
  nextUntitledFilename,
  sortGists,
  toDraftFiles,
  validateGistDraft,
} from './gistsModel';
import type { GistDraftFile, GistSortOrder, GistSummary, GistTreeNode, GistsCanvasProps, GistsCanvasState } from './types';

type GistView = { kind: 'empty' } | { kind: 'create'; key: string } | { kind: 'edit'; gistId: string; filename?: string };

type SaveStatus = 'idle' | 'editing' | 'saving' | 'saved' | 'error';

type GistsLoadState = 'loading' | 'ready' | 'signed-out' | 'error';

interface DraftState {
  key: string;
  gistId: string | null;
  description: string;
  isPublic: boolean;
  files: GistDraftFile[];
  activeFileKey: string;
}

const AUTOSAVE_DELAY_MS = 1200;

const ICON_BUTTON_CLASS =
  'flex h-7 w-7 shrink-0 items-center justify-center rounded-medium border border-transparent text-default outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50';

const TEXT_BUTTON_CLASS =
  'rounded-medium border border-muted px-2 py-1 text-body-small text-default outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50';

function cloneGist(gist: GistSummary): GistSummary {
  return { ...gist, files: gist.files.map((file) => ({ ...file })) };
}

function buildEditDraft(gist: GistSummary, filename?: string): DraftState {
  const files = toDraftFiles(gist.files);
  const active = files.find((file) => file.filename === filename) ?? files[0];
  return {
    key: gist.id,
    gistId: gist.id,
    description: gist.description ?? '',
    isPublic: gist.public,
    files,
    activeFileKey: active?.key ?? '',
  };
}

function buildCreateDraft(key: string): DraftState {
  const file: GistDraftFile = { key: createDraftKey(), filename: 'untitled.txt', content: '' };
  return { key, gistId: null, description: '', isPublic: false, files: [file], activeFileKey: file.key };
}

function statusLabel(status: SaveStatus, isNew: boolean): string {
  switch (status) {
    case 'editing':
      return 'Edited';
    case 'saving':
      return 'Saving...';
    case 'saved':
      return 'Saved';
    case 'error':
      return 'Not saved';
    default:
      return isNew ? '' : 'Saved';
  }
}

function formatUpdated(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function buildGistFilePatch(existing: GistSummary, files: GistDraftFile[]): Record<string, { content?: string; filename?: string } | null> {
  const existingByName = new Map(existing.files.map((file) => [file.filename, file]));
  const patch: Record<string, { content?: string; filename?: string } | null> = {};
  const claimed = new Set<string>();
  for (const file of files) {
    const newName = file.filename.trim();
    const originalName = (file.originalFilename ?? newName).trim();
    const original = existingByName.get(originalName);
    if (original && !claimed.has(originalName)) {
      claimed.add(originalName);
      if (originalName !== newName) {
        patch[originalName] = { filename: newName };
        patch[newName] = { content: file.content };
      } else if (original.content !== file.content) {
        patch[newName] = { content: file.content };
      }
    } else {
      patch[newName] = { content: file.content };
    }
  }
  for (const old of existing.files) {
    if (!claimed.has(old.filename)) patch[old.filename] = null;
  }
  return patch;
}

export function GistsCanvas({
  openGistId,
  initialFilename,
  initialGists,
  className = '',
  onAttach,
  onGistChange,
  onGistDeleted,
}: GistsCanvasProps) {
  const [persisted] = useState<GistsCanvasState>(() => loadGistsCanvasState());
  const [gists, setGistsState] = useState<GistSummary[]>(() => (initialGists ?? []).map(cloneGist));
  const gistsRef = useRef(gists);
  const setGists = useCallback((next: GistSummary[]) => {
    gistsRef.current = next;
    setGistsState(next);
  }, []);
  const [loadState, setLoadState] = useState<GistsLoadState>(() => (initialGists ? 'ready' : 'loading'));
  const [loadError, setLoadError] = useState<string | null>(null);

  const [view, setView] = useState<GistView>(() => {
    const candidateId = openGistId ?? persisted.openGist?.id;
    const candidate = candidateId ? gists.find((gist) => gist.id === candidateId) : undefined;
    if (candidate) {
      return { kind: 'edit', gistId: candidate.id, filename: initialFilename ?? persisted.openGist?.filename };
    }
    return { kind: 'empty' };
  });
  const [draft, setDraftState] = useState<DraftState | null>(() => {
    const candidateId = openGistId ?? persisted.openGist?.id;
    const candidate = candidateId ? gists.find((gist) => gist.id === candidateId) : undefined;
    return candidate ? buildEditDraft(candidate, initialFilename ?? persisted.openGist?.filename) : null;
  });
  const draftRef = useRef(draft);
  const setDraft = useCallback((next: DraftState | null) => {
    draftRef.current = next;
    setDraftState(next);
  }, []);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sortOrder, setSortOrder] = useState<GistSortOrder>(persisted.sortOrder);
  const [explorerOpen, setExplorerOpen] = useState(persisted.explorerOpen);
  const [expandedGists, setExpandedGists] = useState<Set<string>>(
    () => new Set(view.kind === 'edit' ? [view.gistId] : gists[0] ? [gists[0].id] : []),
  );
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [editingDescription, setEditingDescription] = useState(false);
  const [renamingFileKey, setRenamingFileKey] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const saveTimerRef = useRef<number | null>(null);
  const newGistKeyRef = useRef(0);

  useEffect(
    () => () => {
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    },
    [],
  );

  const reloadGists = useCallback(async () => {
    if (initialGists) {
      setLoadState('ready');
      return;
    }
    setLoadState('loading');
    setLoadError(null);
    try {
      const list = await listGists();
      setGists(list.map(cloneGist));
      setLoadState('ready');
      const remembered = persisted.openGist;
      if (remembered) {
        const target = list.find((item) => item.id === remembered.id);
        if (target) {
          const nextDraft = buildEditDraft(target, remembered.filename);
          setDraft(nextDraft);
          setView({
            kind: 'edit',
            gistId: target.id,
            filename: nextDraft.files.find((file) => file.key === nextDraft.activeFileKey)?.filename,
          });
          setExpandedGists(new Set([target.id]));
        }
      }
    } catch (err) {
      setLoadError(gistErrorMessage(err));
      setLoadState(isGistAuthError(err) ? 'signed-out' : 'error');
    }
  }, [initialGists, persisted.openGist, setDraft, setGists]);

  useEffect(() => {
    if (!initialGists) void reloadGists();
  }, [initialGists, reloadGists]);

  useEffect(() => {
    saveGistsCanvasState({
      openGist: view.kind === 'edit' ? { id: view.gistId, ...(view.filename ? { filename: view.filename } : {}) } : null,
      accountId: persisted.accountId,
      explorerOpen,
      sortOrder,
    });
  }, [explorerOpen, persisted.accountId, sortOrder, view]);

  const sortedGists = useMemo(() => sortGists(gists, sortOrder), [gists, sortOrder]);
  const gist = view.kind === 'edit' ? gists.find((item) => item.id === view.gistId) ?? null : null;
  const isCreating = view.kind === 'create';
  const activeFile = draft?.files.find((file) => file.key === draft.activeFileKey) ?? draft?.files[0] ?? null;

  const say = useCallback((message: string) => {
    setStatusMessage(message);
    window.setTimeout(() => setStatusMessage((current) => (current === message ? null : current)), 2600);
  }, []);

  const persistNow = useCallback(async (): Promise<boolean> => {
    const current = draftRef.current;
    if (!current) return false;
    const validation = validateGistDraft(current.files);
    if (validation) {
      setStatus('error');
      setError(validation.message);
      return false;
    }
    const normalizedFiles = current.files.map((file) => ({
      ...file,
      filename: file.filename.trim(),
      originalFilename: file.filename.trim(),
      originalContent: file.content,
    }));
    setError(null);
    if (current.gistId !== null) {
      const existing = gistsRef.current.find((item) => item.id === current.gistId);
      if (!existing) return false;
      const filePatch = buildGistFilePatch(existing, current.files);
      const description = current.description.trim();
      const descriptionChanged = (existing.description ?? '') !== description;
      if (!descriptionChanged && Object.keys(filePatch).length === 0) {
        setDraft({ ...current, files: normalizedFiles });
        return true;
      }
      setStatus('saving');
      try {
        const updated = await updateGist({ id: existing.id, description, files: filePatch });
        const merged = cloneGist(updated);
        setGists(gistsRef.current.map((item) => (item.id === merged.id ? merged : item)));
        onGistChange?.(merged);
        setDraft({ ...current, files: normalizedFiles, description: merged.description ?? '', isPublic: merged.public });
        setStatus('saved');
        return true;
      } catch (err) {
        setStatus('error');
        setError(gistErrorMessage(err));
        return false;
      }
    }
    setStatus('saving');
    try {
      const created = await createGist({
        description: current.description.trim(),
        isPublic: current.isPublic,
        files: normalizedFiles.map((file) => ({ filename: file.filename, content: file.content })),
      });
      const createdGist = cloneGist(created);
      setGists([createdGist, ...gistsRef.current]);
      onGistChange?.(createdGist);
      const nextDraft: DraftState = {
        ...current,
        gistId: createdGist.id,
        key: createdGist.id,
        description: createdGist.description ?? '',
        isPublic: createdGist.public,
        files: normalizedFiles,
      };
      setDraft(nextDraft);
      const active = normalizedFiles.find((file) => file.key === nextDraft.activeFileKey) ?? normalizedFiles[0];
      setView({ kind: 'edit', gistId: createdGist.id, filename: active?.filename });
      setExpandedGists((state) => new Set(state).add(createdGist.id));
      setStatus('saved');
      return true;
    } catch (err) {
      setStatus('error');
      setError(gistErrorMessage(err));
      return false;
    }
  }, [onGistChange, setDraft, setGists]);

  const scheduleAutosave = useCallback(() => {
    if (draftRef.current?.gistId === null) return;
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void persistNow();
    }, AUTOSAVE_DELAY_MS);
  }, [persistNow]);

  const flushPending = useCallback(async (): Promise<boolean> => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
      return persistNow();
    }
    return true;
  }, [persistNow]);

  const openGist = useCallback(
    async (gistId: string, filename?: string) => {
      if (view.kind === 'edit' && view.gistId === gistId) {
        const target = gistsRef.current.find((item) => item.id === gistId);
        if (target && filename) {
          const match = draftRef.current?.files.find((file) => file.filename === filename);
          if (match) {
            const next = { ...draftRef.current!, activeFileKey: match.key };
            setDraft(next);
            setView({ kind: 'edit', gistId, filename: match.filename });
            return;
          }
        }
      }
      if (!(await flushPending())) return;
      const target = gistsRef.current.find((item) => item.id === gistId);
      if (!target) return;
      const nextDraft = buildEditDraft(target, filename);
      setDraft(nextDraft);
      setView({ kind: 'edit', gistId, filename: nextDraft.files.find((file) => file.key === nextDraft.activeFileKey)?.filename });
      setStatus('idle');
      setError(null);
      setEditingDescription(false);
      setRenamingFileKey(null);
      setExpandedGists((current) => new Set(current).add(gistId));
    },
    [flushPending, setDraft, view],
  );

  const startCreate = useCallback(async () => {
    if (!(await flushPending())) return;
    newGistKeyRef.current += 1;
    const key = `create-${Date.now()}-${newGistKeyRef.current}`;
    setDraft(buildCreateDraft(key));
    setView({ kind: 'create', key });
    setStatus('idle');
    setError(null);
    setEditingDescription(false);
    setRenamingFileKey(null);
    setSidebarOpen(true);
  }, [flushPending, setDraft]);

  useEffect(() => {
    if (!openGistId) return;
    if (view.kind === 'edit' && view.gistId === openGistId) return;
    if (view.kind === 'empty' || view.kind === 'edit') {
      const target = gistsRef.current.find((item) => item.id === openGistId);
      if (target) openGist(openGistId, initialFilename);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openGistId, initialFilename]);

  const updateDraft = useCallback(
    (updater: (current: DraftState) => DraftState, options: { autosave?: boolean } = {}) => {
      const current = draftRef.current;
      if (!current) return;
      const next = updater(current);
      setDraft(next);
      setStatus('editing');
      if (options.autosave !== false) scheduleAutosave();
    },
    [scheduleAutosave, setDraft],
  );

  const selectFile = useCallback(
    (key: string) => {
      const current = draftRef.current;
      if (!current) return;
      const file = current.files.find((item) => item.key === key);
      if (!file) return;
      const next = { ...current, activeFileKey: key };
      setDraft(next);
      setView((currentView) =>
        currentView.kind === 'edit' ? { ...currentView, filename: file.filename } : currentView,
      );
    },
    [setDraft],
  );

  const addFile = useCallback(() => {
    const current = draftRef.current;
    if (!current) return;
    const file: GistDraftFile = {
      key: createDraftKey(),
      filename: nextUntitledFilename(current.files),
      content: '',
    };
    const next = { ...current, files: [...current.files, file], activeFileKey: file.key };
    setDraft(next);
    setStatus('editing');
    setRenamingFileKey(file.key);
    setRenameDraft(file.filename);
  }, [setDraft]);

  const commitRename = useCallback(() => {
    if (renamingFileKey === null) return;
    const key = renamingFileKey;
    const nextName = renameDraft.trim() || 'untitled.txt';
    setRenamingFileKey(null);
    setRenameDraft('');
    const current = draftRef.current;
    if (!current) return;
    const existing = current.files.find((file) => file.key === key);
    if (!existing || existing.filename === nextName) return;
    updateDraft((draftState) => ({
      ...draftState,
      files: draftState.files.map((file) => (file.key === key ? { ...file, filename: nextName } : file)),
    }));
    if (activeFile && activeFile.key === key) {
      setView((currentView) => (currentView.kind === 'edit' ? { ...currentView, filename: nextName } : currentView));
    }
  }, [activeFile, renameDraft, renamingFileKey, updateDraft]);

  const deleteFile = useCallback(
    (filename: string) => {
      const current = draftRef.current;
      if (!current) return;
      const gistName = current.gistId
        ? gistTitle(gistsRef.current.find((item) => item.id === current.gistId) ?? { description: current.description, files: current.files })
        : current.description.trim() || 'Untitled';
      if (!window.confirm(gistFileDeleteMessage(gistName, filename))) return;
      if (current.files.length <= 1) {
        setStatus('error');
        setError('A gist needs at least one file. Delete the gist instead.');
        return;
      }
      const remaining = current.files.filter((file) => file.filename !== filename);
      const activeRemoved = !remaining.some((file) => file.key === current.activeFileKey);
      const next: DraftState = {
        ...current,
        files: remaining,
        activeFileKey: activeRemoved ? remaining[0].key : current.activeFileKey,
      };
      setDraft(next);
      setStatus('editing');
      if (activeRemoved) {
        setView((currentView) => (currentView.kind === 'edit' ? { ...currentView, filename: remaining[0].filename } : currentView));
      }
      scheduleAutosave();
    },
    [gist, scheduleAutosave, setDraft],
  );

  const deleteFolder = useCallback(
    (folderPath: string) => {
      const current = draftRef.current;
      if (!current) return;
      const names = filesInFolder(current.files, folderPath);
      if (names.length === 0) return;
      const gistName = current.gistId
        ? gistTitle(gistsRef.current.find((item) => item.id === current.gistId) ?? { description: current.description, files: current.files })
        : current.description.trim() || 'Untitled';
      if (!window.confirm(gistFolderDeleteMessage(gistName, folderPath, names.length))) return;
      const nameSet = new Set(names);
      const remaining = current.files.filter((file) => !nameSet.has(file.filename));
      if (remaining.length === 0) {
        setStatus('error');
        setError('A gist needs at least one file. Delete the gist instead.');
        return;
      }
      const activeRemoved = !remaining.some((file) => file.key === current.activeFileKey);
      setDraft({
        ...current,
        files: remaining,
        activeFileKey: activeRemoved ? remaining[0].key : current.activeFileKey,
      });
      setStatus('editing');
      if (activeRemoved) {
        setView((currentView) => (currentView.kind === 'edit' ? { ...currentView, filename: remaining[0].filename } : currentView));
      }
      scheduleAutosave();
    },
    [scheduleAutosave, setDraft],
  );

  const deleteGist = useCallback(
    async (gistId: string) => {
      const target = gistsRef.current.find((item) => item.id === gistId);
      if (!target) return;
      if (!window.confirm(gistDeleteMessage(gistTitle(target), target.files.length))) return;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      try {
        await deleteGistRequest(gistId);
      } catch (err) {
        setError(gistErrorMessage(err));
        return;
      }
      setGists(gistsRef.current.filter((item) => item.id !== gistId));
      if (view.kind === 'edit' && view.gistId === gistId) {
        setView({ kind: 'empty' });
        setDraft(null);
        setStatus('idle');
        setError(null);
      }
      onGistDeleted?.(gistId);
      say('Gist deleted');
    },
    [onGistDeleted, say, setDraft, setGists, view],
  );

  const copyContents = useCallback(async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      say('Copied');
    } catch {
      say("Couldn't copy");
    }
  }, [activeFile, say]);

  const copyGistLink = useCallback(
    async (target: GistSummary) => {
      try {
        await navigator.clipboard.writeText(gistWebUrl(target));
        say('Link copied');
      } catch {
        say("Couldn't copy");
      }
    },
    [say],
  );

  const openOnGitHub = useCallback((target: GistSummary) => {
    window.open(gistWebUrl(target), '_blank', 'noopener,noreferrer');
  }, []);

  const attachActive = useCallback(() => {
    if (!gist || !activeFile) return;
    const file = { filename: activeFile.filename.trim(), content: activeFile.content };
    if (onAttach) {
      onAttach(gist, file);
    } else {
      say('Attach gist to prompt');
    }
  }, [activeFile, gist, onAttach, say]);

  const toggleGistExpanded = useCallback((gistId: string) => {
    setExpandedGists((current) => {
      const next = new Set(current);
      if (next.has(gistId)) next.delete(gistId);
      else next.add(gistId);
      return next;
    });
  }, []);

  const toggleFolderExpanded = useCallback((path: string) => {
    setExpandedFolders((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  const statusText = statusLabel(status, isCreating);
  const gistFiles = draft?.files ?? [];
  const explorerTree = useMemo(() => buildGistTree(gistFiles), [gistFiles]);

  const sidebarToggle = (
    <button
      type="button"
      aria-label="Gists list"
      aria-pressed={sidebarOpen}
      title={sidebarOpen ? 'Hide gists' : 'Show gists'}
      onClick={() => setSidebarOpen((open) => !open)}
      className={ICON_BUTTON_CLASS}
    >
      ☰
    </button>
  );

  return (
    <div className={`flex h-full min-h-0 bg-default text-default ${className}`}>
      <aside
        aria-label="Gists list"
        hidden={!sidebarOpen}
        className="flex min-h-0 shrink-0 flex-col border-r border-muted"
        style={{ width: 280 }}
      >
        <div className="flex h-10 shrink-0 items-center gap-1 px-2">
          <button
            type="button"
            aria-label="New gist"
            title="New gist"
            onClick={startCreate}
            className={ICON_BUTTON_CLASS}
          >
            +
          </button>
          <select
            aria-label="Order gists"
            title="Order gists"
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value as GistSortOrder)}
            className="h-7 min-w-0 flex-1 rounded-medium border border-muted bg-default px-1.5 text-body-small text-default"
          >
            <option value="name-asc">Name (A-Z)</option>
            <option value="name-desc">Name (Z-A)</option>
            <option value="updated">Updated</option>
            <option value="created">Created</option>
          </select>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
          {sortedGists.length === 0 ? (
            <div className="px-2 py-1 text-caption text-muted">No gists yet</div>
          ) : (
            sortedGists.map((item) => {
              const expanded = expandedGists.has(item.id);
              const selected = view.kind === 'edit' && view.gistId === item.id;
              return (
                <div key={item.id}>
                  <div className="group flex min-w-0 items-center gap-1">
                    <button
                      type="button"
                      aria-label={expanded ? 'Collapse gist' : 'Expand gist'}
                      onClick={() => toggleGistExpanded(item.id)}
                      className="flex h-7 w-5 shrink-0 items-center justify-center text-caption text-muted"
                    >
                      {expanded ? '▾' : '▸'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openGist(item.id)}
                      title={gistFileCountLabel(item)}
                      aria-current={selected ? 'true' : undefined}
                      className="flex h-7 min-w-0 flex-1 items-center gap-1 rounded-medium px-1 text-left font-normal! hover:bg-muted"
                      style={{ background: selected ? 'var(--bgColor-accent-muted)' : undefined }}
                    >
                      <span className="min-w-0 flex-1 truncate text-body-ui text-default">{gistTitle(item)}</span>
                      <span className="shrink-0 px-1 text-caption text-muted">{item.public ? 'Public' : 'Secret'}</span>
                    </button>
                    <span className="flex shrink-0 items-center opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                      <button
                        type="button"
                        aria-label="Copy gist link"
                        title="Copy gist link"
                        onClick={() => void copyGistLink(item)}
                        className={ICON_BUTTON_CLASS}
                      >
                        ⧉
                      </button>
                      <button
                        type="button"
                        aria-label="Delete gist..."
                        title="Delete gist..."
                        onClick={() => deleteGist(item.id)}
                        className={ICON_BUTTON_CLASS}
                      >
                        ×
                      </button>
                    </span>
                  </div>
                  {expanded ? (
                    <div className="ml-3 flex flex-col">
                      {item.files.map((file) => (
                        <button
                          key={file.filename}
                          type="button"
                          onClick={() => openGist(item.id, file.filename)}
                          className="flex h-7 min-w-0 items-center px-1 text-left text-body-small text-muted hover:bg-muted"
                          title={file.filename}
                        >
                          <span className="min-w-0 truncate">{file.filename}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {loadState !== 'ready' ? (
          <>
            <div className="flex h-10 shrink-0 items-center gap-1 border-b border-muted px-2">{sidebarToggle}</div>
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
              {loadState === 'loading' ? (
                <p className="text-body-small text-muted">Loading gists…</p>
              ) : loadState === 'signed-out' ? (
                <>
                  <p className="text-body-ui font-semibold text-default">Sign in to GitHub to continue</p>
                  <p className="max-w-md text-body-small text-muted">
                    Connect your GitHub account in Settings to view, create, and edit your gists.
                  </p>
                  <button type="button" className={TEXT_BUTTON_CLASS} onClick={() => void reloadGists()}>
                    Retry
                  </button>
                </>
              ) : (
                <>
                  <p className="text-body-ui font-semibold text-default">Couldn&apos;t load gists</p>
                  <p className="max-w-md text-body-small text-muted">{loadError ?? 'GitHub request failed.'}</p>
                  <button type="button" className={TEXT_BUTTON_CLASS} onClick={() => void reloadGists()}>
                    Retry
                  </button>
                </>
              )}
            </div>
          </>
        ) : view.kind === 'empty' || !draft ? (
          <>
            <div className="flex h-10 shrink-0 items-center gap-1 border-b border-muted px-2">{sidebarToggle}</div>
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
              {gists.length === 0 ? (
                <>
                  <p className="text-body-ui font-semibold text-default">No gists yet</p>
                  <p className="text-body-small text-muted">Create a gist to share a snippet, note, or file.</p>
                  <button type="button" className={TEXT_BUTTON_CLASS} onClick={startCreate}>
                    New gist
                  </button>
                </>
              ) : (
                <>
                  <p className="text-body-ui font-semibold text-default">No gist open</p>
                  <p className="text-body-small text-muted">Choose a gist from the list, or start a new one.</p>
                  <button type="button" className={TEXT_BUTTON_CLASS} onClick={startCreate}>
                    New gist
                  </button>
                </>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="flex h-10 shrink-0 items-center justify-between gap-1 border-b border-muted px-2">
              <div className="flex min-w-0 flex-1 items-center gap-1">
                {sidebarToggle}
                {view.kind === 'create' || editingDescription || !gist ? (
                  <input
                    aria-label="Gist description"
                    placeholder="Gist description"
                    value={draft.description}
                    onChange={(event) => {
                      const value = event.target.value;
                      updateDraft((current) => ({ ...current, description: value }));
                    }}
                    onBlur={() => {
                      if (view.kind === 'edit') setEditingDescription(false);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === 'Escape') setEditingDescription(false);
                    }}
                    className="h-7 min-w-0 flex-1 rounded-medium border border-muted bg-default px-1.5 text-body-small text-default outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    title="Edit description"
                    onClick={() => setEditingDescription(true)}
                    className="flex h-7 min-w-0 items-center px-1 font-normal!"
                  >
                    <span className="min-w-0 truncate text-body-ui font-medium text-default">
                      {draft.description.trim() || 'Untitled'}
                    </span>
                  </button>
                )}
                <span className="flex shrink-0 items-center gap-1 px-1 text-caption text-muted">
                  <select
                    aria-label="Visibility"
                    title={`Visibility: ${draft.isPublic ? 'Public' : 'Secret'}`}
                    value={draft.isPublic ? 'public' : 'secret'}
                    onChange={(event) => {
                      const isPublic = event.target.value === 'public';
                      updateDraft((current) => ({ ...current, isPublic }));
                    }}
                    className="rounded-small border border-muted bg-default px-1 text-caption text-muted"
                  >
                    <option value="secret">Secret</option>
                    <option value="public">Public</option>
                  </select>
                  {statusText ? <span>{statusText}</span> : null}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button type="button" title="File and gist actions" aria-label="File and gist actions" className={ICON_BUTTON_CLASS}>
                  ⋯
                </button>
                {view.kind === 'edit' && gist ? (
                  <>
                    <button
                      type="button"
                      aria-label="New file"
                      title="New file"
                      onClick={addFile}
                      className={TEXT_BUTTON_CLASS}
                    >
                      New file
                    </button>
                    <button type="button" aria-label="Copy contents" title="Copy contents" onClick={() => void copyContents()} className={ICON_BUTTON_CLASS}>
                      ⧉
                    </button>
                    <button
                      type="button"
                      aria-label="Rename file"
                      title="Rename file"
                      onClick={() => {
                        if (!activeFile) return;
                        setRenamingFileKey(activeFile.key);
                        setRenameDraft(activeFile.filename);
                      }}
                      className={ICON_BUTTON_CLASS}
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      aria-label="Attach to prompt"
                      title="Attach to prompt"
                      onClick={attachActive}
                      className={TEXT_BUTTON_CLASS}
                    >
                      Attach to prompt
                    </button>
                    <button
                      type="button"
                      aria-label="Open on GitHub"
                      title="Open on GitHub"
                      onClick={() => openOnGitHub(gist)}
                      className={TEXT_BUTTON_CLASS}
                    >
                      Open on GitHub
                    </button>
                    <button
                      type="button"
                      aria-label="Delete gist"
                      title="Delete gist..."
                      onClick={() => deleteGist(gist.id)}
                      className={TEXT_BUTTON_CLASS}
                    >
                      Delete gist
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className={TEXT_BUTTON_CLASS}
                    disabled={status === 'saving'}
                    onClick={() => {
                      persistNow();
                    }}
                  >
                    {status === 'saving' ? 'Creating...' : 'Create gist'}
                  </button>
                )}
              </div>
            </div>
            <div className="relative flex min-h-0 flex-1">
              {explorerOpen && view.kind === 'edit' ? (
                <aside className="flex min-h-0 w-56 shrink-0 flex-col border-r border-muted" aria-label="Gist files">
                  <div className="flex h-10 shrink-0 items-center justify-between gap-1 border-b border-muted px-2">
                    <span className="min-w-0 truncate px-1 text-body-ui font-medium text-default">{gist ? gistTitle(gist) : 'Gist'}</span>
                    <button type="button" aria-label="New file" title="New file" onClick={addFile} className={ICON_BUTTON_CLASS}>
                      +
                    </button>
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto px-1 py-1">
                    <GistExplorerNodes
                      nodes={explorerTree}
                      depth={0}
                      activeFilename={activeFile?.filename ?? null}
                      expandedFolders={expandedFolders}
                      onToggleFolder={toggleFolderExpanded}
                      onOpenFile={(filename) => {
                        const target = draft.files.find((file) => file.filename === filename);
                        if (target) selectFile(target.key);
                      }}
                      onDeleteFile={deleteFile}
                      onDeleteFolder={deleteFolder}
                    />
                  </div>
                  <div className="flex shrink-0 items-center gap-1 border-t border-muted px-2 py-1 text-caption text-muted">
                    <span>{gistFiles.length} files in this gist</span>
                  </div>
                </aside>
              ) : null}
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex h-10 shrink-0 items-center justify-between gap-1 border-b border-muted px-2">
                  <div className="flex min-w-0 flex-1 items-center gap-1">
                    <button
                      type="button"
                      aria-label="Toggle explorer"
                      aria-pressed={explorerOpen}
                      title={explorerOpen ? 'Hide explorer' : 'Show explorer'}
                      onClick={() => setExplorerOpen((open) => !open)}
                      className={ICON_BUTTON_CLASS}
                    >
                      ◧
                    </button>
                    {view.kind === 'create' || renamingFileKey === activeFile?.key ? (
                      <input
                        aria-label="Filename including extension"
                        placeholder="untitled.txt"
                        value={renamingFileKey === activeFile?.key ? renameDraft : activeFile?.filename ?? ''}
                        onChange={(event) => {
                          if (renamingFileKey === activeFile?.key) {
                            setRenameDraft(event.target.value);
                            return;
                          }
                          const value = event.target.value;
                          updateDraft((current) => ({
                            ...current,
                            files: current.files.map((file) =>
                              file.key === current.activeFileKey ? { ...file, filename: value } : file,
                            ),
                          }));
                        }}
                        onKeyDown={(event) => {
                          if (renamingFileKey === activeFile?.key) {
                            if (event.key === 'Enter') commitRename();
                            else if (event.key === 'Escape') {
                              setRenamingFileKey(null);
                              setRenameDraft('');
                            }
                          }
                        }}
                        onBlur={() => {
                          if (renamingFileKey === activeFile?.key) commitRename();
                        }}
                        className="flex h-7 min-w-0 flex-1 items-center rounded-medium border border-muted bg-default px-1 text-body-small text-default outline-none"
                      />
                    ) : gistFiles.length > 1 ? (
                      <select
                        aria-label="File"
                        title={activeFile ? `${gist ? gistTitle(gist) : 'Gist'}, showing ${activeFile.filename}` : 'File'}
                        value={activeFile?.key ?? ''}
                        onChange={(event) => selectFile(event.target.value)}
                        className="h-7 min-w-0 flex-1 rounded-medium border border-muted bg-default px-1.5 text-body-small text-default"
                      >
                        {gistFiles.map((file) => (
                          <option key={file.key} value={file.key}>
                            {file.filename}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="min-w-0 truncate px-1 text-body-small text-default">{activeFile?.filename ?? 'untitled.txt'}</span>
                    )}
                  </div>
                  <span className="flex shrink-0 items-center gap-1 px-1 text-caption text-muted">
                    {statusMessage ? <span>{statusMessage}</span> : null}
                  </span>
                </div>
                <div className="relative min-h-0 flex-1">
                  {activeFile ? (
                    <textarea
                      aria-label={`Contents of ${activeFile.filename}`}
                      placeholder="Start writing..."
                      value={activeFile.content}
                      readOnly={activeFile.truncated}
                      onChange={(event) => {
                        const value = event.target.value;
                        updateDraft((current) => ({
                          ...current,
                          files: current.files.map((file) =>
                            file.key === activeFile.key ? { ...file, content: value } : file,
                          ),
                        }));
                      }}
                      onKeyDown={(event: KeyboardEvent<HTMLTextAreaElement>) => {
                        if (event.key === 'Tab') {
                          event.preventDefault();
                          const target = event.currentTarget;
                          const start = target.selectionStart;
                          const end = target.selectionEnd;
                          const value = `${activeFile.content.slice(0, start)}  ${activeFile.content.slice(end)}`;
                          updateDraft((current) => ({
                            ...current,
                            files: current.files.map((file) => (file.key === activeFile.key ? { ...file, content: value } : file)),
                          }));
                          requestAnimationFrame(() => {
                            target.selectionStart = target.selectionEnd = start + 2;
                          });
                        }
                      }}
                      spellCheck={false}
                      className="h-full w-full resize-none bg-default p-3 font-mono text-body-small text-default outline-none"
                      data-testid="gist-file-editor"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center p-4 text-body-small text-muted">
                      This file is no longer in the gist.
                    </div>
                  )}
                </div>
                {activeFile?.truncated ? (
                  <div className="flex items-center gap-2 px-2 py-1 text-caption text-muted">
                    This file is too large to edit here, so it&apos;s read-only.
                  </div>
                ) : null}
                {error ? (
                  <div className="flex items-center justify-between gap-2 border-t border-danger-muted px-3 py-2 text-body-small text-danger">
                    <span className="min-w-0 truncate">{error}</span>
                    {view.kind === 'edit' ? (
                      <button type="button" className={TEXT_BUTTON_CLASS} onClick={() => persistNow()}>
                        Retry save
                      </button>
                    ) : null}
                  </div>
                ) : null}
                {view.kind === 'edit' || view.kind === 'create' ? (
                  <div className="flex shrink-0 items-center gap-1 px-2 py-1 text-caption text-muted">
                    {view.kind === 'edit' && gist ? (
                      <>
                        <span>{formatUpdated(gist.updatedAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span>Edits autosave to GitHub as new revisions of this {draft.isPublic ? 'public' : 'secret'} gist.</span>
                      </>
                    ) : (
                      <span>Edits autosave to GitHub as new revisions of this {draft.isPublic ? 'public' : 'secret'} gist.</span>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

interface GistExplorerNodesProps {
  nodes: GistTreeNode[];
  depth: number;
  activeFilename: string | null;
  expandedFolders: Set<string>;
  onToggleFolder: (path: string) => void;
  onOpenFile: (key: string) => void;
  onDeleteFile: (filename: string) => void;
  onDeleteFolder: (path: string) => void;
}

function GistExplorerNodes({
  nodes,
  depth,
  activeFilename,
  expandedFolders,
  onToggleFolder,
  onOpenFile,
  onDeleteFile,
  onDeleteFolder,
}: GistExplorerNodesProps) {
  return (
    <>
      {nodes.map((node) => {
        if (node.kind === 'folder') {
          const expanded = expandedFolders.has(node.path);
          return (
            <div key={`folder:${node.path}`}>
              <div
                className="group flex h-7 min-w-0 items-center gap-1 rounded-medium px-1 hover:bg-muted"
                style={{ paddingLeft: 4 + depth * 12 }}
              >
                <button
                  type="button"
                  onClick={() => onToggleFolder(node.path)}
                  aria-expanded={expanded}
                  className="flex min-w-0 flex-1 items-center gap-1 text-left text-body-small text-default"
                >
                  <span aria-hidden="true" className="shrink-0 text-caption text-muted">
                    {expanded ? '▾' : '▸'}
                  </span>
                  <span className="min-w-0 truncate">{node.name}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Delete folder ${node.name}`}
                  title="Delete folder..."
                  onClick={() => onDeleteFolder(node.path)}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-small text-caption text-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-muted"
                >
                  ×
                </button>
              </div>
              {expanded ? (
                <GistExplorerNodes
                  nodes={node.children}
                  depth={depth + 1}
                  activeFilename={activeFilename}
                  expandedFolders={expandedFolders}
                  onToggleFolder={onToggleFolder}
                  onOpenFile={onOpenFile}
                  onDeleteFile={onDeleteFile}
                  onDeleteFolder={onDeleteFolder}
                />
              ) : null}
            </div>
          );
        }
        const active = node.filename === activeFilename;
        return (
          <div
            key={`file:${node.filename}`}
            className="group flex h-7 min-w-0 items-center gap-1 rounded-medium px-1 hover:bg-muted"
            style={{ paddingLeft: 4 + depth * 12, background: active ? 'var(--bgColor-accent-muted)' : undefined }}
          >
            <button
              type="button"
              onClick={() => onOpenFile(node.filename)}
              title={node.filename}
              className="flex min-w-0 flex-1 items-center gap-1 text-left text-body-small text-default"
            >
              <span className="min-w-0 truncate">{node.name}</span>
            </button>
            <button
              type="button"
              aria-label={`Delete file ${node.filename}`}
              title="Delete file..."
              onClick={() => onDeleteFile(node.filename)}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-small text-caption text-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-muted"
            >
              ×
            </button>
          </div>
        );
      })}
    </>
  );
}

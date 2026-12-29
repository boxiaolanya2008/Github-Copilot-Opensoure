import { useEffect, useRef, useState } from 'react';
import { createDemoGists } from './gistsDemoData';
import {
  GIST_SORT_ORDER_LABELS,
  filterGists,
  findGist,
  findGistFile,
  formatGistRelativeTime,
  gistDisplayName,
  gistFileLanguage,
  loadGistsCanvasState,
  saveGistsCanvasState,
  sortGists,
  validateGistFilename,
} from './gistsState';
import type {
  Gist,
  GistCanvasSelection,
  GistSortOrder,
  GistVisibility,
  GistsCanvasProps,
} from './types';

const SORT_ORDER_VALUES: GistSortOrder[] = ['name-asc', 'name-desc', 'updated', 'created'];

interface PendingDelete {
  kind: 'file' | 'gist';
  gistId: string;
  filename?: string;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function GistsCanvas({
  title,
  gists,
  accountId,
  initialSelection,
  initialSortOrder,
  initialExplorerOpen,
  persistState = true,
  readOnly = false,
  loading = false,
  error = null,
  onOpenFile,
  onSelectionChange,
  onCreateGist,
  onSaveGist,
  onDeleteGist,
  onAttachToPrompt,
  onGistsChange,
}: GistsCanvasProps) {
  const [persistedInit] = useState(() => (persistState ? loadGistsCanvasState() : null));
  const [gistsState, setGistsState] = useState<Gist[]>(() => gists ?? createDemoGists());
  const gistsRef = useRef(gistsState);
  gistsRef.current = gistsState;

  const [selection, setSelection] = useState<GistCanvasSelection | null>(() => {
    if (initialSelection !== undefined) {
      return initialSelection;
    }
    const persistedSelection = persistedInit?.openGist ?? null;
    if (persistedSelection) {
      const matchedGist = gistsState.find((gist) => gist.id === persistedSelection.id);
      if (matchedGist) {
        const filename = persistedSelection.filename;
        if (!filename || matchedGist.files.some((file) => file.filename === filename)) {
          return persistedSelection;
        }
        const firstFile = matchedGist.files[0];
        return firstFile ? { id: matchedGist.id, filename: firstFile.filename } : { id: matchedGist.id };
      }
    }
    const firstGist = gistsState[0];
    if (!firstGist) {
      return null;
    }
    const firstFile = firstGist.files[0];
    return firstFile ? { id: firstGist.id, filename: firstFile.filename } : { id: firstGist.id };
  });

  const [sortOrder, setSortOrder] = useState<GistSortOrder>(
    initialSortOrder ?? persistedInit?.sortOrder ?? 'updated',
  );
  const [explorerOpen, setExplorerOpen] = useState(
    initialExplorerOpen ?? persistedInit?.explorerOpen ?? true,
  );
  const [query, setQuery] = useState('');
  const [dirtyIds, setDirtyIds] = useState<string[]>([]);
  const [savingGistId, setSavingGistId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [filenameDraft, setFilenameDraft] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [attachedKeys, setAttachedKeys] = useState<string[]>([]);
  const draftCounterRef = useRef(0);

  useEffect(() => {
    if (gists) {
      gistsRef.current = gists;
      setGistsState(gists);
    }
  }, [gists]);

  const activeGist = findGist(gistsState, selection);
  const activeFile = findGistFile(activeGist, selection);

  useEffect(() => {
    setFilenameDraft(activeFile?.filename ?? '');
    setFileError(null);
  }, [activeGist?.id, activeFile?.filename]);

  useEffect(() => {
    if (!persistState) {
      return;
    }
    saveGistsCanvasState({
      openGist: selection,
      accountId: accountId ?? null,
      explorerOpen,
      sortOrder,
    });
  }, [persistState, selection, accountId, explorerOpen, sortOrder]);

  useEffect(() => {
    if (!notice) {
      return;
    }
    const timer = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const commitSelection = (next: GistCanvasSelection | null) => {
    setSelection(next);
    onSelectionChange?.(next);
  };

  const commitGists = (next: Gist[]) => {
    gistsRef.current = next;
    setGistsState(next);
    onGistsChange?.(next);
  };

  const updateGist = (gistId: string, mutate: (gist: Gist) => Gist) => {
    if (readOnly) {
      return;
    }
    commitGists(gistsRef.current.map((gist) => (gist.id === gistId ? mutate(gist) : gist)));
    setDirtyIds((previous) => (previous.includes(gistId) ? previous : [...previous, gistId]));
  };

  const openGistFile = (gist: Gist, filename: string) => {
    setPendingDelete(null);
    commitSelection({ id: gist.id, filename });
    onOpenFile?.(gist.id, filename);
  };

  const selectGist = (gist: Gist) => {
    const filename = gist.files[0]?.filename;
    if (filename) {
      openGistFile(gist, filename);
    } else {
      setPendingDelete(null);
      commitSelection({ id: gist.id });
    }
  };

  const createGist = () => {
    if (readOnly) {
      return;
    }
    draftCounterRef.current += 1;
    const timestamp = new Date().toISOString();
    const filename = 'gistfile1.txt';
    const draft: Gist = {
      id: `draft-${Date.now()}-${draftCounterRef.current}`,
      description: '',
      visibility: 'secret',
      files: [{ filename, content: '', language: 'Text' }],
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    commitGists([draft, ...gistsRef.current]);
    setDirtyIds((previous) => [...previous, draft.id]);
    setPendingDelete(null);
    openGistFile(draft, filename);
  };

  const addFile = () => {
    if (!activeGist || readOnly) {
      return;
    }
    let index = activeGist.files.length + 1;
    while (activeGist.files.some((file) => file.filename === `file${index}.txt`)) {
      index += 1;
    }
    const filename = `file${index}.txt`;
    updateGist(activeGist.id, (gist) => ({
      ...gist,
      files: [...gist.files, { filename, content: '', language: 'Text' }],
    }));
    openGistFile(activeGist, filename);
  };

  const updateActiveFileContent = (content: string) => {
    if (!activeGist || !activeFile) {
      return;
    }
    const targetFilename = activeFile.filename;
    updateGist(activeGist.id, (gist) => ({
      ...gist,
      files: gist.files.map((file) =>
        file.filename === targetFilename ? { ...file, content } : file,
      ),
    }));
  };

  const commitFilename = () => {
    if (!activeGist || !activeFile || readOnly) {
      return;
    }
    const nextFilename = filenameDraft.trim();
    if (nextFilename === activeFile.filename) {
      setFileError(null);
      return;
    }
    const validationError = validateGistFilename(
      activeGist.files,
      activeFile.filename,
      nextFilename,
    );
    if (validationError) {
      setFileError(validationError);
      return;
    }
    const previousFilename = activeFile.filename;
    updateGist(activeGist.id, (gist) => ({
      ...gist,
      files: gist.files.map((file) =>
        file.filename === previousFilename
          ? {
              ...file,
              filename: nextFilename,
              language: file.language ?? gistFileLanguage(nextFilename),
            }
          : file,
      ),
    }));
    setFileError(null);
    commitSelection({ id: activeGist.id, filename: nextFilename });
    onOpenFile?.(activeGist.id, nextFilename);
  };

  const confirmDeleteFile = () => {
    if (!activeGist || !activeFile || readOnly) {
      return;
    }
    if (activeGist.files.length <= 1) {
      setPendingDelete(null);
      setNotice('A gist needs at least one file. Delete the gist instead.');
      return;
    }
    const removedFilename = activeFile.filename;
    const remainingFiles = activeGist.files.filter((file) => file.filename !== removedFilename);
    updateGist(activeGist.id, (gist) => ({ ...gist, files: remainingFiles }));
    setPendingDelete(null);
    const nextFile = remainingFiles[0];
    if (nextFile) {
      commitSelection({ id: activeGist.id, filename: nextFile.filename });
      onOpenFile?.(activeGist.id, nextFile.filename);
    }
    setNotice('File deleted');
  };

  const confirmDeleteGist = async () => {
    const gistId = pendingDelete?.kind === 'gist' ? pendingDelete.gistId : null;
    if (!gistId || readOnly) {
      return;
    }
    const target = gistsRef.current.find((gist) => gist.id === gistId);
    if (!target) {
      setPendingDelete(null);
      return;
    }
    try {
      await onDeleteGist?.(target.id);
    } catch (deleteError) {
      setPendingDelete(null);
      setNotice(`Couldn't delete gist. ${errorMessage(deleteError)}`);
      return;
    }
    const remaining = gistsRef.current.filter((gist) => gist.id !== target.id);
    commitGists(remaining);
    setDirtyIds((previous) => previous.filter((id) => id !== target.id));
    setPendingDelete(null);
    const nextGist = remaining[0];
    if (nextGist) {
      const nextFile = nextGist.files[0];
      const nextSelection: GistCanvasSelection = nextFile
        ? { id: nextGist.id, filename: nextFile.filename }
        : { id: nextGist.id };
      commitSelection(nextSelection);
      if (nextFile) {
        onOpenFile?.(nextGist.id, nextFile.filename);
      }
    } else {
      commitSelection(null);
    }
    setNotice('Gist deleted');
  };

  const saveActiveGist = async () => {
    if (!activeGist || readOnly || savingGistId) {
      return;
    }
    const currentGist = activeGist;
    const isDraft = currentGist.id.startsWith('draft-');
    const firstFile = currentGist.files[0];
    setSavingGistId(currentGist.id);
    try {
      let saved: Gist | void = undefined;
      if (isDraft && onCreateGist) {
        saved = await onCreateGist({
          description: currentGist.description,
          visibility: currentGist.visibility,
          filename: firstFile?.filename ?? 'gistfile1.txt',
          content: firstFile?.content ?? '',
        });
      } else if (!isDraft && onSaveGist) {
        saved = await onSaveGist(currentGist);
      }
      let savedGist: Gist;
      if (saved && typeof saved === 'object') {
        savedGist = saved;
      } else if (isDraft) {
        savedGist = {
          ...currentGist,
          id: `gist-${Date.now()}`,
          updatedAt: new Date().toISOString(),
        };
      } else {
        savedGist = { ...currentGist, updatedAt: new Date().toISOString() };
      }
      commitGists(
        gistsRef.current.map((gist) => (gist.id === currentGist.id ? savedGist : gist)),
      );
      setDirtyIds((previous) => previous.filter((id) => id !== currentGist.id));
      if (savedGist.id !== currentGist.id) {
        setSelection((previous) =>
          previous && previous.id === currentGist.id ? { ...previous, id: savedGist.id } : previous,
        );
      }
      setNotice(isDraft ? 'Gist created.' : 'Gist saved.');
    } catch (saveError) {
      setNotice(`Couldn't save gist. ${errorMessage(saveError)}`);
    } finally {
      setSavingGistId(null);
    }
  };

  const copyText = async (text: string, successNotice: string) => {
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(text);
      setNotice(successNotice);
    } catch {
      setNotice('Copy to clipboard failed. Try again.');
    }
  };

  const attachmentKey =
    activeGist && activeFile ? `${activeGist.id}:${activeFile.filename}` : null;
  const isAttached = attachmentKey !== null && attachedKeys.includes(attachmentKey);

  const attachActiveFile = () => {
    if (!activeGist || !activeFile || !attachmentKey || isAttached) {
      return;
    }
    setAttachedKeys((previous) => [...previous, attachmentKey]);
    onAttachToPrompt?.(activeGist, activeFile);
    setNotice(`Attached ${activeFile.filename} to prompt`);
  };

  const visibleGists = sortGists(filterGists(gistsState, query), sortOrder);
  const isActiveDirty = activeGist ? dirtyIds.includes(activeGist.id) : false;
  const isSaving = activeGist ? savingGistId === activeGist.id : false;
  const activeGistLink = activeGist
    ? activeGist.htmlUrl ?? `https://gist.github.com/${activeGist.id}`
    : '';
  const isPendingGistDelete =
    pendingDelete?.kind === 'gist' && pendingDelete.gistId === activeGist?.id;
  const isPendingFileDelete =
    pendingDelete?.kind === 'file' &&
    pendingDelete.gistId === activeGist?.id &&
    pendingDelete.filename === activeFile?.filename;

  return (
    <section className="gists-canvas" aria-label={title ?? 'Gists'}>
      <header className="gists-header">
        <span className="gists-title">{title ?? 'Gists'}</span>
        <input
          className="gists-filter"
          type="search"
          aria-label="Filter gists and files"
          placeholder="Filter gists..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <select
          className="gists-select"
          aria-label="Sort gists"
          value={sortOrder}
          onChange={(event) => setSortOrder(event.target.value as GistSortOrder)}
        >
          {SORT_ORDER_VALUES.map((order) => (
            <option key={order} value={order}>
              {GIST_SORT_ORDER_LABELS[order]}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="gists-button"
          aria-pressed={explorerOpen}
          onClick={() => setExplorerOpen((previous) => !previous)}
        >
          {explorerOpen ? 'Hide explorer' : 'Show explorer'}
        </button>
        <button
          type="button"
          className="gists-button gists-button--primary"
          disabled={readOnly}
          onClick={createGist}
        >
          New gist
        </button>
      </header>

      {error ? (
        <div className="gists-error" role="alert">
          Couldn't load gists. {error}
        </div>
      ) : null}

      {loading && gistsState.length === 0 ? (
        <div className="gists-loading" aria-busy="true">
          <div className="gists-skeleton gists-skeleton--sidebar" />
          <div className="gists-skeleton gists-skeleton--detail" />
        </div>
      ) : (
        <div className="gists-body">
          {explorerOpen ? (
            <aside className="gists-explorer" aria-label="Gist explorer">
              {visibleGists.length === 0 ? (
                <div className="gists-sidebar-empty">
                  {query.trim() ? 'No gists match your filter.' : 'No gists yet.'}
                </div>
              ) : (
                <ul className="gists-list">
                  {visibleGists.map((gist) => {
                    const isActive = gist.id === selection?.id;
                    return (
                      <li key={gist.id}>
                        <button
                          type="button"
                          className={
                            isActive ? 'gists-list-item is-active' : 'gists-list-item'
                          }
                          aria-current={isActive}
                          onClick={() => selectGist(gist)}
                        >
                          <span className="gists-list-item-header">
                            <span className="gists-list-item-title">{gistDisplayName(gist)}</span>
                            {gist.visibility === 'secret' ? (
                              <span className="gists-badge gists-badge--secret">Secret</span>
                            ) : null}
                          </span>
                          <span className="gists-list-item-meta">
                            {gist.files.length} {gist.files.length === 1 ? 'file' : 'files'} ·{' '}
                            {formatGistRelativeTime(gist.updatedAt)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </aside>
          ) : null}

          <main className="gists-detail">
            {!activeGist ? (
              <div className="gists-empty">
                <div className="gists-empty-glyph" aria-hidden="true">
                  ◈
                </div>
                <strong>Choose a gist from the list, or start a new one.</strong>
                <span>Create a gist to share a snippet, note, or file.</span>
                <button
                  type="button"
                  className="gists-button gists-button--primary"
                  disabled={readOnly}
                  onClick={createGist}
                >
                  New gist
                </button>
              </div>
            ) : (
              <>
                <div className="gists-detail-header">
                  <input
                    className="gists-description-input"
                    aria-label="Gist description"
                    placeholder="Gist description"
                    value={activeGist.description}
                    readOnly={readOnly}
                    onChange={(event) =>
                      updateGist(activeGist.id, (gist) => ({
                        ...gist,
                        description: event.target.value,
                      }))
                    }
                  />
                  <div className="gists-detail-badges">
                    {isActiveDirty ? (
                      <span className="gists-badge gists-badge--draft">
                        {activeGist.id.startsWith('draft-') ? 'Draft' : 'Edited'}
                      </span>
                    ) : null}
                    <select
                      className="gists-select"
                      aria-label="Gist visibility"
                      value={activeGist.visibility}
                      disabled={readOnly}
                      onChange={(event) =>
                        updateGist(activeGist.id, (gist) => ({
                          ...gist,
                          visibility: event.target.value as GistVisibility,
                        }))
                      }
                    >
                      <option value="public">Public</option>
                      <option value="secret">Secret</option>
                    </select>
                    <span className="gists-updated">
                      {isActiveDirty ? 'Edited' : 'Updated'}{' '}
                      {formatGistRelativeTime(activeGist.updatedAt)}
                    </span>
                    <button
                      type="button"
                      className="gists-button gists-button--primary"
                      disabled={readOnly || !isActiveDirty || isSaving}
                      onClick={() => void saveActiveGist()}
                    >
                      {isSaving ? 'Saving…' : 'Save'}
                    </button>
                  </div>
                </div>

                <div className="gists-actions" role="group" aria-label="Gist actions">
                  <button
                    type="button"
                    className="gists-button"
                    onClick={() => void copyText(activeGistLink, 'Copied gist link.')}
                  >
                    Copy gist link
                  </button>
                  {activeFile ? (
                    <button
                      type="button"
                      className="gists-button"
                      onClick={() =>
                        void copyText(
                          activeFile.content,
                          `Copied contents of ${activeFile.filename}.`,
                        )
                      }
                    >
                      Copy contents
                    </button>
                  ) : null}
                  {activeFile ? (
                    <button
                      type="button"
                      className="gists-button"
                      disabled={isAttached}
                      onClick={attachActiveFile}
                    >
                      {isAttached ? 'Already attached' : 'Attach to prompt'}
                    </button>
                  ) : null}
                  {activeGist.owner ? (
                    <span className="gists-owner">@{activeGist.owner}</span>
                  ) : null}
                  <span className="gists-actions-spacer" />
                  <button
                    type="button"
                    className="gists-button gists-button--danger"
                    disabled={readOnly}
                    onClick={() => setPendingDelete({ kind: 'gist', gistId: activeGist.id })}
                  >
                    Delete gist
                  </button>
                </div>

                <div className="gists-files" role="tablist" aria-label="Files in this gist">
                  {activeGist.files.map((file) => {
                    const isActiveFile = file.filename === activeFile?.filename;
                    return (
                      <button
                        key={file.filename}
                        type="button"
                        role="tab"
                        aria-selected={isActiveFile}
                        className={isActiveFile ? 'gists-file-tab is-active' : 'gists-file-tab'}
                        onClick={() => openGistFile(activeGist, file.filename)}
                      >
                        {file.filename}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    className="gists-add-file"
                    disabled={readOnly}
                    onClick={addFile}
                  >
                    + Add file
                  </button>
                </div>

                {isPendingGistDelete || isPendingFileDelete ? (
                  <div
                    className="gists-confirm"
                    role="alertdialog"
                    aria-label={isPendingGistDelete ? 'Delete gist?' : 'Delete file?'}
                  >
                    <span>
                      {isPendingGistDelete
                        ? `Delete gist "${gistDisplayName(activeGist)}"?`
                        : `Delete file "${activeFile?.filename}"?`}
                    </span>
                    <button
                      type="button"
                      className="gists-button gists-button--danger"
                      onClick={() =>
                        isPendingGistDelete ? void confirmDeleteGist() : confirmDeleteFile()
                      }
                    >
                      {isPendingGistDelete ? 'Delete gist' : 'Delete file'}
                    </button>
                    <button
                      type="button"
                      className="gists-button"
                      onClick={() => setPendingDelete(null)}
                    >
                      Cancel
                    </button>
                  </div>
                ) : null}

                {activeFile ? (
                  <>
                    <div className="gists-file-header">
                      <input
                        className="gists-filename-input"
                        aria-label="Filename including extension"
                        value={filenameDraft}
                        readOnly={readOnly}
                        onChange={(event) => {
                          setFilenameDraft(event.target.value);
                          if (fileError) {
                            setFileError(null);
                          }
                        }}
                        onBlur={commitFilename}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            event.currentTarget.blur();
                          } else if (event.key === 'Escape') {
                            setFilenameDraft(activeFile.filename);
                            setFileError(null);
                            event.currentTarget.blur();
                          }
                        }}
                      />
                      <span className="gists-language">
                        {activeFile.language ?? gistFileLanguage(activeFile.filename) ?? 'Plain text'}
                      </span>
                      <button
                        type="button"
                        className="gists-button gists-button--danger"
                        disabled={readOnly}
                        onClick={() =>
                          setPendingDelete({
                            kind: 'file',
                            gistId: activeGist.id,
                            filename: activeFile.filename,
                          })
                        }
                      >
                        Delete file
                      </button>
                    </div>
                    {fileError ? (
                      <div className="gists-file-error" role="alert">
                        {fileError}
                      </div>
                    ) : null}
                    {activeFile.truncated ? (
                      <div className="gists-truncated-notice">
                        This file is truncated. Showing the first portion.
                      </div>
                    ) : null}
                    <textarea
                      className="gists-content-editor"
                      aria-label={`Contents of ${activeFile.filename}`}
                      value={activeFile.content}
                      readOnly={readOnly || Boolean(activeFile.truncated)}
                      spellCheck={false}
                      onChange={(event) => updateActiveFileContent(event.target.value)}
                    />
                    <div className="gists-file-footer">
                      <span>
                        {activeFile.content.length === 0
                          ? 1
                          : activeFile.content.split('\n').length}{' '}
                        lines
                      </span>
                      <span>{activeFile.content.length} characters</span>
                    </div>
                  </>
                ) : (
                  <div className="gists-file-empty">This gist has no files yet.</div>
                )}
              </>
            )}
          </main>
        </div>
      )}

      {notice ? (
        <div className="gists-notice" role="status">
          {notice}
        </div>
      ) : null}
    </section>
  );
}

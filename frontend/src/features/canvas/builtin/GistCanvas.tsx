import { useEffect, useState } from 'react';
import type { CanvasRecord, CanvasStateValue, GistCanvasState, GistFileEntry } from '@shared/domain/canvases';
import { useCanvasDraft } from '../useCanvasDraft';

function readGistState(raw: CanvasStateValue): GistCanvasState {
  const files = Array.isArray(raw.files)
    ? (raw.files as unknown[])
        .filter((entry): entry is Record<string, unknown> => !!entry && typeof entry === 'object')
        .map((entry) => ({
          filename: typeof entry.filename === 'string' ? entry.filename : 'gistfile.txt',
          content: typeof entry.content === 'string' ? entry.content : '',
          language: typeof entry.language === 'string' ? entry.language : undefined,
        }))
    : [];
  return {
    gistId: typeof raw.gistId === 'string' ? raw.gistId : '',
    files,
  };
}

function nextFileName(files: GistFileEntry[]): string {
  const existing = new Set(files.map((file) => file.filename));
  let index = files.length + 1;
  let candidate = `gistfile${index}.txt`;
  while (existing.has(candidate)) {
    index += 1;
    candidate = `gistfile${index}.txt`;
  }
  return candidate;
}

export function GistCanvas({ canvas }: { canvas: CanvasRecord }) {
  const { draft, dirty, updateDraft } = useCanvasDraft(canvas, readGistState);
  const files = draft.files ?? [];
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);
  }, [canvas.id]);

  const safeIndex = Math.min(activeIndex, Math.max(files.length - 1, 0));
  const activeFile = files[safeIndex];

  const updateActiveFile = (patch: Partial<GistFileEntry>) => {
    if (!activeFile) return;
    updateDraft({
      files: files.map((file, index) => (index === safeIndex ? { ...file, ...patch } : file)),
    });
  };

  const addFile = () => {
    const next = [...files, { filename: nextFileName(files), content: '' }];
    updateDraft({ files: next });
    setActiveIndex(next.length - 1);
  };

  const removeActiveFile = () => {
    if (!activeFile) return;
    const next = files.filter((_, index) => index !== safeIndex);
    updateDraft({ files: next });
    setActiveIndex(Math.max(0, safeIndex - 1));
  };

  return (
    <>
      <div className="canvas-toolbar">
        <input
          className="ui-input"
          aria-label="Gist ID"
          placeholder="Gist ID"
          value={draft.gistId ?? ''}
          onChange={(event) => updateDraft({ gistId: event.target.value })}
        />
        <span className="canvas-toolbar-grow" />
        <button type="button" className="ui-btn ui-btn--sm" onClick={addFile}>
          New file
        </button>
        <span>{dirty ? 'Saving…' : 'Saved'}</span>
      </div>
      <div className="canvas-split">
        <aside className="canvas-gist-sidebar" aria-label="Gist files">
          <div className="canvas-gist-files">
            {files.map((file, index) => (
              <button
                key={`${file.filename}-${index}`}
                type="button"
                className={`canvas-gist-file${index === safeIndex ? ' is-active' : ''}`}
                onClick={() => setActiveIndex(index)}
              >
                <span className="canvas-gist-file-name">{file.filename}</span>
              </button>
            ))}
            {files.length === 0 ? (
              <p className="canvas-state-description canvas-gist-empty">No files yet.</p>
            ) : null}
          </div>
          <div className="canvas-toolbar">
            <button type="button" className="ui-btn ui-btn--sm" onClick={addFile}>
              Add file
            </button>
            <button type="button" className="ui-btn ui-btn--sm ui-btn--danger" disabled={!activeFile} onClick={removeActiveFile}>
              Remove
            </button>
          </div>
        </aside>
        {activeFile ? (
          <div className="canvas-frame-body">
            <div className="canvas-toolbar">
              <input
                className="ui-input canvas-toolbar-grow"
                aria-label="File name"
                value={activeFile.filename}
                onChange={(event) => updateActiveFile({ filename: event.target.value })}
              />
            </div>
            <textarea
              className="canvas-editor-area canvas-editor-area--code"
              aria-label="Gist file content"
              value={activeFile.content}
              spellCheck={false}
              onChange={(event) => updateActiveFile({ content: event.target.value })}
            />
          </div>
        ) : (
          <div className="canvas-state">
            <p className="canvas-state-title">No gist files</p>
            <p className="canvas-state-description">Add a file to start editing this gist.</p>
            <div className="canvas-state-actions">
              <button type="button" className="ui-btn ui-btn--primary" onClick={addFile}>
                Add file
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

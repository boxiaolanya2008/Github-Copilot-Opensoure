import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { EditableTextBlock } from './EditableTextBlock';
import { createDemoId, createDemoWordState } from './officeDemoData';
import { collectDocumentStatistics } from './wordCount';
import type {
  WordDocumentState,
  WordEditorProps,
  WordParagraph,
  WordParagraphStyle,
  WordSaveStatus,
} from './types';

const SAVE_STATUS_LABELS: Record<WordSaveStatus, string> = {
  saved: 'Saved',
  saving: 'Saving…',
  unsaved: 'Unsaved changes',
  error: 'Save failed',
  conflict: 'Version conflict',
};

function paragraphPlaceholder(paragraph: WordParagraph): string {
  switch (paragraph.style) {
    case 'heading1':
    case 'heading2':
      return 'Heading';
    case 'quote':
      return 'Quote';
    default:
      return 'Start writing…';
  }
}

function paragraphClasses(paragraph: WordParagraph): string {
  return `word-paragraph word-paragraph--${paragraph.style}`;
}

export function WordEditor({
  title,
  state,
  defaultState,
  onStateChange,
  saveStatus,
  saveError,
  onSave,
  readOnly = false,
}: WordEditorProps) {
  const [innerState, setInnerState] = useState<WordDocumentState>(
    () => state ?? defaultState ?? createDemoWordState(),
  );
  const stateRef = useRef(innerState);
  stateRef.current = innerState;

  const [dirty, setDirty] = useState(false);
  const [focusedParagraphId, setFocusedParagraphId] = useState<string | null>(null);
  const [pendingFocusId, setPendingFocusId] = useState<string | null>(null);

  useEffect(() => {
    if (state) {
      stateRef.current = state;
      setInnerState(state);
    }
  }, [state]);

  const commitState = (next: WordDocumentState, markDirty = true) => {
    stateRef.current = next;
    setInnerState(next);
    if (markDirty) {
      setDirty(true);
    }
    onStateChange?.(next);
  };

  const updateParagraph = (paragraphId: string, patch: Partial<WordParagraph>) => {
    if (readOnly) {
      return;
    }
    const current = stateRef.current;
    commitState({
      ...current,
      paragraphs: current.paragraphs.map((paragraph) =>
        paragraph.id === paragraphId ? { ...paragraph, ...patch } : paragraph,
      ),
    });
  };

  const addParagraphAfter = (afterId: string | null, style: WordParagraphStyle = 'normal') => {
    if (readOnly) {
      return;
    }
    const current = stateRef.current;
    const newParagraph: WordParagraph = {
      id: createDemoId('word'),
      style,
      text: '',
    };
    const anchorIndex = afterId
      ? current.paragraphs.findIndex((paragraph) => paragraph.id === afterId)
      : current.paragraphs.length - 1;
    const insertIndex = anchorIndex >= 0 ? anchorIndex + 1 : current.paragraphs.length;
    const paragraphs = [...current.paragraphs];
    paragraphs.splice(insertIndex, 0, newParagraph);
    commitState({ ...current, paragraphs });
    setFocusedParagraphId(newParagraph.id);
    setPendingFocusId(newParagraph.id);
  };

  const deleteParagraph = (paragraphId: string) => {
    if (readOnly) {
      return;
    }
    const current = stateRef.current;
    const index = current.paragraphs.findIndex((paragraph) => paragraph.id === paragraphId);
    const remaining = current.paragraphs.filter((paragraph) => paragraph.id !== paragraphId);
    if (remaining.length === 0) {
      const replacement: WordParagraph = { id: createDemoId('word'), style: 'normal', text: '' };
      commitState({ ...current, paragraphs: [replacement] });
      setFocusedParagraphId(replacement.id);
      setPendingFocusId(replacement.id);
      return;
    }
    const nextFocus = remaining[Math.min(Math.max(index, 0), remaining.length - 1)];
    commitState({ ...current, paragraphs: remaining });
    setFocusedParagraphId(nextFocus.id);
    setPendingFocusId(nextFocus.id);
  };

  const handleParagraphKeyDown = (
    event: KeyboardEvent<HTMLDivElement>,
    paragraph: WordParagraph,
  ) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      addParagraphAfter(paragraph.id, 'normal');
      return;
    }
    if (event.key === 'Backspace' && paragraph.text === '' && !readOnly) {
      const isSingleEmptyNormal =
        innerState.paragraphs.length === 1 && paragraph.style === 'normal';
      if (isSingleEmptyNormal) {
        return;
      }
      event.preventDefault();
      if (paragraph.style !== 'normal') {
        updateParagraph(paragraph.id, { style: 'normal' });
        return;
      }
      if (innerState.paragraphs.length > 1) {
        deleteParagraph(paragraph.id);
      }
    }
  };

  const handleSave = () => {
    if (readOnly) {
      return;
    }
    setDirty(false);
    onSave?.();
  };

  const handleRootKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      handleSave();
    }
  };

  const paragraphs = innerState.paragraphs;
  const focusedParagraph =
    paragraphs.find((paragraph) => paragraph.id === focusedParagraphId) ?? null;
  const statistics = collectDocumentStatistics(paragraphs);
  const resolvedStatus: WordSaveStatus = saveStatus ?? (dirty ? 'unsaved' : 'saved');
  const showRetry = Boolean(onSave) && (resolvedStatus === 'error' || resolvedStatus === 'conflict');

  const updateTitle = (nextTitle: string) => {
    if (readOnly) {
      return;
    }
    commitState({ ...stateRef.current, title: nextTitle });
  };

  return (
    <section
      className="office-canvas word-canvas"
      aria-label={title ?? 'Word editor'}
      onKeyDown={handleRootKeyDown}
    >
      <header className="office-canvas-header word-header">
        <span className="office-canvas-title">{title ?? 'Word editor'}</span>
        <span
          className={`word-save-status word-save-status--${resolvedStatus}`}
          role="status"
          aria-live="polite"
        >
          {SAVE_STATUS_LABELS[resolvedStatus]}
        </span>
        <button
          type="button"
          className="office-button word-save-button"
          disabled={readOnly || resolvedStatus === 'saving'}
          onClick={handleSave}
        >
          Save
        </button>
      </header>

      {saveError && (resolvedStatus === 'error' || resolvedStatus === 'conflict') ? (
        <div className="word-save-error" role="alert">
          <span>{saveError}</span>
          {showRetry ? (
            <button type="button" className="office-button" onClick={handleSave}>
              Retry save
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="word-toolbar" role="toolbar" aria-label="Document formatting">
        <select
          className="office-select"
          aria-label="Paragraph style"
          disabled={readOnly || !focusedParagraph}
          value={focusedParagraph?.style ?? 'normal'}
          onChange={(event) => {
            if (focusedParagraph) {
              updateParagraph(focusedParagraph.id, {
                style: event.target.value as WordParagraphStyle,
              });
            }
          }}
        >
          {!focusedParagraph ? <option value="normal">Paragraph style</option> : null}
          <option value="normal">Normal</option>
          <option value="heading1">Heading 1</option>
          <option value="heading2">Heading 2</option>
          <option value="quote">Quote</option>
        </select>
        <button
          type="button"
          className="office-button"
          disabled={readOnly}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() =>
            addParagraphAfter(focusedParagraph ? focusedParagraph.id : null, 'normal')
          }
        >
          Add paragraph
        </button>
        <span className="word-toolbar-spacer" />
        {innerState.author ? (
          <span className="word-author">Author: {innerState.author}</span>
        ) : null}
      </div>

      <div className="word-document-scroll">
        <article className="word-page">
          <input
            className="word-document-title"
            aria-label="Document title"
            value={innerState.title}
            placeholder="Untitled document"
            readOnly={readOnly}
            onChange={(event) => updateTitle(event.target.value)}
          />
          <div className="word-paragraphs">
            {paragraphs.map((paragraph, index) => (
              <div key={paragraph.id} className="word-paragraph-row">
                <EditableTextBlock
                  text={paragraph.text}
                  placeholder={paragraphPlaceholder(paragraph)}
                  className={paragraphClasses(paragraph)}
                  ariaLabel={`Paragraph ${index + 1}`}
                  readOnly={readOnly}
                  autoFocus={pendingFocusId === paragraph.id}
                  onChange={(text) => updateParagraph(paragraph.id, { text })}
                  onFocus={() => {
                    setFocusedParagraphId(paragraph.id);
                    setPendingFocusId((current) => (current === paragraph.id ? null : current));
                  }}
                  onKeyDown={(event) => handleParagraphKeyDown(event, paragraph)}
                />
                <button
                  type="button"
                  className="word-paragraph-delete"
                  aria-label={`Delete paragraph ${index + 1}`}
                  disabled={readOnly}
                  onClick={() => deleteParagraph(paragraph.id)}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </article>
      </div>

      <footer className="word-footer" aria-live="polite">
        <span>{statistics.words} words</span>
        <span>{statistics.characters} characters</span>
        <span>{statistics.charactersWithoutSpaces} characters without spaces</span>
        <span>{statistics.paragraphs} paragraphs</span>
        <span>
          {statistics.readingMinutes > 0 ? `~${statistics.readingMinutes} min read` : '— read time'}
        </span>
      </footer>
    </section>
  );
}

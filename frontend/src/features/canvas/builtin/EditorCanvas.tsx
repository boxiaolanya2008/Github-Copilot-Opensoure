import type { CanvasRecord, CanvasStateValue, EditorCanvasState } from '@shared/domain/canvases';
import { useCanvasDraft } from '../useCanvasDraft';

const LANGUAGE_BY_EXTENSION: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  json: 'json',
  md: 'markdown',
  css: 'css',
  html: 'html',
  py: 'python',
  rs: 'rust',
  go: 'go',
  yml: 'yaml',
  yaml: 'yaml',
};

function inferLanguage(path: string, fallback: string): string {
  const extension = path.split('.').pop()?.toLowerCase() ?? '';
  return LANGUAGE_BY_EXTENSION[extension] ?? fallback;
}

function readEditorState(raw: CanvasStateValue): EditorCanvasState {
  const path = typeof raw.path === 'string' ? raw.path : '';
  const language = typeof raw.language === 'string' && raw.language.length > 0 ? raw.language : 'plaintext';
  return {
    path,
    content: typeof raw.content === 'string' ? raw.content : '',
    language,
  };
}

export function EditorCanvas({ canvas }: { canvas: CanvasRecord }) {
  const { draft, dirty, updateDraft } = useCanvasDraft(canvas, readEditorState);
  const handlePathChange = (value: string) => {
    updateDraft({ path: value, language: inferLanguage(value, draft.language ?? 'plaintext') });
  };
  return (
    <>
      <div className="canvas-toolbar">
        <input
          className="ui-input canvas-toolbar-grow"
          aria-label="File path"
          placeholder="src/index.ts"
          value={draft.path ?? ''}
          onChange={(event) => handlePathChange(event.target.value)}
        />
        <span>{draft.language ?? 'plaintext'}</span>
        <span>{dirty ? 'Saving…' : 'Saved'}</span>
      </div>
      <textarea
        className="canvas-editor-area canvas-editor-area--code"
        aria-label="File content"
        placeholder="// Start editing…"
        value={draft.content}
        spellCheck={false}
        wrap="off"
        onChange={(event) => updateDraft({ content: event.target.value })}
      />
    </>
  );
}

import type { CanvasRecord, CanvasStateValue, DocumentCanvasState } from '@shared/domain/canvases';
import { useCanvasDraft } from '../useCanvasDraft';

function readDocumentState(raw: CanvasStateValue): DocumentCanvasState {
  return {
    content: typeof raw.content === 'string' ? raw.content : '',
    format: raw.format === 'plain' ? 'plain' : 'markdown',
  };
}

export function DocumentCanvas({ canvas }: { canvas: CanvasRecord }) {
  const { draft, dirty, updateDraft } = useCanvasDraft(canvas, readDocumentState);
  return (
    <>
      <div className="canvas-toolbar">
        <span>Document</span>
        <span className="canvas-toolbar-grow" />
        <span>{draft.format === 'plain' ? 'Plain text' : 'Markdown'}</span>
        <span>{dirty ? 'Saving…' : 'Saved'}</span>
      </div>
      <textarea
        className="canvas-editor-area"
        aria-label="Document content"
        placeholder="Start writing…"
        value={draft.content}
        spellCheck={false}
        onChange={(event) => updateDraft({ content: event.target.value })}
      />
    </>
  );
}

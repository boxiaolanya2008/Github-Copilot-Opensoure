import type { CanvasRecord, CanvasStateValue } from '@shared/domain/canvases';
import { normalizeCanvasKind } from '@shared/domain/canvases';
import { useCanvasDraft } from '../useCanvasDraft';

type OfficeFormat = 'word' | 'excel' | 'powerpoint';

interface OfficeDraftState extends CanvasStateValue {
  format: OfficeFormat;
  fileName: string;
  path: string;
  content: string;
}

function resolveFormat(raw: CanvasStateValue, kind: string): OfficeFormat {
  if (raw.format === 'word' || raw.format === 'excel' || raw.format === 'powerpoint') return raw.format;
  const normalized = normalizeCanvasKind(kind);
  if (normalized === 'excel') return 'excel';
  if (normalized === 'powerpoint') return 'powerpoint';
  return 'word';
}

function readOfficeState(raw: CanvasStateValue, kind: string): OfficeDraftState {
  return {
    format: resolveFormat(raw, kind),
    fileName: typeof raw.fileName === 'string' ? raw.fileName : '',
    path: typeof raw.path === 'string' ? raw.path : '',
    content: typeof raw.content === 'string' ? raw.content : '',
  };
}

function parseRows(content: string): string[][] {
  return content
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map((line) => (line.includes('\t') ? line.split('\t') : line.split(',')));
}

function parseSlides(content: string): string[] {
  const slides = content
    .split(/\r?\n---\r?\n/)
    .map((slide) => slide.trim())
    .filter((slide) => slide.length > 0);
  return slides.length > 0 ? slides : [''];
}

const FORMAT_LABELS: Record<OfficeFormat, string> = {
  word: 'Word document',
  excel: 'Excel workbook',
  powerpoint: 'PowerPoint presentation',
};

export function OfficeCanvas({ canvas }: { canvas: CanvasRecord }) {
  const { draft, dirty, updateDraft } = useCanvasDraft(canvas, (raw) => readOfficeState(raw, canvas.kind));
  const format = draft.format ?? 'word';
  return (
    <>
      <div className="canvas-toolbar">
        <span className="ui-badge">{FORMAT_LABELS[format]}</span>
        <input
          className="ui-input canvas-toolbar-grow"
          aria-label="File name"
          placeholder={format === 'word' ? 'document.docx' : format === 'excel' ? 'workbook.xlsx' : 'presentation.pptx'}
          value={draft.fileName ?? ''}
          onChange={(event) => updateDraft({ fileName: event.target.value })}
        />
        <span>{dirty ? 'Saving…' : 'Saved'}</span>
      </div>
      {format === 'excel' ? (
        <div className="canvas-table-wrap canvas-office-preview">
          {draft.content.trim().length === 0 ? (
            <p className="canvas-state-description">Enter comma-separated or tab-separated rows below to preview the workbook.</p>
          ) : (
            <table className="canvas-table">
              <tbody>
                {parseRows(draft.content).map((cells, rowIndex) => (
                  <tr key={rowIndex}>
                    {cells.map((cell, cellIndex) =>
                      rowIndex === 0 ? (
                        <th key={cellIndex}>{cell}</th>
                      ) : (
                        <td key={cellIndex}>{cell}</td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : null}
      {format === 'powerpoint' && draft.content.trim().length > 0 ? (
        <div className="canvas-slide-list">
          {parseSlides(draft.content).map((slide, index) => (
            <div className="canvas-slide" key={index}>
              <span className="canvas-slide-index">Slide {index + 1}</span>
              {slide}
            </div>
          ))}
        </div>
      ) : null}
      <textarea
        className="canvas-editor-area canvas-office-source"
        aria-label="Document content"
        placeholder={
          format === 'excel'
            ? 'Name,Value\nAlpha,12\nBeta,18'
            : format === 'powerpoint'
              ? 'Slide title\nBody text\n---\nSecond slide'
              : 'Start writing…'
        }
        value={draft.content}
        spellCheck={false}
        onChange={(event) => updateDraft({ content: event.target.value })}
      />
    </>
  );
}

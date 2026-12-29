import { normalizeCanvasKind, type CanvasRecord } from '@shared/domain/canvases';
import { BrowserCanvas } from './builtin/BrowserCanvas';
import { ChartCanvas } from './builtin/ChartCanvas';
import { DocumentCanvas } from './builtin/DocumentCanvas';
import { EditorCanvas } from './builtin/EditorCanvas';
import { GistCanvas } from './builtin/GistCanvas';
import { OfficeCanvas } from './builtin/OfficeCanvas';
import { TerminalCanvas } from './builtin/TerminalCanvas';
import { CanvasErrorState } from './CanvasStates';

export interface AppCanvasViewProps {
  canvas: CanvasRecord;
}

export function AppCanvasView({ canvas }: AppCanvasViewProps) {
  const kind = normalizeCanvasKind(canvas.kind);
  switch (kind) {
    case 'document':
      return <DocumentCanvas canvas={canvas} />;
    case 'editor':
      return <EditorCanvas canvas={canvas} />;
    case 'office':
    case 'word':
    case 'excel':
    case 'powerpoint':
      return <OfficeCanvas canvas={canvas} />;
    case 'gist':
      return <GistCanvas canvas={canvas} />;
    case 'browser':
      return <BrowserCanvas canvas={canvas} />;
    case 'chart':
      return <ChartCanvas canvas={canvas} />;
    case 'terminal':
      return <TerminalCanvas canvas={canvas} />;
    default:
      return (
        <CanvasErrorState
          title="Unknown canvas type"
          message={`No built-in renderer is registered for "${canvas.kind}".`}
        />
      );
  }
}

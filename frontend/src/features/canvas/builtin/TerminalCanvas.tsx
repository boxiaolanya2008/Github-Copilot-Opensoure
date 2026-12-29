import { useState } from 'react';
import type { CanvasRecord, CanvasStateValue, TerminalCanvasState } from '@shared/domain/canvases';
import { useCanvasDraft } from '../useCanvasDraft';

function readTerminalState(raw: CanvasStateValue): TerminalCanvasState {
  const lines = Array.isArray(raw.lines) ? raw.lines.map((line) => String(line)) : [];
  return {
    cwd: typeof raw.cwd === 'string' && raw.cwd.length > 0 ? raw.cwd : '~',
    lines,
  };
}

export function TerminalCanvas({ canvas }: { canvas: CanvasRecord }) {
  const { draft, updateDraft } = useCanvasDraft(canvas, readTerminalState);
  const [command, setCommand] = useState('');
  const cwd = draft.cwd ?? '~';
  const lines = draft.lines ?? [];

  const submitCommand = () => {
    const trimmed = command.trim();
    if (trimmed.length === 0) return;
    updateDraft({ lines: [...lines, `${cwd} $ ${trimmed}`, `shell: ${trimmed}: command replay is not attached to a live session`] });
    setCommand('');
  };

  return (
    <div className="canvas-terminal" data-testid="canvas-terminal">
      <div className="canvas-terminal-output" role="log" aria-label="Terminal output">
        {lines.length === 0 ? (
          <div className="canvas-terminal-line">Connected to the workspace terminal transcript.</div>
        ) : (
          lines.map((line, index) => (
            <div key={index} className={`canvas-terminal-line${line.includes('$ ') ? ' canvas-terminal-line--prompt' : ''}`}>
              {line}
            </div>
          ))
        )}
      </div>
      <div className="canvas-terminal-input-row">
        <span className="canvas-terminal-prompt">{cwd} $</span>
        <input
          className="canvas-terminal-input"
          aria-label="Terminal command"
          placeholder="Type a command"
          value={command}
          onChange={(event) => setCommand(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') submitCommand();
          }}
        />
      </div>
    </div>
  );
}

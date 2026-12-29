import { useCallback, useEffect, useRef, useState } from 'react';
import type { CanvasRecord, CanvasStateValue } from '@shared/domain/canvases';
import { saveCanvasState } from '@/stores/canvasStore';

const AUTOSAVE_DELAY_MS = 600;

export interface CanvasDraft<T extends CanvasStateValue> {
  draft: T;
  dirty: boolean;
  updateDraft: (patch: Partial<T>) => void;
  saveNow: () => Promise<boolean>;
}

export function useCanvasDraft<T extends CanvasStateValue>(
  canvas: CanvasRecord,
  fromState: (raw: CanvasStateValue) => T,
): CanvasDraft<T> {
  const [draft, setDraft] = useState<T>(() => fromState(canvas.state));
  const [dirty, setDirty] = useState(false);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  // Reset only on canvas switch; server state echoes must not clobber in-progress edits.
  useEffect(() => {
    setDraft(fromState(canvas.state));
    setDirty(false);
  }, [canvas.id]);

  const updateDraft = useCallback((patch: Partial<T>) => {
    setDraft((previous) => ({ ...previous, ...patch }));
    setDirty(true);
  }, []);

  const saveNow = useCallback(async (): Promise<boolean> => {
    const saved = await saveCanvasState(canvas.id, draftRef.current);
    if (saved) setDirty(false);
    return saved;
  }, [canvas.id]);

  useEffect(() => {
    if (!dirty) return;
    const timer = window.setTimeout(() => {
      if (!dirtyRef.current) return;
      void saveCanvasState(canvas.id, draftRef.current).then((saved) => {
        if (saved) setDirty(false);
      });
    }, AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [draft, dirty, canvas.id]);

  return { draft, dirty, updateDraft, saveNow };
}

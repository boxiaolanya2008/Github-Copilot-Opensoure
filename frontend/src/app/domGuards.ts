const TEXT_ENTRY_INPUT_TYPES = new Set(['', 'email', 'search', 'tel', 'text', 'url']);
const NON_ENTRY_INPUT_TYPES = new Set(['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit']);
const FOCUS_KEEPING_SELECTOR =
  "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='menu'], [role='menubar'], [data-keeps-typed-keys]";
const TRANSCRIPT_BOUNDARY_SELECTOR = '[data-selection-boundary="conversation-transcript"]';

export function isTextEntryControl(target: Element | null): boolean {
  if (target instanceof HTMLTextAreaElement) return true;
  return target instanceof HTMLInputElement && TEXT_ENTRY_INPUT_TYPES.has(target.type.toLowerCase());
}

export function isEditableControl(target: unknown): boolean {
  if (target instanceof HTMLTextAreaElement) return !target.readOnly;
  if (target instanceof HTMLInputElement) return !NON_ENTRY_INPUT_TYPES.has(target.type.toLowerCase()) && !target.readOnly;
  return target instanceof HTMLElement && target.isContentEditable;
}

export function keepsTypedKeys(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(FOCUS_KEEPING_SELECTOR) !== null;
}

export function getDeepActiveElement(root: Document | ShadowRoot = document): Element | null {
  const active = root.activeElement;
  if (active?.shadowRoot) {
    return getDeepActiveElement(active.shadowRoot) ?? active;
  }
  return active;
}

export function isMessageComposerTarget(target: Element | null): boolean {
  return target instanceof HTMLElement && target.getAttribute('role') === 'textbox' && (target.isContentEditable || target.getAttribute('contenteditable') === 'true');
}

function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('textarea')) return true;
  const input = target.closest('input');
  if (input instanceof HTMLInputElement && TEXT_ENTRY_INPUT_TYPES.has(input.type.toLowerCase())) return true;
  const editable = target.closest('[contenteditable]');
  return editable !== null && editable.getAttribute('contenteditable') !== 'false';
}

export function installContextMenuBlocker(target: Document = document): () => void {
  const handleContextMenu = (event: MouseEvent) => {
    if (!isEditableEventTarget(event.target)) event.preventDefault();
  };
  target.addEventListener('contextmenu', handleContextMenu);
  return () => target.removeEventListener('contextmenu', handleContextMenu);
}

interface SelectionBoundaryState {
  boundary: Element | null;
  clamping: boolean;
}

function findTranscriptBoundary(node: Node | null): Element | null {
  let current: Element | null = node instanceof Element ? node : node?.parentElement ?? null;
  let boundary: Element | null = null;
  while (current) {
    if (current.matches(TRANSCRIPT_BOUNDARY_SELECTOR)) boundary = current;
    current = current.parentElement;
  }
  return boundary;
}

function isControlElement(node: Node | null): boolean {
  if (!node) return false;
  if (node instanceof HTMLTextAreaElement || node instanceof HTMLInputElement) return true;
  return node instanceof HTMLElement && node.isContentEditable;
}

function applyExtent(selection: Selection, range: Range, reversed: boolean): void {
  if (typeof selection.setBaseAndExtent === 'function') {
    if (reversed) {
      selection.setBaseAndExtent(range.endContainer, range.endOffset, range.startContainer, range.startOffset);
      return;
    }
    selection.setBaseAndExtent(range.startContainer, range.startOffset, range.endContainer, range.endOffset);
    return;
  }
  selection.removeAllRanges();
  selection.addRange(range);
}

function isReversedSelection(selection: Selection, range: Range): boolean {
  return (
    selection.anchorNode === range.endContainer &&
    selection.anchorOffset === range.endOffset &&
    selection.focusNode === range.startContainer &&
    selection.focusOffset === range.startOffset
  );
}

export function installTranscriptSelectionBoundary(target: Document = document): () => void {
  const state: SelectionBoundaryState = { boundary: null, clamping: false };

  const handleMouseDown = (event: MouseEvent) => {
    state.boundary = findTranscriptBoundary(event.target instanceof Node ? event.target : null);
  };

  const handleSelectionChange = () => {
    const { boundary } = state;
    if (state.clamping || !boundary) return;
    if (!boundary.isConnected) {
      state.boundary = null;
      return;
    }
    const selection = target.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    const startsInside = boundary.contains(range.startContainer);
    const endsInside = boundary.contains(range.endContainer);
    if (startsInside === endsInside) return;
    const focusNode = selection.focusNode;
    const active = getDeepActiveElement(target);
    if (isControlElement(active) && !boundary.contains(active)) return;
    if (!focusNode || !boundary.contains(focusNode)) return;
    state.clamping = true;
    try {
      const reversed = isReversedSelection(selection, range);
      if (startsInside) range.setEnd(boundary, boundary.childNodes.length);
      else range.setStart(boundary, 0);
      applyExtent(selection, range, reversed);
    } catch {
      // Selection APIs throw when the boundary was detached mid-clamp.
    } finally {
      queueMicrotask(() => {
        state.clamping = false;
      });
    }
  };

  target.addEventListener('mousedown', handleMouseDown, true);
  target.addEventListener('selectionchange', handleSelectionChange);
  return () => {
    target.removeEventListener('mousedown', handleMouseDown, true);
    target.removeEventListener('selectionchange', handleSelectionChange);
  };
}

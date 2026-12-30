import type { ComposerMentionItem, ComposerTriggerState } from './types';

const TRIGGERS: ReadonlySet<string> = new Set(['/', '@', '#', '&']);
const WORD_CHAR = /[A-Za-z0-9_]/;

function isTriggerBoundary(text: string, index: number): boolean {
  if (index === 0) return true;
  const previous = text[index - 1];
  if (!previous) return true;
  if (/\s/.test(previous)) return true;
  return !WORD_CHAR.test(previous);
}

// A trigger is active when it starts a whitespace-delimited token or follows a non-word boundary
// (opening punctuation, CJK text, a previous trigger). Plain emails like `a@b.com` never match.
export function findComposerTrigger(text: string, caret: number): ComposerTriggerState | null {
  if (caret < 0 || caret > text.length) return null;
  const beforeCaret = text.slice(0, caret);
  let tokenStart = caret;
  while (tokenStart > 0 && !/\s/.test(beforeCaret[tokenStart - 1])) tokenStart -= 1;
  let triggerIndex = -1;
  for (let index = tokenStart; index < caret; index += 1) {
    if (TRIGGERS.has(beforeCaret[index]) && isTriggerBoundary(beforeCaret, index)) triggerIndex = index;
  }
  if (triggerIndex < 0) return null;
  const trigger = beforeCaret[triggerIndex] as ComposerTriggerState['trigger'];
  const query = beforeCaret.slice(triggerIndex + 1);
  const kind = trigger === '/' ? 'command' : 'mention';
  return { kind, trigger, query, start: triggerIndex, end: caret };
}

export function filterMentionItems(items: ComposerMentionItem[], query: string): ComposerMentionItem[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return items;
  return items.filter(
    (item) =>
      item.label.toLowerCase().includes(needle) ||
      (item.description ?? '').toLowerCase().includes(needle) ||
      (item.path ?? '').toLowerCase().includes(needle),
  );
}

export function applyTriggerSelection(text: string, trigger: ComposerTriggerState, replacement: string): { text: string; caret: number } {
  const start = Math.max(0, Math.min(trigger.start, text.length));
  const end = Math.max(start, Math.min(trigger.end, text.length));
  const next = `${text.slice(0, start)}${replacement}${text.slice(end)}`;
  return { text: next, caret: start + replacement.length };
}

import type { ComposerMentionItem, ComposerTriggerState } from './types';

const TRIGGERS = new Set(['/', '@', '#', '&']);

// Finds the active trigger token (from the last whitespace to the caret).
export function findComposerTrigger(text: string, caret: number): ComposerTriggerState | null {
  if (caret < 0 || caret > text.length) return null;
  const beforeCaret = text.slice(0, caret);
  const match = /(?:^|\s)([/@#&])([^\s]*)$/.exec(beforeCaret);
  if (!match || !TRIGGERS.has(match[1])) return null;
  const trigger = match[1] as ComposerTriggerState['trigger'];
  const query = match[2];
  const start = caret - query.length - 1;
  const kind = trigger === '/' ? 'command' : 'mention';
  return { kind, trigger, query, start, end: caret };
}

export function filterMentionItems(items: ComposerMentionItem[], query: string): ComposerMentionItem[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return items;
  return items.filter((item) => item.label.toLowerCase().includes(needle) || (item.description ?? '').toLowerCase().includes(needle));
}

export function applyTriggerSelection(text: string, trigger: ComposerTriggerState, replacement: string): { text: string; caret: number } {
  const next = `${text.slice(0, trigger.start)}${replacement}${text.slice(trigger.end)}`;
  return { text: next, caret: trigger.start + replacement.length };
}

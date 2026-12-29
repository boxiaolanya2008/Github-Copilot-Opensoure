export interface SlashCommandOption {
  name: string;
  description: string;
  argumentHint?: string;
  acceptsAttachments?: boolean;
}

export interface TextTrigger {
  kind: 'slash' | 'mention';
  start: number;
  end: number;
  query: string;
}

export const BUILT_IN_SLASH_COMMANDS: SlashCommandOption[] = [
  { name: 'ask', description: 'Ask a question without editing files', argumentHint: '<question>' },
  { name: 'plan', description: 'Draft an implementation plan before changing code', argumentHint: '<task>' },
  { name: 'agent', description: 'Switch to a custom agent', argumentHint: '<agent name>' },
  { name: 'model', description: 'Change the model used for this conversation', argumentHint: '<model>' },
  { name: 'fleet', description: 'Delegate the task to multiple agents in parallel', argumentHint: '<task>' },
  { name: 'skills', description: 'Enable or inspect skills', argumentHint: '<skill>' },
  { name: 'mcp', description: 'Inspect connected MCP servers and tools' },
  { name: 'compact', description: 'Summarize the conversation to free context' },
  { name: 'review', description: 'Review the current changes', argumentHint: '[path]' },
  { name: 'explain', description: 'Explain the selected code or file', argumentHint: '<target>' },
  { name: 'fix', description: 'Fix a problem in the current workspace', argumentHint: '<problem>' },
  { name: 'tests', description: 'Generate or run tests for the current changes', argumentHint: '[target]' },
  { name: 'clear', description: 'Clear the current draft and start over', acceptsAttachments: false },
  { name: 'help', description: 'Show available slash commands' },
];

export function filterSlashCommands(query: string, commands: SlashCommandOption[] = BUILT_IN_SLASH_COMMANDS): SlashCommandOption[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return commands;
  const prefix: SlashCommandOption[] = [];
  const contains: SlashCommandOption[] = [];
  for (const command of commands) {
    const name = command.name.toLowerCase();
    if (name.startsWith(normalized)) prefix.push(command);
    else if (name.includes(normalized) || command.description.toLowerCase().includes(normalized)) contains.push(command);
  }
  return [...prefix, ...contains];
}

export function detectSlashTrigger(text: string, caret: number): TextTrigger | null {
  const head = text.slice(0, caret);
  const firstNonWhitespace = head.search(/\S/);
  if (firstNonWhitespace === -1 || head[firstNonWhitespace] !== '/') return null;
  const token = head.slice(firstNonWhitespace);
  if (token.includes('\n') || /\s/.test(token)) return null;
  if (!/^\/[A-Za-z0-9_-]*$/.test(token)) return null;
  return { kind: 'slash', start: firstNonWhitespace, end: caret, query: token.slice(1) };
}

export function detectMentionTrigger(text: string, caret: number): TextTrigger | null {
  const head = text.slice(0, caret);
  const match = /(^|\s)@([\w./-]*)$/.exec(head);
  if (!match) return null;
  const query = match[2] ?? '';
  const start = caret - query.length - 1;
  return { kind: 'mention', start, end: caret, query };
}

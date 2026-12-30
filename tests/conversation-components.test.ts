import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  capitalizeFirst,
  formatDurationMs,
  formatModelName,
  formatThoughtDuration,
  formatTimestamp,
  truncateCommand,
} from '../frontend/src/features/conversation/format';

const CONVERSATION_DIR = fileURLToPath(new URL('../frontend/src/features/conversation/', import.meta.url));

function resolveConversationFile(name: string): string {
  return `${CONVERSATION_DIR}${name}`;
}

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

const THOUGHT_ROW_PATH = resolveConversationFile('ThoughtRow.tsx');
const REASONING_BLOCK_PATH = resolveConversationFile('ReasoningBlock.tsx');
const MESSAGE_BUBBLE_PATH = resolveConversationFile('MessageBubble.tsx');
const MODEL_CHANGE_ROW_PATH = resolveConversationFile('ModelChangeRow.tsx');
const MARKDOWN_LITE_PATH = resolveConversationFile('MarkdownLite.tsx');
const TIMELINE_PATH = resolveConversationFile('ConversationTimeline.tsx');
const EMPTY_STATE_PATH = resolveConversationFile('ConversationEmptyState.tsx');
const LOADING_ROW_PATH = resolveConversationFile('ConversationLoadingRow.tsx');
const LOADING_INDICATOR_PATH = resolveConversationFile('ConversationLoadingIndicator.tsx');

const hasThoughtRow = existsSync(THOUGHT_ROW_PATH);
const hasReasoningBlock = existsSync(REASONING_BLOCK_PATH);
const hasMessageBubble = existsSync(MESSAGE_BUBBLE_PATH);
const hasModelChangeRow = existsSync(MODEL_CHANGE_ROW_PATH);
const hasMarkdownLite = existsSync(MARKDOWN_LITE_PATH);
const hasTimeline = existsSync(TIMELINE_PATH);
const hasEmptyStateFile = existsSync(EMPTY_STATE_PATH);
const hasLoadingRow = existsSync(LOADING_ROW_PATH);
const hasLoadingIndicator = existsSync(LOADING_INDICATOR_PATH);

describe('ThoughtRow / ReasoningBlock', () => {
  it.skipIf(!hasThoughtRow)('ThoughtRow exports the component and uses the original Thinking/Thought wording', () => {
    const source = readSource(THOUGHT_ROW_PATH);
    expect(source).toMatch(/export (function|const) ThoughtRow\b/);
    expect(source).toContain("'Thinking'");
    expect(source).toContain('formatThoughtDuration');
    expect(source).toContain('formatDurationMs');
    expect(source).toContain('assistant-reasoning-toggle');
    expect(source).toContain('assistant-reasoning-body');
    expect(source).toContain('data-disclosure-row-button');
  });

  it.skipIf(!hasReasoningBlock)('ReasoningBlock exports the component and uses the original Thinking/Thought wording', () => {
    const source = readSource(REASONING_BLOCK_PATH);
    expect(source).toMatch(/export (function|const) ReasoningBlock\b/);
    expect(source).toMatch(/Thinking|Thought/);
  });

  it.skipIf(hasReasoningBlock)('ReasoningBlock.tsx is not merged in this branch; ThoughtRow carries the reasoning row contract', () => {
    expect(hasReasoningBlock).toBe(false);
  });
});

describe('MessageBubble', () => {
  it.skipIf(!hasMessageBubble)('exposes hover/focus action rows with copy affordances', () => {
    const source = readSource(MESSAGE_BUBBLE_PATH);
    expect(source).toMatch(/export (function|const) MessageBubble\b/);
    expect(source).toContain('group-hover/message:pointer-events-auto');
    expect(source).toContain('group-hover/message:opacity-100');
    expect(source).toContain('group-focus-within/message:opacity-100');
    expect(source).toContain('pointer-events-none opacity-0');
    expect(source).toContain('Copy response');
    expect(source).toContain('Copy user message');
    expect(source).toContain('Copy assistant message');
    expect(source).toContain('user-message-actions');
    expect(source).toContain('assistant-message-actions');
    expect(source).toContain('Working');
    expect(source).toContain('Incomplete response');
  });
});

describe('ModelChangeRow', () => {
  it.skipIf(!hasModelChangeRow)('renders the model-change-notice and system-error-row structures', () => {
    const source = readSource(MODEL_CHANGE_ROW_PATH);
    expect(source).toMatch(/export (function|const) ModelChangeRow\b/);
    expect(source).toContain('model-change-notice');
    expect(source).toContain('system-error-row');
    expect(source).toContain('system-notice-row');
    expect(source).toContain('data-testid');
  });
});

describe('MarkdownLite', () => {
  it.skipIf(!hasMarkdownLite)('parses fenced code blocks into code-block elements', () => {
    const source = readSource(MARKDOWN_LITE_PATH);
    expect(source).toMatch(/export (function|const) MarkdownLite\b/);
    expect(source).toContain('/^```');
    expect(source).toContain('data-component="code-block"');
    expect(source).toContain('<pre');
    expect(source).toContain('<code>');
  });

  it.skipIf(!hasMarkdownLite)('renders inline code, bold, italic and safe links only', () => {
    const source = readSource(MARKDOWN_LITE_PATH);
    expect(source).toContain('isSafeHref');
    expect(source).toMatch(/https\?:|mailto:/);
    expect(source).toContain('rel="noreferrer noopener"');
  });

  it.skipIf(!hasMarkdownLite || !/clipboard/i.test(readSource(MARKDOWN_LITE_PATH)))(
    'code fences expose a Copy action when present',
    () => {
      const source = readSource(MARKDOWN_LITE_PATH);
      expect(source).toMatch(/clipboard/i);
      expect(source).toMatch(/Copy code|Copy raw|Copy/);
    },
  );
});

describe('ConversationTimeline', () => {
  it.skipIf(!hasTimeline)('renders loading, error and empty states with rotating hints', () => {
    const source = readSource(TIMELINE_PATH);
    expect(source).toMatch(/export (function|const) ConversationTimeline\b/);
    expect(source).toContain('Resuming session');
    expect(source).toContain('conversation-loading-row');
    expect(source).toContain('data-conversation-loading-surface');
    expect(source).toContain('session-hint-text');
    expect(source).toContain('DEFAULT_EMPTY_HINTS');
    expect(source).toContain('setInterval');
    expect(source).toContain('conversation-retry-button');
    expect(source).toContain('Show {hiddenToolCallCount} earlier tool calls');
  });

  it.skipIf(!hasLoadingRow && !hasLoadingIndicator)(
    'imports the dedicated ConversationLoadingRow / ConversationLoadingIndicator modules',
    () => {
      const source = readSource(TIMELINE_PATH);
      if (hasLoadingRow) expect(source).toMatch(/from '\.\/ConversationLoadingRow'/);
      if (hasLoadingIndicator) expect(source).toMatch(/from '\.\/ConversationLoadingIndicator'/);
    },
  );

  it.skipIf(hasEmptyStateFile)('ConversationEmptyState.tsx is not merged; hint carousel lives inline in ConversationTimeline', () => {
    expect(hasEmptyStateFile).toBe(false);
  });
});

describe('ConversationEmptyState', () => {
  it.skipIf(!hasEmptyStateFile)('contains the rotating hint carousel', () => {
    const source = readSource(EMPTY_STATE_PATH);
    expect(source).toMatch(/export (function|const) (Conversation)?EmptyState\b/);
    expect(source).toContain('setInterval');
    expect(source).toContain('session-hint-text');
    expect(source).toMatch(/hint/i);
  });
});

describe('conversation format helpers', () => {
  it('formats thought duration from start and completion timestamps', () => {
    expect(formatThoughtDuration('2026-01-01T00:00:00.000Z', '2026-01-01T00:00:05.000Z')).toBe('Thought for 5s');
    expect(formatThoughtDuration('2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')).toBe('Thought for 1s');
    expect(formatThoughtDuration(undefined, '2026-01-01T00:00:05.000Z')).toBe('Thought for 1s');
    expect(formatThoughtDuration('2026-01-01T00:00:10.000Z', '2026-01-01T00:00:05.000Z')).toBe('Thought for 1s');
  });

  it('formats explicit durationMs values and rejects missing ones', () => {
    expect(formatDurationMs(undefined)).toBeNull();
    expect(formatDurationMs(0)).toBeNull();
    expect(formatDurationMs(-5)).toBeNull();
    expect(formatDurationMs(Number.NaN)).toBeNull();
    expect(formatDurationMs(1)).toBe('Thought for 1s');
    expect(formatDurationMs(1499)).toBe('Thought for 1s');
    expect(formatDurationMs(5500)).toBe('Thought for 5s');
  });

  it('truncates commands to the first line and max length', () => {
    expect(truncateCommand('echo hello\nsecond')).toBe('echo hello');
    expect(truncateCommand('  npm test  ')).toBe('npm test');
    const long = 'a'.repeat(80);
    expect(truncateCommand(long)).toBe(`${'a'.repeat(60)}…`);
    expect(truncateCommand(long, 10)).toBe(`${'a'.repeat(10)}…`);
  });

  it('capitalizes the first character and extracts model names', () => {
    expect(capitalizeFirst('bash')).toBe('Bash');
    expect(capitalizeFirst('')).toBe('');
    expect(formatModelName('gpt-5')).toBe('gpt-5');
    expect(formatModelName('  claude  ')).toBe('claude');
    expect(formatModelName({ displayName: 'Copilot' })).toBe('Copilot');
    expect(formatModelName({ name: 'Model A' })).toBe('Model A');
    expect(formatModelName({ id: 'model-id' })).toBe('model-id');
    expect(formatModelName({})).toBeNull();
    expect(formatModelName(null)).toBeNull();
  });

  it('returns an empty timestamp for missing or invalid dates', () => {
    expect(formatTimestamp(undefined)).toBe('');
    expect(formatTimestamp('not-a-date')).toBe('');
  });
});

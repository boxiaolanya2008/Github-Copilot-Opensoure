import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  ConversationStatusBar,
  DEFAULT_CONTEXT_WINDOW_OPTIONS,
  DEFAULT_EFFORT_OPTIONS,
  filterModelOptions,
  formatContextWindowLabel,
  formatEffortLabel,
  normalizeConversationEffort,
  resolveEffectiveContextWindow,
} from '../frontend/src/features/conversation/ConversationStatusBar';
import type { ComposerModelOption } from '../frontend/src/features/composer/types';

const STATUS_BAR_PATH = fileURLToPath(
  new URL('../frontend/src/features/conversation/ConversationStatusBar.tsx', import.meta.url),
);

function readSource(): string {
  return readFileSync(STATUS_BAR_PATH, 'utf8').replace(/\r\n/g, '\n');
}

const MODELS: ComposerModelOption[] = [
  { id: 'deepseek-v4', label: 'DeepSeek V4.1 Flash', providerName: 'DeepSeek' },
  { id: 'gpt-5', label: 'GPT-5', providerName: 'OpenAI', description: 'Frontier coding model', isDefault: true },
];

describe('R10-01 status menu pure helpers', () => {
  it('filters models case-insensitively across label, provider, id and description', () => {
    expect(filterModelOptions(MODELS, '')).toHaveLength(2);
    expect(filterModelOptions(MODELS, '   ')).toHaveLength(2);
    expect(filterModelOptions(MODELS, 'deepseek').map((option) => option.id)).toEqual(['deepseek-v4']);
    expect(filterModelOptions(MODELS, 'OPENAI').map((option) => option.id)).toEqual(['gpt-5']);
    expect(filterModelOptions(MODELS, 'frontier').map((option) => option.id)).toEqual(['gpt-5']);
    expect(filterModelOptions(MODELS, 'gpt-5').map((option) => option.id)).toEqual(['gpt-5']);
    expect(filterModelOptions(MODELS, 'missing')).toEqual([]);
  });

  it('formats effort labels and default effort choices', () => {
    expect(DEFAULT_EFFORT_OPTIONS).toEqual(['low', 'high', 'max']);
    expect(formatEffortLabel('low')).toBe('Low');
    expect(formatEffortLabel('high')).toBe('High');
    expect(formatEffortLabel('max')).toBe('Max');
    expect(formatEffortLabel('  ')).toBe('');
  });

  it('formats context window labels from default capability list', () => {
    expect(DEFAULT_CONTEXT_WINDOW_OPTIONS).toEqual([128000, 200000, 1000000]);
    expect(DEFAULT_CONTEXT_WINDOW_OPTIONS.map(formatContextWindowLabel)).toEqual(['128K', '200K', '1M']);
    expect(formatContextWindowLabel(undefined)).toBe('');
    expect(formatContextWindowLabel(0)).toBe('');
  });

  it('normalizes reasoning effort values and treats inherit as null', () => {
    expect(normalizeConversationEffort('low')).toBe('low');
    expect(normalizeConversationEffort(' HIGH ')).toBe('high');
    expect(normalizeConversationEffort('max')).toBe('max');
    expect(normalizeConversationEffort('medium')).toBeNull();
    expect(normalizeConversationEffort(null)).toBeNull();
    expect(normalizeConversationEffort(undefined)).toBeNull();
  });

  it('resolves the effective context window: session -> model/provider -> first model option', () => {
    expect(resolveEffectiveContextWindow(200000, 1000000, [128000, 200000, 1000000])).toBe(200000);
    expect(resolveEffectiveContextWindow(null, 256000, [128000, 200000, 256000, 1000000])).toBe(256000);
    expect(resolveEffectiveContextWindow(undefined, undefined, [128000, 200000, 1000000])).toBe(128000);
    expect(resolveEffectiveContextWindow(0, null, [128000])).toBe(128000);
    expect(resolveEffectiveContextWindow(null, null, [])).toBeUndefined();
  });
});

describe('R10-01 status menu structure', () => {
  const source = readSource();

  it('adds optional backward-compatible props', () => {
    for (const prop of [
      'models?: ComposerModelOption[]',
      'reasoningEffort?: ConversationEffort | (string & {}) | null',
      'effortOptions?: ConversationEffort[]',
      'contextWindow?: number | null',
      'contextWindowOptions?: number[]',
      'onSelectEffort?: (effort: ConversationEffort | null) => void',
      'onSelectContextWindow?: (contextWindow: number | null) => void',
    ]) {
      expect(source).toContain(prop);
    }
    for (const legacy of [
      'status: ConversationStatus',
      'selectedModelId?: string',
      'onSelectModel?: (modelId: string) => void',
      'onOpenModelSettings?: () => void',
    ]) {
      expect(source).toContain(legacy);
    }
  });

  it('renders the root menu rows with submenus and search', () => {
    for (const testId of [
      'conversation-status-menu',
      'conversation-status-menu-model',
      'conversation-status-menu-effort',
      'conversation-status-menu-context',
      'conversation-status-model-search',
      'conversation-status-model-submenu',
      'conversation-status-effort-submenu',
      'conversation-status-context-submenu',
      'conversation-status-effort-option',
      'conversation-status-context-option',
      'conversation-status-model-option',
      'conversation-status-model-menu',
    ]) {
      expect(source).toContain(`data-testid="${testId}"`);
    }
    expect(source).toContain('placeholder="Search models"');
    expect(source).toContain('role="menuitemradio"');
    expect(source).toContain('role="menuitem"');
    expect(source).toContain('aria-checked={checked}');
    expect(source).toContain('aria-haspopup="menu"');
    expect(source).toContain('aria-expanded={submenu ===');
    expect(source).toMatch(/>Model</);
    expect(source).toMatch(/>Effort</);
    expect(source).toMatch(/>Context</);
  });

  it('wires selection callbacks and closes submenus on Escape/outside click with focus return', () => {
    expect(source).toContain('onSelectModel?.(modelId)');
    expect(source).toContain('onSelectEffort?.(effort)');
    expect(source).toContain('onSelectContextWindow?.(value)');
    expect(source).toContain('handleSelectModel(option.id)');
    expect(source).toContain('handleSelectEffort(option)');
    expect(source).toContain('handleSelectContextWindow(option)');
    expect(source).toContain("event.key === 'Escape'");
    expect(source).toContain("event.key === 'ArrowDown'");
    expect(source).toContain("event.key === 'ArrowUp'");
    expect(source).toContain('modelButtonRef.current?.focus()');
    expect(source).toContain('setSubmenu(null)');
    expect(source).toContain('setModelQuery(\'\')');
    expect(source).toContain("document.addEventListener('mousedown', handlePointerDown)");
    expect(source).toMatch(/setContextOpen\(false\);\s*setSubmenu\(null\);/);
  });

  it('anchors the context popover to the right and reuses UsageSummary for the full context + token rows', () => {
    expect(source).toMatch(/const CONTEXT_POPOVER_CLASS =\s*\n?\s*'[^']*right-0/);
    expect(source).toContain('`${CONTEXT_POPOVER_CLASS} ${contextHasData ? POPOVER_WIDE_CLASS : POPOVER_NARROW_CLASS}`');
    expect(source).toContain('data-testid="status-context-popover"');
    expect(source).toContain('<UsageSummary usage={normalizedUsage}');
    expect(source).not.toContain('ContextUsageSection');
    expect(source).not.toContain('buildContextSegments');
    expect(source).not.toContain('ContextSegment');
    expect(source).not.toContain('tokensOnlyUsage');
    expect(source).toContain('status-context-ring');
    expect(source).toContain('Context usage unavailable');
    expect(source).toContain('Loading context usage…');
    expect(source).toContain('status-context-retry');
  });

  it('hides Effort/Context rows when no data is supplied', () => {
    expect(source).toContain('const showEffortRow =');
    expect(source).toContain('const showContextRow =');
    expect(source).toContain('{showEffortRow ? (');
    expect(source).toContain('{showContextRow ? (');
  });

  it('clears effort/context through Default rows with null and tightens popover padding to mx-1', () => {
    expect(source).toContain('data-testid="conversation-status-effort-default"');
    expect(source).toContain('data-testid="conversation-status-context-default"');
    expect(source).toContain('onClick={() => handleSelectEffort(null)}');
    expect(source).toContain('onClick={() => handleSelectContextWindow(null)}');
    expect(source).toContain('onSelectEffort?.(effort)');
    expect(source).toContain('onSelectContextWindow?.(value)');
    expect(source).toContain('setOptimisticEffort(effort)');
    expect(source).toContain('setOptimisticContextWindow(value)');
    expect(source).toContain('getModelContextWindowOptions(selectedModelOption)');
    expect(source).toContain('resolveEffectiveContextWindow(');
    expect(source).not.toContain('mx-2');
    expect(source).toContain('className="mx-1 flex flex-col');
    expect(source).not.toContain('DEFAULT_CONTEXT_WINDOW = 200');
  });
});

describe('R10-01 status bar rendering compatibility', () => {
  it('renders the closed status bar with legacy and new props', () => {
    const html = renderToStaticMarkup(
      createElement(ConversationStatusBar, {
        status: 'idle',
        sessionId: 'session-1',
        selectedModelId: 'gpt-5',
        models: MODELS,
        reasoningEffort: 'high',
        contextWindow: 200000,
        mode: 'interactive',
        onSelectModel: () => undefined,
        onSelectEffort: (effort: string | null) => {
          void effort;
        },
        onSelectContextWindow: (windowSize: number | null) => {
          void windowSize;
        },
      }),
    );
    const inherited = renderToStaticMarkup(
      createElement(ConversationStatusBar, {
        status: 'idle',
        sessionId: 'session-1',
        selectedModelId: 'gpt-5',
        models: MODELS,
        reasoningEffort: null,
        contextWindow: null,
        onSelectEffort: () => undefined,
        onSelectContextWindow: () => undefined,
      }),
    );
    expect(inherited).toContain('data-testid="conversation-status-bar"');
    expect(html).toContain('data-testid="conversation-status-bar"');
    expect(html).toContain('data-testid="conversation-status-model-button"');
    expect(html).toContain('GPT-5');
    expect(html).toContain('data-testid="status-context-ring"');
    expect(html).toContain('data-testid="conversation-status-mode"');
    expect(html).not.toContain('data-testid="conversation-status-menu"');
    expect(html).not.toContain('data-testid="status-context-popover"');
    expect(html).not.toContain('session-1');
    expect(html).not.toContain('/No model');
  });

  it('keeps the state labels and stop/retry controls', () => {
    const html = renderToStaticMarkup(
      createElement(ConversationStatusBar, {
        status: 'error',
        onRetry: () => undefined,
      }),
    );
    expect(html).toContain('data-testid="conversation-status-dot"');
    expect(html).toContain('Failed');
    expect(html).toContain('data-testid="conversation-status-retry"');
  });
});

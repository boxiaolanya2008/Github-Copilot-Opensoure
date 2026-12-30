import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalogStrings } from '../frontend/src/i18n/catalog';
import { formatCacheHitRate } from '../frontend/src/features/conversation/UsageSummary';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function exists(rel: string): boolean {
  return fs.existsSync(path.join(ROOT, rel));
}

function matches(rel: string, pattern: RegExp): boolean {
  return exists(rel) && pattern.test(read(rel));
}

function requireSources(owner: string, files: string[]): Record<string, string> {
  const missing = files.filter((rel) => !exists(rel));
  expect(missing, `${owner} not merged yet: missing ${missing.join(', ')}`).toEqual([]);
  return Object.fromEntries(files.map((rel) => [rel, read(rel)]));
}

const STATUS_BAR = 'frontend/src/features/conversation/ConversationStatusBar.tsx';
const USAGE_SUMMARY = 'frontend/src/features/conversation/UsageSummary.tsx';
const CONTEXT_MENU = 'frontend/src/features/composer/ComposerContextMenu.tsx';
const SESSION_DOMAIN = 'shared/src/domain/sessions.ts';
const SESSION_STORE = 'frontend/src/stores/sessionStore.ts';
const SESSION_COMMANDS = 'backend/src/commands/sessions.ts';
const CHAT_DETAIL = 'frontend/src/pages/ChatDetailPage.tsx';
const COMPOSER = 'frontend/src/features/composer/MessageComposer.tsx';
const GITHUB_SETTINGS = 'frontend/src/features/settings/views/GitHubSettingsView.tsx';
const CATALOG = 'frontend/src/i18n/catalog.ts';

const statusMenuReady = matches(STATUS_BAR, /conversation-status-menu-model/);
const contextTokensReady = matches(USAGE_SUMMARY, /cache.?hit/i) || matches(CONTEXT_MENU, /cache.?hit/i);
const sessionPrefsReady =
  matches(SESSION_DOMAIN, /reasoningEffort/) &&
  matches(SESSION_STORE, /reasoningEffort/) &&
  matches(SESSION_COMMANDS, /reasoningEffort|reasoning_effort/);
const composerAtReady =
  exists(COMPOSER) && /composer-mention-button/.test(read(COMPOSER)) && !/insertMentionTrigger/.test(read(COMPOSER));
const oauthCustomReady =
  matches(GITHUB_SETTINGS, /Use a custom GitHub OAuth App/) && !matches(GITHUB_SETTINGS, /aria-expanded=\{open\}/);
const i18nReady = matches(CATALOG, /cache.?hit/i);

describe.skipIf(!statusMenuReady)('R10-08 integration: status bar menu structure (R10-01)', () => {
  it('renders Model / Effort / Context top-level items with the round-10 data-testids', () => {
    const { [STATUS_BAR]: bar } = requireSources('R10-01 (r10-status-menu)', [STATUS_BAR]);
    for (const testId of [
      'conversation-status-menu',
      'conversation-status-menu-model',
      'conversation-status-menu-effort',
      'conversation-status-menu-context',
      'conversation-status-model-submenu',
      'conversation-status-effort-submenu',
      'conversation-status-context-submenu',
      'conversation-status-effort-option',
      'conversation-status-context-option',
    ]) {
      expect(bar, `${STATUS_BAR} should expose data-testid="${testId}"`).toContain(testId);
    }
    expect(bar).toMatch(/Model/);
    expect(bar).toMatch(/Effort/);
    expect(bar).toMatch(/Context/);
    expect(bar).toMatch(/'low'|"low"/);
    expect(bar).toMatch(/'high'|"high"/);
    expect(bar).toMatch(/'max'|"max"/);
  });

  it('opens a searchable model submenu and keeps menu roles and keyboard handling', () => {
    const { [STATUS_BAR]: bar } = requireSources('R10-01 (r10-status-menu)', [STATUS_BAR]);
    expect(bar).toContain('conversation-status-model-search');
    expect(bar).toMatch(/Search models/);
    expect(bar).toMatch(/role="menu"/);
    expect(bar).toMatch(/role="menuitemradio"/);
    expect(bar).toMatch(/aria-checked/);
    expect(bar).toMatch(/ArrowDown/);
    expect(bar).toMatch(/ArrowUp/);
    expect(bar).toMatch(/Enter/);
    expect(bar).toMatch(/Escape/);
    expect(bar).toMatch(/onSelectModel/);
  });

  it('anchors the context popover and menus to the right edge instead of left-0', () => {
    const { [STATUS_BAR]: bar } = requireSources('R10-01 (r10-status-menu)', [STATUS_BAR]);
    const popoverMatch = bar.match(/const\s+CONTEXT_POPOVER_CLASS\s*=\s*'([^']*)'/);
    expect(popoverMatch, 'ConversationStatusBar should define CONTEXT_POPOVER_CLASS').not.toBeNull();
    const popoverClass = popoverMatch?.[1] ?? '';
    expect(popoverClass, 'CONTEXT_POPOVER_CLASS should be right aligned').toMatch(/right-0/);
    expect(popoverClass, 'CONTEXT_POPOVER_CLASS should not anchor to the left edge').not.toMatch(/\bleft-0\b/);
    expect(bar).toContain('status-context-popover');
    expect(bar).toContain('status-context-ring');
  });
});

describe.skipIf(!contextTokensReady)('R10-08 integration: UsageSummary Tokens block and cache hit rate (R10-02)', () => {
  it('renders the Tokens block with input/output direction and cached/reasoning sub-counts', () => {
    const sources = requireSources('R10-02 (r10-context-tokens)', [USAGE_SUMMARY, CONTEXT_MENU]);
    const usage = `${sources[USAGE_SUMMARY]}\n${sources[CONTEXT_MENU]}`;
    expect(usage).toMatch(/Tokens/);
    expect(usage).toMatch(/cached/);
    expect(usage).toMatch(/reasoning/);
    expect(usage, 'input direction should be arrow or explicit label').toMatch(/↑|Sent to model/);
    expect(usage, 'output direction should be arrow or explicit label').toMatch(/↓|Received from model/);
    expect(usage).toMatch(/inputTokens/);
    expect(usage).toMatch(/outputTokens/);
    expect(usage).toMatch(/cachedTokens/);
    expect(usage).toMatch(/reasoningTokens/);
  });

  it('computes a cache hit rate from cachedTokens / inputTokens with a zero-input fallback', () => {
    const { [USAGE_SUMMARY]: usage } = requireSources('R10-02 (r10-context-tokens)', [USAGE_SUMMARY]);
    expect(usage).toMatch(/export function formatCacheHitRate\s*\(\s*inputTokens/);
    expect(usage).toMatch(/export function formatCacheHitLabel/);
    expect(usage).toMatch(/Cache hit/);
    expect(usage, 'cache hit rate should divide cached tokens by input tokens').toMatch(/\(\s*cached\s*\/\s*input\s*\)\s*\*\s*100/);
    expect(usage, 'rate formatting should use one decimal percentage').toMatch(/toFixed\(\s*1\s*\)/);
    expect(usage, 'zero input or cached should return null').toMatch(/input\s*<=\s*0\s*\|\|\s*cached\s*<=\s*0\s*\)\s*return null/);

    expect(formatCacheHitRate(1000, 963)).toBe('96.3%');
    expect(formatCacheHitRate(128_000, 0)).toBeNull();
    expect(formatCacheHitRate(0, 100)).toBeNull();
    expect(formatCacheHitRate(undefined, undefined)).toBeNull();
    expect(formatCacheHitRate(100, 250)).toBe('100.0%');
  });
});

describe.skipIf(!sessionPrefsReady)('R10-08 integration: per-session reasoningEffort/contextWindow persistence (R10-03)', () => {
  it('declares the effort/contextWindow session fields and preferences command in shared', () => {
    const { [SESSION_DOMAIN]: domain } = requireSources('R10-03 (r10-session-prefs)', [SESSION_DOMAIN]);
    expect(domain).toMatch(/reasoningEffort/);
    expect(domain).toMatch(/SESSION_REASONING_EFFORTS|reasoningEffort\?:/);
    expect(domain).toMatch(/contextWindow\?:\s*number\s*\|\s*null|contextWindow\?:/);
    expect(domain).toMatch(/setSessionPreferences|session_set_preferences/);
    expect(domain).toMatch(/'low'/);
    expect(domain).toMatch(/'high'/);
    expect(domain).toMatch(/'max'/);
  });

  it('persists and forwards preferences in the backend command handler', () => {
    const { [SESSION_COMMANDS]: commands } = requireSources('R10-03 (r10-session-prefs)', [SESSION_COMMANDS]);
    expect(commands).toMatch(/reasoningEffort|reasoning_effort/);
    expect(commands).toMatch(/contextWindow|context_window/);
    expect(commands).toMatch(/session_updated|setSessionPreferences/);
  });

  it('threads preferences through sessionStore and ChatDetailPage', () => {
    const sources = requireSources('R10-03 (r10-session-prefs)', [SESSION_STORE, CHAT_DETAIL]);
    expect(sources[SESSION_STORE]).toMatch(/reasoningEffort/);
    expect(sources[SESSION_STORE]).toMatch(/contextWindow/);
    expect(sources[SESSION_STORE]).toMatch(/sendMessage/);
    expect(sources[CHAT_DETAIL]).toMatch(/reasoningEffort/);
    expect(sources[CHAT_DETAIL]).toMatch(/contextWindow/);
    expect(sources[CHAT_DETAIL]).toMatch(/ConversationStatusBar/);
    expect(sources[CHAT_DETAIL]).toMatch(/onSelectEffort|onSelectContextWindow|onEffort|onContextWindow/);
  });
});

describe.skipIf(!composerAtReady)('R10-08 integration: @ button opens Library without pre-filling @ (R10-05)', () => {
  it('does not insert an @ character when the composer @ button is clicked', () => {
    const { [COMPOSER]: composer } = requireSources('R10-05 (r10-composer-at)', [
      COMPOSER,
      'frontend/src/features/composer/LibraryMenu.tsx',
    ]);
    expect(composer).not.toMatch(/insertMentionTrigger/);
    expect(composer).toMatch(/data-testid="composer-mention-button"[\s\S]{0,400}onClick=\{toggleLibraryMenu\}/);
    const toggleBody = composer.match(/const toggleLibraryMenu = useCallback\(\(\) => \{([\s\S]*?)\}, \[/)?.[1] ?? '';
    expect(toggleBody, 'toggleLibraryMenu should open the Library without touching the value').toContain('setLibraryOpen(true)');
    expect(toggleBody, 'toggleLibraryMenu should not write into the textarea value').not.toContain('setValue');
    expect(composer).toMatch(/LibraryMenu/);
    expect(composer).toMatch(/findComposerTrigger/);
  });
});

describe.skipIf(!oauthCustomReady)('R10-08 integration: custom GitHub OAuth section expanded by default (R10-06)', () => {
  it('keeps the custom OAuth form always visible without a disclosure toggle', () => {
    const { [GITHUB_SETTINGS]: settings } = requireSources('R10-06 (r10-oauth-section)', [GITHUB_SETTINGS]);
    expect(settings).toContain('Use a custom GitHub OAuth App');
    expect(settings).toContain('Custom OAuth client ID');
    expect(settings).toContain('Custom OAuth client secret');
    expect(settings).toContain('Save override');
    expect(settings).not.toMatch(/aria-expanded=\{open\}/);
    expect(settings).not.toMatch(/setOpen\(\(value\) => !value\)/);
    expect(settings).not.toMatch(/[▾▸]\s*Use a custom GitHub OAuth App/);
  });
});

describe.skipIf(!i18nReady)('R10-08 integration: round-10 i18n catalog entries (R10-07)', () => {
  it('registers the status menu, tokens and cache hit strings in the catalog', () => {
    requireSources('R10-07 (r10-i18n)', [CATALOG]);
    const values = Object.values(catalogStrings);
    for (const expected of ['Model', 'Effort', 'Context', 'Low', 'High', 'Max', 'Search models', 'Tokens']) {
      expect(values, `catalog should contain "${expected}"`).toContain(expected);
    }
    const joined = values.join('\n');
    expect(joined).toMatch(/cached/i);
    expect(joined).toMatch(/reasoning/i);
    expect(joined).toMatch(/cache hit/i);
    expect(joined).toMatch(/Retry/);
    expect(joined).toMatch(/Close/);
  });
});

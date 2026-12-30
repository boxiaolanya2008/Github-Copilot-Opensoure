import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ConversationStatusBar, STATUS_BAR_SURFACE_STYLE } from '../frontend/src/features/conversation/ConversationStatusBar';
import type { ComposerModelOption } from '../frontend/src/features/composer/types';

const STATUS_BAR_PATH = fileURLToPath(
  new URL('../frontend/src/features/conversation/ConversationStatusBar.tsx', import.meta.url),
);
const CHAT_DETAIL_PATH = fileURLToPath(new URL('../frontend/src/pages/ChatDetailPage.tsx', import.meta.url));

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

function extractConst(source: string, name: string): string {
  const match = source.match(new RegExp(`const ${name}[^=]*=[\\s\\S]*?;\\n`));
  return match?.[0] ?? '';
}

const MODELS: ComposerModelOption[] = [
  { id: 'deepseek-v4', label: 'deepseek-v4.1-flash-1214', providerName: 'DeepSeek' },
  { id: 'gpt-5', label: 'GPT-5', providerName: 'OpenAI', isDefault: true },
];

function renderStatusBar(extra: Record<string, unknown> = {}): string {
  return renderToStaticMarkup(
    createElement(ConversationStatusBar, {
      status: 'idle',
      sessionId: 'session-1',
      selectedModelId: 'deepseek-v4',
      models: MODELS,
      reasoningEffort: 'high',
      contextWindow: 200000,
      mode: 'interactive',
      onSelectModel: () => undefined,
      onSelectEffort: () => undefined,
      onSelectContextWindow: () => undefined,
      onModeChange: () => undefined,
      ...extra,
    }),
  );
}

describe('R15-01 compact status menu sizing (figure 40)', () => {
  const source = readSource(STATUS_BAR_PATH);

  it('uses the same 280px / 12px radius dp for the primary and model submenu, and a compact width for effort/context', () => {
    const panel = "const MENU_PANEL_STYLE: CSSProperties = { width: 280, maxWidth: 'calc(100vw - 16px)', borderRadius: 12 };";
    const submenu = "const SUBMENU_PANEL_STYLE: CSSProperties = { width: 280, maxWidth: 'calc(100vw - 16px)', borderRadius: 12 };";
    expect(source).toContain(panel);
    expect(source).toContain(submenu);
    expect(source).toContain("width: 'max-content'");
    expect(source).toContain('style={MENU_PANEL_STYLE}');
    expect(source).toContain('style={SUBMENU_PANEL_STYLE}');
    expect(source).toContain('style={SUBMENU_COMPACT_PANEL_STYLE}');
  });

  it('shrinks every menu row (primary, effort, context and model) to 26px high with 12px text', () => {
    const row = extractConst(source, 'MENU_ROW_STYLE');
    expect(row).toContain('minHeight: 26');
    expect(row).toContain("padding: '4px 8px'");
    expect(row).toContain('fontSize: 12');
    expect(row).toContain("lineHeight: '16px'");
    expect(row).not.toContain('minHeight: 32');
    expect(row).not.toContain('fontSize: 13');
    expect(source.match(/style=\{MENU_ROW_STYLE\}/g)?.length ?? 0).toBeGreaterThanOrEqual(9);
  });

  it('keeps ~12-14px horizontal text inset and a 28px search field', () => {
    expect(source).toContain("const PRIMARY_LIST_STYLE: CSSProperties = { padding: '4px', gap: 2 };");
    expect(source).toContain("const SUBMENU_LIST_STYLE: CSSProperties = { padding: '2px' };");
    expect(source).toMatch(/const SEARCH_INPUT_CLASS =\s*\n?\s*'h-7 /);
    expect(source).not.toMatch(/const SEARCH_INPUT_CLASS =\s*\n?\s*'h-8 /);
    expect(source).toContain("className=\"border-b border-muted\" style={{ padding: '6px' }}");
  });

  it('sizes the model glyph to 14px and keeps the mode panel inset', () => {
    expect(source).toContain('const MENU_ICON_SIZE = 14;');
    expect(source).toMatch(/function ModelGlyph\(\)[\s\S]*?width=\{MENU_ICON_SIZE\}[\s\S]*?height=\{MENU_ICON_SIZE\}/);
    expect(source).toContain("const MODE_PANEL_INSET_STYLE: CSSProperties = { padding: '8px 6px' };");
    expect(source).toMatch(/const MODE_PANEL_STYLE: CSSProperties = \{ maxWidth: 'calc\(100vw - 16px\)', borderRadius: MODE_MENU_RADIUS \};/);
  });
});

describe('R15-01 frosted status bar surface (figure 42)', () => {
  const source = readSource(STATUS_BAR_PATH);

  it('defines the composer-style translucent surface with backdrop blur', () => {
    expect(STATUS_BAR_SURFACE_STYLE.backgroundColor).toBe(
      'color-mix(in srgb, var(--background-color-default, #ffffff) 78%, transparent)',
    );
    expect(STATUS_BAR_SURFACE_STYLE.backdropFilter).toBe('blur(var(--blur-xl, 24px)) saturate(150%)');
    expect(STATUS_BAR_SURFACE_STYLE.WebkitBackdropFilter).toBe('blur(var(--blur-xl, 24px)) saturate(150%)');
    expect(STATUS_BAR_SURFACE_STYLE.borderRadius).toBe(12);
  });

  it('applies the surface to the status bar root so message text no longer bleeds through', () => {
    expect(source).toMatch(/data-testid="conversation-status-bar"[\s\S]*?style=\{STATUS_BAR_SURFACE_STYLE\}/);
    const html = renderStatusBar();
    expect(html).toContain('color-mix');
    expect(html).toContain('backdrop-filter');
    expect(html).toContain('blur(var(--blur-xl, 24px)) saturate(150%)');
  });

  it('keeps the left status / right controls layout', () => {
    const html = renderStatusBar();
    expect(html).toContain('data-testid="conversation-status-dot"');
    expect(html).toContain('Idle');
    const labelIndex = html.indexOf('data-testid="conversation-status-label"');
    const controlsIndex = html.indexOf('data-testid="conversation-status-controls"');
    const modelIndex = html.indexOf('data-testid="conversation-status-model-button"');
    const modeIndex = html.indexOf('data-testid="conversation-status-mode"');
    const ringIndex = html.indexOf('data-testid="status-context-ring"');
    expect(controlsIndex).toBeGreaterThan(labelIndex);
    expect(modelIndex).toBeGreaterThan(labelIndex);
    expect(modeIndex).toBeGreaterThan(modelIndex);
    expect(ringIndex).toBeGreaterThan(modeIndex);
  });
});

describe('R15-01 ChatDetailPage composer + status bar measurement', () => {
  const page = readSource(CHAT_DETAIL_PATH);

  it('measures the container that wraps both the composer and the status bar', () => {
    const area = page.match(/<div\s+ref=\{composerAreaRef\}[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/);
    expect(area, 'measured composer area should exist').not.toBeNull();
    const markup = area?.[0] ?? '';
    expect(markup).toContain('<MessageComposer');
    expect(markup).toContain('<ConversationStatusBar');
    expect(page).toContain('data-testid="conversation-composer-status-area"');
    expect(page).not.toMatch(/<div ref=\{composerAreaRef\} data-testid="conversation-composer-area"/);
  });

  it('uses the measured height for the bottom spacer and scroll padding', () => {
    expect(page).toContain('scrollPaddingBottom: composerHeight + COMPOSER_BOTTOM_GAP');
    expect(page).toContain('style={{ height: composerHeight + COMPOSER_BOTTOM_GAP }}');
    expect(page).toContain('data-testid="conversation-bottom-spacer"');
  });
});

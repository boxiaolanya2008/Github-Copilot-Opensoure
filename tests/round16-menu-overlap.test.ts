import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const STATUS_BAR_PATH = fileURLToPath(
  new URL('../frontend/src/features/conversation/ConversationStatusBar.tsx', import.meta.url),
);
const COMPOSER_PATH = fileURLToPath(new URL('../frontend/src/features/composer/MessageComposer.tsx', import.meta.url));

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

describe('R16-01 status menus above the composer (figure 43)', () => {
  const source = readSource(STATUS_BAR_PATH);

  it('lifts the status bar root above the sibling composer while any menu is open', () => {
    expect(source).toContain('const menuOpen = modelMenuOpen || modeMenuOpen || contextOpen;');
    expect(source).toMatch(/className=\{`\$\{ROOT_CLASS\} \$\{menuOpen \? 'z-overlay' : ''\}/);
  });

  it('keeps the sibling composer at z-raised so the status bar overlay outranks it', () => {
    const composer = readSource(COMPOSER_PATH);
    expect(composer).toContain('relative z-raised');
  });
});

describe('R16-01 content-sized effort and context submenus', () => {
  const source = readSource(STATUS_BAR_PATH);

  it('defines a max-content compact submenu style instead of a fixed 280px width', () => {
    const compact = source.match(/const SUBMENU_COMPACT_PANEL_STYLE: CSSProperties = \{[\s\S]*?\};/)?.[0] ?? '';
    expect(compact).toContain("width: 'max-content'");
    expect(compact).toContain('minWidth:');
    expect(compact).toContain("maxWidth: 'calc(100vw - 16px)'");
    expect(compact).toContain('borderRadius: 12');
    expect(compact).not.toContain('width: 280');
  });

  it('applies the compact style to effort and context submenus and keeps model at 280px', () => {
    expect(source).toMatch(
      /data-testid="conversation-status-effort-submenu"[\s\S]*?style=\{SUBMENU_COMPACT_PANEL_STYLE\}/,
    );
    expect(source).toMatch(
      /data-testid="conversation-status-context-submenu"[\s\S]*?style=\{SUBMENU_COMPACT_PANEL_STYLE\}/,
    );
    expect(source).toMatch(
      /data-testid="conversation-status-model-submenu"[\s\S]*?style=\{SUBMENU_PANEL_STYLE\}/,
    );
    expect(source).toContain("const SUBMENU_PANEL_STYLE: CSSProperties = { width: 280, maxWidth: 'calc(100vw - 16px)', borderRadius: 12 };");
  });

  it('lets effort and context labels keep their natural width', () => {
    for (const label of ['Default', 'formatEffortLabel(option)', 'formatContextWindowLabel(option)']) {
      expect(source).not.toContain(`<span className="min-w-0 flex-1 truncate">${label}</span>`);
      expect(source).not.toContain(`<span className="min-w-0 flex-1 truncate">{${label}}</span>`);
    }
    expect(source).toContain('<span className="min-w-0 truncate">Default</span>');
    expect(source).toContain('<span className="min-w-0 truncate">{formatEffortLabel(option)}</span>');
    expect(source).toContain('<span className="min-w-0 truncate">{formatContextWindowLabel(option)}</span>');
  });
});

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  APPROVE_ALL_LABEL,
  MODE_DESCRIPTIONS,
  MODE_LABELS,
  MODE_MENU_FOOTER_HEIGHT,
  MODE_MENU_ITEM_DESCRIPTION_FONT_SIZE,
  MODE_MENU_ITEM_MIN_HEIGHT,
  MODE_MENU_ITEM_TITLE_FONT_SIZE,
  MODE_MENU_PANEL_PADDING_X,
  MODE_MENU_RADIUS,
  MODE_MENU_TITLE_FONT_SIZE,
  MODE_MENU_TITLE_HEIGHT,
  MODE_MENU_WIDTH,
  TOOL_PERMISSIONS_LABEL,
} from '../frontend/src/features/composer/composerStrings';
import { ModeMenuPanel } from '../frontend/src/features/composer/ComposerModeMenu';

const COMPOSER_MODE_MENU_PATH = fileURLToPath(
  new URL('../frontend/src/features/composer/ComposerModeMenu.tsx', import.meta.url),
);

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

describe('round-15 Mode menu dp geometry (用户图41)', () => {
  it('matches the status bar submenu dp: 272px panel, 12px radius, 12px total inset', () => {
    expect(MODE_MENU_WIDTH).toBe(272);
    expect(MODE_MENU_WIDTH).toBeGreaterThanOrEqual(260);
    expect(MODE_MENU_WIDTH).toBeLessThanOrEqual(280);
    expect(MODE_MENU_RADIUS).toBe(12);
    expect(MODE_MENU_PANEL_PADDING_X).toBe(6);
    const shellInset = 6;
    const totalInset = MODE_MENU_PANEL_PADDING_X + shellInset;
    expect(totalInset).toBeGreaterThanOrEqual(12);
    expect(totalInset).toBeLessThanOrEqual(14);
  });

  it('tightens title, option rows, footer and typography', () => {
    expect(MODE_MENU_TITLE_HEIGHT).toBeGreaterThanOrEqual(22);
    expect(MODE_MENU_TITLE_HEIGHT).toBeLessThanOrEqual(24);
    expect(MODE_MENU_TITLE_FONT_SIZE).toBe(12);
    expect(MODE_MENU_ITEM_MIN_HEIGHT).toBeGreaterThanOrEqual(46);
    expect(MODE_MENU_ITEM_MIN_HEIGHT).toBeLessThanOrEqual(50);
    expect(MODE_MENU_ITEM_TITLE_FONT_SIZE).toBeGreaterThanOrEqual(12);
    expect(MODE_MENU_ITEM_TITLE_FONT_SIZE).toBeLessThanOrEqual(13);
    expect(MODE_MENU_ITEM_DESCRIPTION_FONT_SIZE).toBeGreaterThanOrEqual(11);
    expect(MODE_MENU_ITEM_DESCRIPTION_FONT_SIZE).toBeLessThanOrEqual(12);
    expect(MODE_MENU_FOOTER_HEIGHT).toBeGreaterThanOrEqual(34);
    expect(MODE_MENU_FOOTER_HEIGHT).toBeLessThanOrEqual(36);
  });
});

describe('round-15 ModeMenuPanel rendering', () => {
  const html = renderToStaticMarkup(
    createElement(ModeMenuPanel, {
      mode: 'interactive',
      onModeChange: () => undefined,
    }),
  );

  it('keeps all copy, testids and radio semantics', () => {
    expect(html).toContain('Mode');
    for (const mode of ['interactive', 'plan', 'autopilot'] as const) {
      expect(html).toContain(MODE_LABELS[mode]);
      expect(html).toContain(MODE_DESCRIPTIONS[mode]);
      expect(html).toContain(`data-testid="mode-option-${mode}"`);
    }
    expect(html).toContain(TOOL_PERMISSIONS_LABEL);
    expect(html).toContain(APPROVE_ALL_LABEL);
    expect(html).toContain('data-testid="mode-menu-panel"');
    expect(html).toContain('data-testid="mode-tool-permissions"');
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
  });

  it('applies the dp sizing and typography through inline styles', () => {
    expect(html).toContain(`padding-left:${MODE_MENU_PANEL_PADDING_X}px`);
    expect(html).toContain(`padding-right:${MODE_MENU_PANEL_PADDING_X}px`);
    expect(html).toContain(`height:${MODE_MENU_TITLE_HEIGHT}px`);
    expect(html).toContain(`font-size:${MODE_MENU_TITLE_FONT_SIZE}px`);
    expect(html).toContain(`min-height:${MODE_MENU_ITEM_MIN_HEIGHT}px`);
    expect(html).toContain(`min-height:${MODE_MENU_FOOTER_HEIGHT}px`);
    expect(html).toContain(`font-size:${MODE_MENU_ITEM_TITLE_FONT_SIZE}px;line-height:15px`);
    expect(html).toContain(`font-size:${MODE_MENU_ITEM_DESCRIPTION_FONT_SIZE}px;line-height:14px`);
    expect(html).toContain('padding-top:4px;padding-bottom:4px');
  });
});

describe('round-15 ComposerModeMenu source contract', () => {
  const source = readSource(COMPOSER_MODE_MENU_PATH);

  it('derives panel, title, row and footer sizes from the MODE_MENU_* constants', () => {
    expect(source).toContain('width: MODE_MENU_WIDTH');
    expect(source).toContain('borderRadius: MODE_MENU_RADIUS');
    expect(source).toContain('paddingLeft: MODE_MENU_PANEL_PADDING_X');
    expect(source).toContain('paddingRight: MODE_MENU_PANEL_PADDING_X');
    expect(source).toContain('height: MODE_MENU_TITLE_HEIGHT, fontSize: MODE_MENU_TITLE_FONT_SIZE');
    expect(source).toContain('minHeight: MODE_MENU_ITEM_MIN_HEIGHT');
    expect(source).toContain('fontSize: MODE_MENU_ITEM_TITLE_FONT_SIZE');
    expect(source).toContain('fontSize: MODE_MENU_ITEM_DESCRIPTION_FONT_SIZE');
    expect(source).toContain('minHeight: MODE_MENU_FOOTER_HEIGHT');
    expect(source).not.toContain('fontSize: 13');
  });

  it('keeps hover, focus, disabled and keyboard-visible states', () => {
    expect(source).toContain('onMouseEnter');
    expect(source).toContain("setAttribute('data-highlighted', '')");
    expect(source).toContain('onFocus=');
    expect(source).toContain('onBlur=');
    expect(source).toContain('data-highlighted:before:bg-control-transparent-hover');
    expect(source).toContain('data-disabled:pointer-events-none');
  });
});

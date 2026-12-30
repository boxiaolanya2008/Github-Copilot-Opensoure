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
  MODE_MENU_ITEM_MIN_HEIGHT,
  MODE_MENU_PANEL_PADDING_X,
  MODE_MENU_RADIUS,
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

describe('round-13 compact Mode menu geometry (用户图37)', () => {
  it('shrinks width, radius, title, rows and footer to the compact spec', () => {
    expect(MODE_MENU_WIDTH).toBeGreaterThanOrEqual(300);
    expect(MODE_MENU_WIDTH).toBeLessThanOrEqual(320);
    expect(MODE_MENU_RADIUS).toBeGreaterThanOrEqual(12);
    expect(MODE_MENU_RADIUS).toBeLessThanOrEqual(14);
    expect(MODE_MENU_PANEL_PADDING_X).toBeGreaterThanOrEqual(8);
    expect(MODE_MENU_PANEL_PADDING_X).toBeLessThanOrEqual(12);
    expect(MODE_MENU_TITLE_HEIGHT).toBeGreaterThanOrEqual(26);
    expect(MODE_MENU_TITLE_HEIGHT).toBeLessThanOrEqual(28);
    expect(MODE_MENU_ITEM_MIN_HEIGHT).toBeGreaterThanOrEqual(56);
    expect(MODE_MENU_ITEM_MIN_HEIGHT).toBeLessThanOrEqual(60);
    expect(MODE_MENU_FOOTER_HEIGHT).toBeGreaterThanOrEqual(40);
    expect(MODE_MENU_FOOTER_HEIGHT).toBeLessThanOrEqual(44);
  });

  it('keeps the shared shell padding plus panel inset within a 14-16px horizontal total', () => {
    const shellInset = 6;
    const total = MODE_MENU_PANEL_PADDING_X + shellInset;
    expect(total).toBeGreaterThanOrEqual(14);
    expect(total).toBeLessThanOrEqual(16);
  });
});

describe('round-13 ModeMenuPanel rendering contract', () => {
  const html = renderToStaticMarkup(
    createElement(ModeMenuPanel, {
      mode: 'interactive',
      onModeChange: () => undefined,
    }),
  );

  it('keeps every mode option, description and footer string', () => {
    expect(html).toContain('Mode');
    for (const mode of ['interactive', 'plan', 'autopilot'] as const) {
      expect(html).toContain(MODE_LABELS[mode]);
      expect(html).toContain(MODE_DESCRIPTIONS[mode]);
    }
    expect(html).toContain(TOOL_PERMISSIONS_LABEL);
    expect(html).toContain(APPROVE_ALL_LABEL);
    expect(html).toContain('›');
  });

  it('keeps testids, radio semantics and the single checked item', () => {
    for (const testId of [
      'mode-menu-panel',
      'mode-option-interactive',
      'mode-option-plan',
      'mode-option-autopilot',
      'mode-tool-permissions',
    ]) {
      expect(html).toContain(`data-testid="${testId}"`);
    }
    expect(html).toMatch(/aria-checked="true"[^>]*data-testid="mode-option-interactive"/);
    expect(html).toMatch(/aria-checked="false"[^>]*data-testid="mode-option-plan"/);
    expect(html).toMatch(/aria-checked="false"[^>]*data-testid="mode-option-autopilot"/);
    expect(html).toMatch(/role="menuitemradio"/);
    expect(html).toMatch(/role="menuitem"/);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
  });

  it('applies compact sizing through inline styles', () => {
    expect(html).toContain(`padding-left:${MODE_MENU_PANEL_PADDING_X}px`);
    expect(html).toContain(`padding-right:${MODE_MENU_PANEL_PADDING_X}px`);
    expect(html).toContain(`height:${MODE_MENU_TITLE_HEIGHT}px`);
    expect(html).toContain(`min-height:${MODE_MENU_ITEM_MIN_HEIGHT}px`);
    expect(html).toContain(`min-height:${MODE_MENU_FOOTER_HEIGHT}px`);
    expect(html).toContain('font-size:13px;line-height:17px');
    expect(html).toContain('font-size:12px;line-height:16px');
  });
});

describe('round-13 ComposerModeMenu source contract', () => {
  const source = readSource(COMPOSER_MODE_MENU_PATH);

  it('sizes the floating panel from the compact constants', () => {
    expect(source).toContain('width: MODE_MENU_WIDTH');
    expect(source).toContain('borderRadius: MODE_MENU_RADIUS');
    expect(source).not.toContain('width: 430');
    expect(source).not.toContain('borderRadius: 16');
  });

  it('keeps hover, focus, disabled and keyboard-visible option states', () => {
    expect(source).toContain("onMouseEnter");
    expect(source).toContain("setAttribute('data-highlighted', '')");
    expect(source).toContain("onFocus=");
    expect(source).toContain("onBlur=");
    expect(source).toContain('data-highlighted:before:bg-control-transparent-hover');
    expect(source).toContain('data-disabled:pointer-events-none');
  });
});

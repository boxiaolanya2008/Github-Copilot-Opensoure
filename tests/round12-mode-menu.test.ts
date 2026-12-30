import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  APPROVE_ALL_LABEL,
  MODE_DESCRIPTIONS,
  MODE_LABELS,
  MODE_MENU_EDGE_OFFSET,
  MODE_MENU_FOOTER_HEIGHT,
  MODE_MENU_ITEM_MIN_HEIGHT,
  MODE_MENU_PANEL_PADDING_X,
  MODE_MENU_RADIUS,
  MODE_MENU_TITLE,
  MODE_MENU_TITLE_HEIGHT,
  MODE_MENU_WIDTH,
  TOOL_PERMISSIONS_LABEL,
} from '../frontend/src/features/composer/composerStrings';
import {
  computeComposerMenuPosition,
  type MenuAnchorRect,
  type MenuViewport,
} from '../frontend/src/features/composer/ComposerMenu';

const COMPOSER_MENU_PATH = fileURLToPath(
  new URL('../frontend/src/features/composer/ComposerMenu.tsx', import.meta.url),
);
const COMPOSER_MODE_MENU_PATH = fileURLToPath(
  new URL('../frontend/src/features/composer/ComposerModeMenu.tsx', import.meta.url),
);

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

const VIEWPORT: MenuViewport = { width: 1280, height: 800 };

function rect(partial: Partial<MenuAnchorRect>): MenuAnchorRect {
  const left = partial.left ?? 300;
  const top = partial.top ?? 500;
  const width = partial.width ?? 180;
  const height = partial.height ?? 32;
  const right = partial.right ?? left + width;
  const bottom = partial.bottom ?? top + height;
  return { top, left, right, bottom, width };
}

describe('round-12 mode menu copy (用户图29)', () => {
  it('keeps the verbatim Mode title, option labels and descriptions', () => {
    expect(MODE_MENU_TITLE).toBe('Mode');
    expect(MODE_LABELS).toEqual({
      interactive: 'Interactive',
      plan: 'Plan',
      autopilot: 'Autopilot',
    });
    expect(MODE_DESCRIPTIONS).toEqual({
      interactive: 'Step-by-step collaboration',
      plan: 'Plan first, execute when ready',
      autopilot: 'End-to-end execution without interruption',
    });
  });

  it('adds the Tool permissions footer copy verbatim', () => {
    expect(TOOL_PERMISSIONS_LABEL).toBe('Tool permissions');
    expect(APPROVE_ALL_LABEL).toBe('Approve all');
  });

  it('defines the compact 图37 geometry constants', () => {
    expect(MODE_MENU_WIDTH).toBe(320);
    expect(MODE_MENU_RADIUS).toBe(12);
    expect(MODE_MENU_TITLE_HEIGHT).toBeGreaterThanOrEqual(26);
    expect(MODE_MENU_TITLE_HEIGHT).toBeLessThanOrEqual(28);
    expect(MODE_MENU_ITEM_MIN_HEIGHT).toBeGreaterThanOrEqual(56);
    expect(MODE_MENU_ITEM_MIN_HEIGHT).toBeLessThanOrEqual(60);
    expect(MODE_MENU_FOOTER_HEIGHT).toBeGreaterThanOrEqual(40);
    expect(MODE_MENU_FOOTER_HEIGHT).toBeLessThanOrEqual(44);
    expect(MODE_MENU_PANEL_PADDING_X).toBe(10);
    expect(MODE_MENU_EDGE_OFFSET).toBeGreaterThanOrEqual(8);
    expect(MODE_MENU_EDGE_OFFSET).toBeLessThanOrEqual(10);
  });
});

describe('round-12 ModeMenuPanel source contract', () => {
  const source = readSource(COMPOSER_MODE_MENU_PATH);

  it('exports the reusable ModeMenuPanel with title, radio options and footer', () => {
    expect(source).toMatch(/export function ModeMenuPanel\b/);
    expect(source).toMatch(/export interface ModeMenuPanelProps\b/);
    expect(source).toContain('data-testid="mode-menu-panel"');
    expect(source).toContain('MODE_MENU_TITLE');
    expect(source).toContain('MODE_DESCRIPTIONS[modeOption]');
    expect(source).toContain('MODE_LABELS[modeOption]');
    expect(source).toContain('role="menuitemradio"');
    expect(source).toContain('aria-checked={checked}');
    expect(source).toContain('<CheckIcon size={16} />');
  });

  it('renders the Tool permissions footer row with the Approve all affordance', () => {
    expect(source).toContain('data-testid="mode-tool-permissions"');
    expect(source).toContain('role="menuitem"');
    expect(source).toContain('{TOOL_PERMISSIONS_LABEL}');
    expect(source).toContain('{APPROVE_ALL_LABEL}');
    expect(source).toContain('{MODE_MENU_CHEVRON}');
    expect(source).toContain('FOOTER_DIVIDER_STYLE');
    expect(source).toContain("borderTop: '1px solid var(--border-color-muted");
  });

  it('applies the 图30 sizing through inline styles rather than dead utility classes', () => {
    expect(source).toContain('width: MODE_MENU_WIDTH');
    expect(source).toContain('borderRadius: MODE_MENU_RADIUS');
    expect(source).toContain('height: MODE_MENU_TITLE_HEIGHT');
    expect(source).toContain('minHeight: MODE_MENU_ITEM_MIN_HEIGHT');
    expect(source).toContain('minHeight: MODE_MENU_FOOTER_HEIGHT');
    expect(source).toContain('paddingLeft: MODE_MENU_PANEL_PADDING_X');
    expect(source).toContain('paddingRight: MODE_MENU_PANEL_PADDING_X');
    expect(source).not.toContain('className="w-64"');
  });

  it('supports a text trigger variant and an offset prop for status bar reuse', () => {
    expect(source).toContain("triggerVariant?: 'default' | 'text'");
    expect(source).toContain("triggerVariant = 'default'");
    expect(source).toContain('offsetX?: number');
    expect(source).toContain('offsetX={offsetX}');
    expect(source).toContain('onToolPermissionsClick?: () => void');
  });

  it('wires the panel into ComposerMenu with autoFocus for keyboard navigation', () => {
    expect(source).toMatch(/<ComposerMenu[\s\S]*?autoFocus[\s\S]*?<\/ComposerMenu>/);
    expect(source).toMatch(/<ModeMenuPanel[\s\S]*?onToolPermissionsClick=\{handleToolPermissions\}/);
  });
});

describe('round-12 ComposerMenu hover and keyboard support', () => {
  const source = readSource(COMPOSER_MENU_PATH);

  it('keeps hover highlight and adds focus highlight on menu items', () => {
    expect(source).toContain("onMouseEnter");
    expect(source).toContain("setAttribute('data-highlighted', '')");
    expect(source).toContain('onFocus=');
    expect(source).toContain('onBlur=');
    expect(source).toContain('data-highlighted:before:bg-control-transparent-hover');
  });

  it('navigates items with ArrowUp/ArrowDown/Home/End while keeping Escape close', () => {
    expect(source).toContain("['ArrowDown', 'ArrowUp', 'Home', 'End']");
    expect(source).toContain("event.key === 'Home'");
    expect(source).toContain("event.key === 'End'");
    expect(source).toContain("'[role=\"menuitem\"], [role=\"menuitemradio\"], [role=\"option\"]'");
    expect(source).toContain("event.key === 'Escape'");
    expect(source).toContain('autoFocus');
  });

  it('applies optional style, contentStyle and offsetX props', () => {
    expect(source).toContain('style?: CSSProperties');
    expect(source).toContain('contentStyle?: CSSProperties');
    expect(source).toContain('offsetX?: number');
    expect(source).toContain('...styleOverride');
    expect(source).toContain('style={contentStyle}');
  });
});

describe('round-12 computeComposerMenuPosition offsetX', () => {
  it('keeps the 4px gap above the trigger and default offset behaviour', () => {
    const position = computeComposerMenuPosition({
      rect: rect({ top: 600, bottom: 632, left: 300, width: 180 }),
      viewport: VIEWPORT,
      side: 'top',
      align: 'start',
    });
    expect(position).toEqual({ bottom: VIEWPORT.height - 600 + 4, left: 300, maxHeight: 588 });
  });

  it('shifts a start-aligned menu right by offsetX (8-10px composer edge offset)', () => {
    const position = computeComposerMenuPosition({
      rect: rect({ top: 600, bottom: 632, left: 40, width: 430 }),
      viewport: VIEWPORT,
      side: 'top',
      align: 'start',
      offsetX: MODE_MENU_EDGE_OFFSET,
    });
    expect(position.left).toBe(48);
    expect(position.bottom).toBe(VIEWPORT.height - 600 + 4);
  });

  it('clamps offset positions inside the viewport edges', () => {
    const overflowLeft = computeComposerMenuPosition({
      rect: rect({ top: 600, bottom: 632, left: 2, width: 430 }),
      viewport: VIEWPORT,
      side: 'top',
      align: 'start',
      offsetX: MODE_MENU_EDGE_OFFSET,
    });
    expect(overflowLeft.left).toBe(10);

    const endAligned = computeComposerMenuPosition({
      rect: rect({ top: 600, bottom: 632, left: 900, width: 100 }),
      viewport: VIEWPORT,
      side: 'top',
      align: 'end',
      offsetX: 8,
    });
    expect(endAligned.right).toBe(VIEWPORT.width - 1000 - 8);
  });
});

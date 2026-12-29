import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  computeComposerMenuPosition,
  type MenuAnchorRect,
  type MenuViewport,
} from '../frontend/src/features/composer/ComposerMenu';

const COMPOSER_MENU_PATH = fileURLToPath(
  new URL('../frontend/src/features/composer/ComposerMenu.tsx', import.meta.url),
);
const MESSAGE_COMPOSER_PATH = fileURLToPath(
  new URL('../frontend/src/features/composer/MessageComposer.tsx', import.meta.url),
);

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

const VIEWPORT: MenuViewport = { width: 1000, height: 800 };

function rect(partial: Partial<MenuAnchorRect>): MenuAnchorRect {
  const left = partial.left ?? 100;
  const top = partial.top ?? 600;
  const height = partial.height ?? (partial.bottom !== undefined ? partial.bottom - top : 40);
  const right = partial.right ?? left + (partial.width ?? 100);
  const bottom = partial.bottom ?? top + height;
  return { top, left, right, bottom, width: partial.width ?? right - left };
}

describe('computeComposerMenuPosition', () => {
  it('opens below the anchor, left aligned, with the gap and remaining viewport height', () => {
    const position = computeComposerMenuPosition({
      rect: rect({ top: 600, bottom: 640, left: 100, right: 200, width: 100 }),
      viewport: VIEWPORT,
      side: 'bottom',
      align: 'start',
    });
    expect(position).toEqual({ top: 644, left: 100, maxHeight: 148 });
    expect(position.bottom).toBeUndefined();
    expect(position.right).toBeUndefined();
    expect(position.width).toBeUndefined();
  });

  it('opens above the anchor when side is top so the menu never covers the input row', () => {
    const position = computeComposerMenuPosition({
      rect: rect({ top: 600, bottom: 640, left: 100, right: 200, width: 100 }),
      viewport: VIEWPORT,
      side: 'top',
      align: 'start',
    });
    expect(position).toEqual({ bottom: 204, left: 100, maxHeight: 588 });
    expect(position.top).toBeUndefined();
  });

  it('positioning above stays anchored to the trigger top edge, not the row', () => {
    const triggerRow = rect({ top: 620, bottom: 700, left: 40, right: 160, width: 120 });
    const position = computeComposerMenuPosition({
      rect: triggerRow,
      viewport: VIEWPORT,
      side: 'top',
      align: 'start',
    });
    expect(position.bottom).toBe(VIEWPORT.height - 620 + 4);
    expect(position.top).toBeUndefined();
  });

  it('aligns to the right viewport edge for align=end', () => {
    const position = computeComposerMenuPosition({
      rect: rect({ top: 600, bottom: 640, left: 700, right: 800, width: 100 }),
      viewport: VIEWPORT,
      side: 'bottom',
      align: 'end',
    });
    expect(position).toEqual({ top: 644, right: 200, maxHeight: 148 });
    expect(position.left).toBeUndefined();
  });

  it('clamps right alignment to the viewport edge when the anchor overflows', () => {
    const position = computeComposerMenuPosition({
      rect: rect({ top: 600, bottom: 640, left: 1100, right: 1200, width: 100 }),
      viewport: VIEWPORT,
      side: 'bottom',
      align: 'end',
    });
    expect(position.right).toBe(8);
    expect(position.left).toBeUndefined();
  });

  it('clamps left alignment inside the viewport on both sides', () => {
    const leftOverflow = computeComposerMenuPosition({
      rect: rect({ top: 600, bottom: 640, left: -50, right: 50, width: 100 }),
      viewport: VIEWPORT,
      side: 'bottom',
      align: 'start',
    });
    expect(leftOverflow.left).toBe(8);

    const rightOverflow = computeComposerMenuPosition({
      rect: rect({ top: 600, bottom: 640, left: 1050, right: 1150, width: 100 }),
      viewport: VIEWPORT,
      side: 'bottom',
      align: 'start',
    });
    expect(rightOverflow.left).toBe(VIEWPORT.width - 8);
  });

  it('keeps a minimum maxHeight of 120 when the anchor is near the viewport edge', () => {
    const nearTop = computeComposerMenuPosition({
      rect: rect({ top: 50, bottom: 90, left: 100, right: 200, width: 100 }),
      viewport: VIEWPORT,
      side: 'top',
      align: 'start',
    });
    expect(nearTop.maxHeight).toBe(120);

    const nearBottom = computeComposerMenuPosition({
      rect: rect({ top: 750, bottom: 790, left: 100, right: 200, width: 100 }),
      viewport: VIEWPORT,
      side: 'bottom',
      align: 'start',
    });
    expect(nearBottom.maxHeight).toBe(120);
  });

  it('matches the anchor width and clamps its left edge when anchorWidth is enabled', () => {
    const inside = computeComposerMenuPosition({
      rect: rect({ top: 600, bottom: 640, left: 100, right: 400, width: 300 }),
      viewport: { width: 500, height: 800 },
      side: 'bottom',
      align: 'start',
      anchorWidth: true,
    });
    expect(inside.left).toBe(100);
    expect(inside.width).toBe(300);

    const clamped = computeComposerMenuPosition({
      rect: rect({ top: 600, bottom: 640, left: 450, right: 550, width: 100 }),
      viewport: { width: 500, height: 800 },
      side: 'bottom',
      align: 'end',
      anchorWidth: true,
    });
    expect(clamped.left).toBe(500 - 100 - 8);
    expect(clamped.width).toBe(100);
    expect(clamped.right).toBeUndefined();
  });
});

describe('ComposerMenu floating layer source contract', () => {
  const source = readSource(COMPOSER_MENU_PATH);

  it('renders the menu through createPortal into document.body, outside the composer input row', () => {
    expect(source).toContain("import { createPortal } from 'react-dom'");
    expect(source).toContain('createPortal(');
    expect(source).toMatch(/createPortal\([\s\S]*document\.body\s*,?\s*\)/);
    expect(source).toContain('data-composer-menu=""');
  });

  it('positions the portaled menu with fixed coordinates and a high z-index', () => {
    expect(source).toMatch(/position:\s*'fixed'/);
    expect(source).toMatch(/zIndex:\s*80/);
    expect(source).toContain('z-context-menu');
    expect(source).toContain('surface-floating');
    expect(source).not.toMatch(/['"`][^'"`]*\babsolute\b[^'"`]*z-context-menu/);
  });

  it('delegates coordinates to computeComposerMenuPosition and repositions on scroll/resize', () => {
    expect(source).toContain('computeComposerMenuPosition({');
    expect(source).toContain("window.addEventListener('resize', updatePosition)");
    expect(source).toContain("window.addEventListener('scroll', updatePosition, true)");
  });

  it('keeps the in-place node as a zero-size anchor marker only', () => {
    const anchorMatch = /<span ref=\{anchorRef\}([^>]*)>/.exec(source);
    expect(anchorMatch).not.toBeNull();
    expect(anchorMatch?.[1]).toContain('aria-hidden="true"');
    expect(anchorMatch?.[1]).toContain('pointer-events-none absolute inset-0');
  });

  it('closes on outside pointerdown and Escape without closing for clicks inside the portaled menu', () => {
    expect(source).toContain("document.addEventListener('pointerdown', handlePointerDown, true)");
    expect(source).toContain("document.addEventListener('keydown', handleKeyDown, true)");
    expect(source).toContain('menuRef.current?.contains(target)');
    expect(source).toContain("event.key === 'Escape'");
  });

  it('MessageComposer ignores blur when focus moves into the portaled menu', () => {
    const composer = readSource(MESSAGE_COMPOSER_PATH);
    expect(composer).toContain("closest?.('[data-composer-menu]')");
  });
});

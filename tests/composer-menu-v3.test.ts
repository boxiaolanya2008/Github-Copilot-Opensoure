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

const VIEWPORT: MenuViewport = { width: 1280, height: 800 };

function anchor(partial: Partial<MenuAnchorRect>): MenuAnchorRect {
  const left = partial.left ?? 300;
  const top = partial.top ?? 500;
  const width = partial.width ?? 180;
  const height = partial.height ?? 32;
  const right = partial.right ?? left + width;
  const bottom = partial.bottom ?? top + height;
  return { top, left, right, bottom, width };
}

describe('round-3 composer menu positioning', () => {
  it('opens above the New session trigger inside the viewport so it is not clipped at the bottom', () => {
    const position = computeComposerMenuPosition({
      rect: anchor({ top: 600, bottom: 632, left: 320, width: 180 }),
      viewport: VIEWPORT,
      side: 'top',
      align: 'start',
    });
    expect(position.top).toBeUndefined();
    expect(position.bottom).toBe(VIEWPORT.height - 600 + 4);
    expect(position.left).toBe(320);
    expect(position.maxHeight).toBeGreaterThanOrEqual(120);
    expect(position.maxHeight).toBeLessThanOrEqual(600);
  });

  it('opens below the trigger when side is bottom and stays within the viewport', () => {
    const position = computeComposerMenuPosition({
      rect: anchor({ top: 200, bottom: 232, left: 320, width: 180 }),
      viewport: VIEWPORT,
      side: 'bottom',
      align: 'start',
    });
    expect(position).toEqual({ top: 236, left: 320, maxHeight: 800 - 232 - 4 - 8 });
    expect(position.bottom).toBeUndefined();
  });

  it('keeps the menu visible near the viewport edges with the minimum height floor', () => {
    const nearBottom = computeComposerMenuPosition({
      rect: anchor({ top: 770, bottom: 800, left: 40, width: 180 }),
      viewport: VIEWPORT,
      side: 'bottom',
      align: 'start',
    });
    expect(nearBottom.maxHeight).toBe(120);
    expect(nearBottom.top).toBe(804);

    const nearRight = computeComposerMenuPosition({
      rect: anchor({ top: 600, bottom: 632, left: 1300, width: 180 }),
      viewport: VIEWPORT,
      side: 'top',
      align: 'start',
    });
    expect(nearRight.left).toBe(VIEWPORT.width - 8);
  });

  it('anchors a width-matched menu to the trigger and clamps it horizontally', () => {
    const position = computeComposerMenuPosition({
      rect: anchor({ left: 1200, width: 200 }),
      viewport: VIEWPORT,
      side: 'top',
      align: 'end',
      anchorWidth: true,
    });
    expect(position.width).toBe(200);
    expect(position.left).toBe(1280 - 200 - 8);
    expect(position.right).toBeUndefined();
  });
});

describe('ComposerMenu portal visibility contract', () => {
  const source = readSource(COMPOSER_MENU_PATH);

  it('renders the floating menu through createPortal with a visible surface', () => {
    expect(source).toContain("import { createPortal } from 'react-dom'");
    expect(source).toMatch(/createPortal\([\s\S]*document\.body/);
    expect(source).toContain("position: 'fixed'");
    expect(source).toContain('surface-floating');
    expect(source).toContain('bg-clip-padding');
    expect(source).toMatch(/className=\{joinClassNames\([\s\S]*?z-context-menu[\s\S]*?surface-floating/);
  });

  it('provides an inline background/foreground fallback so the menu stays visible even if utility classes are missing', () => {
    expect(source).toMatch(/backgroundColor:\s*'var\(--background-color-floating/);
    expect(source).toMatch(/color:\s*'var\(--text-color-default/);
    expect(source).toMatch(/border:\s*'1px solid var\(--border-color-muted/);
    expect(source).toMatch(/overflowY:\s*'auto'/);
    expect(source).toMatch(/minWidth:\s*192/);
  });

  it('uses a z-index above ordinary page content and the dark overlay', () => {
    const zIndexMatch = /zIndex:\s*(\d+)/.exec(source);
    expect(zIndexMatch).not.toBeNull();
    expect(Number(zIndexMatch?.[1])).toBeGreaterThanOrEqual(80);
  });

  it('keeps the zero-size anchor marker in place and closes on outside pointerdown/Escape', () => {
    expect(source).toContain('aria-hidden="true"');
    expect(source).toContain('pointer-events-none absolute inset-0');
    expect(source).toContain("document.addEventListener('pointerdown', handlePointerDown, true)");
    expect(source).toContain("event.key === 'Escape'");
  });
});

describe('MessageComposer New session menu and workspace dialog contract', () => {
  const source = readSource(MESSAGE_COMPOSER_PATH);

  it('labels the idle workspace trigger as New session', () => {
    expect(source).toContain('data-testid="composer-workspace-button"');
    expect(source).toMatch(/aria-label=\{`Workspace: \$\{selectedWorkspace\?\.name \?\? 'New session'\}`\}/);
    expect(source).toMatch(/selectedWorkspace\?\.name \?\? 'New session'/);
  });

  it('opens the workspace ComposerMenu when the New session button is clicked', () => {
    expect(source).toMatch(
      /onClick=\{\(\) => setOpenMenu\(openMenu === 'workspace' \? null : 'workspace'\)\}/,
    );
    expect(source).toMatch(/<ComposerMenu[\s\S]*?open=\{openMenu === 'workspace'\}/);
    expect(source).toMatch(/ariaLabel="Workspace"/);
    expect(source).toMatch(/New session\s*<\/ComposerMenuItem>/);
  });

  it('opens the WorkspacePickerDialog from the workspace menu', () => {
    expect(source).toMatch(/WorkspacePickerDialog/);
    expect(source).toMatch(/workspacePicker\/index\.\{tsx,ts\}|from ['"]@\/features\/workspacePicker['"]/);
    expect(source).toMatch(/setWorkspaceDialogOpen\(true\)/);
    expect(source).toMatch(
      /<WorkspacePickerDialog[\s\S]*?open=\{workspaceDialogOpen\}[\s\S]*?onClose=\{\(\) => setWorkspaceDialogOpen\(false\)\}[\s\S]*?onSelect=/,
    );
    expect(source).toMatch(/Open folder/);
  });

  it('does not clip the footer containing the workspace menu trigger', () => {
    expect(source).not.toMatch(/relative grid overflow-hidden transition-\[grid-template-rows/);
    expect(source).toMatch(/overflow-visible transition-\[grid-template-rows/);
  });
});

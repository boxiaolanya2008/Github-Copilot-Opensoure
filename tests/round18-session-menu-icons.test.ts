import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SessionRecord } from '../shared/src/domain/sessions';
import { SessionContextMenu } from '../frontend/src/features/chats/SessionContextMenu';
import * as menuIcons from '../frontend/src/features/chats/icons';

const MENU_PATH = fileURLToPath(new URL('../frontend/src/features/chats/SessionContextMenu.tsx', import.meta.url));
const ICONS_PATH = fileURLToPath(new URL('../frontend/src/features/chats/icons.tsx', import.meta.url));

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

function makeSession(overrides: Partial<SessionRecord> = {}): SessionRecord {
  return {
    id: 'session-1',
    title: 'Fix session menu',
    cwd: '/tmp/workspace',
    workspacePath: '/tmp/workspace',
    createdAt: '2026-12-30T00:00:00.000Z',
    updatedAt: '2026-12-30T00:00:00.000Z',
    sessionType: 'general_chat',
    pullRequest: { url: 'https://github.com/acme/repo/pull/7' },
    ...overrides,
  };
}

interface RenderedItem {
  attrs: string;
  menuitem: string;
  icons: string[];
}

function renderItems(session: SessionRecord = makeSession(), extra: { onSelect?: (id: string) => void; onArchiveAllChats?: () => void } = {}): RenderedItem[] {
  const markup = renderToStaticMarkup(
    createElement(SessionContextMenu, {
      session,
      position: { x: 10, y: 10 },
      onClose: () => {},
      ...extra,
    }),
  );
  const items: RenderedItem[] = [];
  const re = /<button([^>]*role="menuitem"[\s\S]*?)<\/button>/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(markup))) {
    const menuitem = match[1];
    const icons = [...menuitem.matchAll(/<svg[^>]*>/g)].map((m) => m[0]);
    items.push({ attrs: match[1].slice(0, match[1].indexOf('>')), menuitem, icons });
  }
  return items;
}

describe('R18-03 session context menu icons (figure 47)', () => {
  const menuSource = readSource(MENU_PATH);

  it('declares the full 16px menu icon set with a shared svg frame', () => {
    const iconsSource = readSource(ICONS_PATH);
    expect(iconsSource.match(/viewBox: '0 0 16 16'/g)?.length).toBe(1);
    expect(iconsSource).toContain("fill: 'none'");
    expect(iconsSource).toContain("stroke: 'currentColor'");
    expect(iconsSource).toContain('strokeWidth: 1.5');
    expect(iconsSource).toContain("strokeLinecap: 'round'");
    expect(iconsSource).toContain("strokeLinejoin: 'round'");
    expect(iconsSource).toContain("'aria-hidden': true");
    expect(iconsSource).toContain('size = 16');
    const exported = [...iconsSource.matchAll(/export function (\w+)\(props: ChatMenuIconProps\)/g)].map((m) => m[1]);
    expect(exported).toEqual(
      expect.arrayContaining([
        'AppWindowIcon',
        'PencilIcon',
        'PinIcon',
        'BellIcon',
        'BellDotIcon',
        'FolderIcon',
        'FolderOpenIcon',
        'UploadIcon',
        'CopyIcon',
        'HashIcon',
        'TypeIcon',
        'LinkIcon',
        'PullRequestIcon',
        'OpenInIcon',
        'GlobeIcon',
        'PlusIcon',
        'ArrowRightIcon',
        'ArchiveIcon',
        'ArchiveRestoreIcon',
        'TrashIcon',
      ]),
    );
    for (const name of exported) {
      expect(typeof (menuIcons as Record<string, unknown>)[name], `missing export ${name}`).toBe('function');
    }
  });

  it('gives every top-level and submenu item a leading 16px aria-hidden icon', () => {
    const items = renderItems();
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(item.menuitem, `missing icon slot in ${item.attrs}`).toContain('data-session-menu-icon=""');
      const slot = item.menuitem.slice(
        item.menuitem.indexOf('data-session-menu-icon=""'),
        item.menuitem.indexOf('min-w-0 flex-1 truncate'),
      );
      const iconSvg = slot.match(/<svg[^>]*>/)?.[0] ?? '';
      expect(iconSvg, `missing 16px icon in ${item.menuitem.slice(0, 120)}`).not.toBe('');
      expect(iconSvg).toContain('width="16"');
      expect(iconSvg).toContain('height="16"');
      expect(iconSvg).toContain('viewBox="0 0 16 16"');
      expect(iconSvg).toContain('aria-hidden="true"');
      expect(iconSvg).toContain('stroke="currentColor"');
      expect(iconSvg).toContain('stroke-width="1.5"');
      expect(iconSvg).toContain('fill="none"');
    }
  });

  it('puts a dedicated icon on every submenu entry and keeps the chevron trailing', () => {
    const items = renderItems();
    const submenuTriggers = items.filter((item) => item.attrs.includes('aria-haspopup="menu"'));
    expect(submenuTriggers.length).toBeGreaterThanOrEqual(2);
    for (const trigger of submenuTriggers) {
      const slotIndex = trigger.menuitem.indexOf('data-session-menu-icon=""');
      expect(slotIndex).toBeGreaterThan(-1);
      const svgIndex = trigger.menuitem.indexOf('<svg', slotIndex);
      expect(svgIndex).toBeGreaterThan(slotIndex);
      const chevronIndex = trigger.menuitem.lastIndexOf('<svg');
      expect(chevronIndex).toBeGreaterThan(svgIndex);
    }
    expect(menuSource).toContain("renderSubmenu('copy', 'Copy', copyItems, CopyIcon)");
    expect(menuSource).toContain("renderSubmenu('open-in', 'Open in…', openInItems, OpenInIcon)");
  });

  it('renders the Delete item with a danger-colored trash icon', () => {
    const items = renderItems();
    const deleteItem = items.find((item) => item.menuitem.includes('>Delete</span>'));
    expect(deleteItem, 'missing Delete item').toBeDefined();
    expect(deleteItem!.attrs).toContain('text-danger');
    expect(deleteItem!.menuitem).toContain('data-session-menu-icon=""');
    expect(deleteItem!.menuitem).toContain('viewBox="0 0 16 16"');
    expect(deleteItem!.menuitem).toContain('aria-hidden="true"');
    const iconSlot = deleteItem!.menuitem.slice(
      deleteItem!.menuitem.indexOf('data-session-menu-icon=""'),
      deleteItem!.menuitem.indexOf('<svg'),
    );
    expect(iconSlot).toContain('text-current');
    expect(iconSlot).not.toContain('text-muted');
  });

  it('wires distinct icons to each menu label', () => {
    const expected: Array<[string, string]> = [
      ['Open in new window', 'AppWindowIcon'],
      ['Rename', 'PencilIcon'],
      ['Pin', 'PinIcon'],
      ['Mark as unread', 'BellDotIcon'],
      ['Mark as read', 'BellIcon'],
      ['Show in {fileManagerLabel}', 'FolderOpenIcon'],
      ['Share as secret gist', 'UploadIcon'],
      ['Copy session ID', 'HashIcon'],
      ['Copy title', 'TypeIcon'],
      ['Copy link', 'LinkIcon'],
      ['Copy pull request URL', 'PullRequestIcon'],
      ['Copy working directory', 'FolderIcon'],
      ['Open in browser', 'GlobeIcon'],
      ['Open folder in default app', 'FolderOpenIcon'],
      ['Create nested session', 'PlusIcon'],
      ['Archive', 'ArchiveIcon'],
      ['Restore', 'ArchiveRestoreIcon'],
      ['Archive all chats', 'ArchiveIcon'],
      ['Delete', 'TrashIcon'],
    ];
    const spanPattern = /<MenuIcon icon=\{([^}]+(?:\{[^}]*\}[^}]*)*)\} \/>\s*<span className="min-w-0 flex-1 truncate">([^<]*)<\/span>/g;
    const pairs: Array<[string, string]> = [...menuSource.matchAll(spanPattern)].map((m) => [
      m[2].replace(/^\{(.*)\}$/, '$1'),
      m[1],
    ]);
    const copyPattern = /copyItem\('([^']+)', '([^']+)', [^,]+, (\w+)\)/g;
    for (const match of menuSource.matchAll(copyPattern)) {
      pairs.push([match[2], match[3]]);
    }
    for (const [label, icon] of expected) {
      const found = pairs.find(([text]) => text.includes(label));
      expect(found, `missing icon before label ${label}`).toBeDefined();
      expect(found![1], `${label} is not paired with ${icon}`).toContain(icon);
    }
  });

  it('keeps keyboard, hover, testid and width behavior intact', () => {
    expect(menuSource).toContain("const MENU_ITEM_CLASS =");
    expect(menuSource).toContain('gap-2');
    expect(menuSource).toContain('min-w-[220px] max-w-[320px]');
    expect(menuSource).toContain('data-session-context-menu=""');
    expect(menuSource).toContain("event.key === 'Escape'");
    expect(menuSource).toContain("event.key === 'ArrowRight'");
    expect(menuSource).toContain("event.key === 'ArrowLeft'");
    expect(menuSource).toContain('onMouseEnter={onTriggerHover(key)}');
    expect(menuSource).toContain('data-session-submenu-trigger={key}');
    expect(menuSource).toContain('data-session-submenu={key}');
  });
});

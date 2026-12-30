import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SETTINGS_TABS } from '../shared/src/domain/settings';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function parseIconPaths(): Record<string, string[]> {
  const source = read('frontend/src/features/settings/SettingsIcons.tsx');
  const icons: Record<string, string[]> = {};
  const re = /export const (\w+) = createIcon\(\[([\s\S]*?)\]\);/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(source))) {
    icons[match[1]] = [...match[2].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  }
  return icons;
}

function parseTabIconMap(): Record<string, string> {
  const source = read('frontend/src/features/settings/SettingsIcons.tsx');
  const block = source.slice(source.indexOf('export const SettingsTabIcon = {'));
  const map: Record<string, string> = {};
  for (const m of block.matchAll(/^\s+'?([\w-]+)'?:\s*(\w+),/gm)) {
    map[m[1]] = m[2];
  }
  return map;
}

interface Point {
  x: number;
  y: number;
}

function pathEndpoints(d: string): Point[] {
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+/g) ?? [];
  let i = 0;
  let cmd = '';
  let x = 0;
  let y = 0;
  const points: Point[] = [];
  const num = () => parseFloat(tokens[i++]);
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase();
    const c = cmd.toUpperCase();
    if (c === 'Z') continue;
    if (c === 'H') {
      const nx = num();
      x = rel ? x + nx : nx;
      points.push({ x, y });
    } else if (c === 'V') {
      const ny = num();
      y = rel ? y + ny : ny;
      points.push({ x, y });
    } else {
      const count: Record<string, number> = { M: 2, L: 2, T: 2, C: 6, S: 4, Q: 4, A: 7 };
      if (!(c in count)) throw new Error(`unsupported path command ${cmd}`);
      const values: number[] = [];
      for (let k = 0; k < count[c]; k += 1) values.push(num());
      const nx = values[values.length - 2];
      const ny = values[values.length - 1];
      x = rel ? x + nx : nx;
      y = rel ? y + ny : ny;
      // Curve control points and arc radii are not checkable as on-grid coordinates; track the endpoint.
      points.push({ x, y });
    }
  }
  return points;
}

describe('R9-A-08 settings sidebar', () => {
  it('uses one consistent row layout, icon slot and label class in the sidebar', () => {
    const sidebar = read('frontend/src/features/settings/SettingsSidebar.tsx');
    expect(sidebar).toContain(
      'flex h-8 w-full items-center gap-2 rounded-medium px-2 text-left text-body-ui transition-colors',
    );
    expect(sidebar).not.toContain('rounded-medium px-2 py-1.5');
    expect(sidebar).toContain('flex size-4 shrink-0 items-center justify-center');
    expect(sidebar).toContain('min-w-0 flex-1 truncate');
    expect(sidebar).toContain('space-y-0.5');
    expect(sidebar).toContain('first:mt-0');
    expect(sidebar).toContain("startsGroup ? ' mt-2' : ''");
    expect(sidebar).toMatch(/<Icon size=\{16\} \/>/);
  });

  it('fixes the SVG frame of every settings icon', () => {
    const source = read('frontend/src/features/settings/SettingsIcons.tsx');
    expect(source).toContain("viewBox=\"0 0 16 16\"");
    expect(source.match(/viewBox/g)?.length).toBe(1);
    expect(source).toContain('width={size}');
    expect(source).toContain('height={size}');
    expect(source).toContain('size = 16');
    expect(source).toContain('strokeWidth={1.4}');
    expect(source).toContain('className="block shrink-0"');
  });

  it('maps every settings tab to an existing icon', () => {
    const icons = parseIconPaths();
    const map = parseTabIconMap();
    const tabKeys = SETTINGS_TABS.map((tab) => tab.tab);
    expect(tabKeys.length).toBeGreaterThan(0);
    for (const key of tabKeys) {
      expect(map[key], `missing icon mapping for tab ${key}`).toBeTruthy();
      expect(icons[map[key]], `icon component ${map[key]} for tab ${key} is not defined`).toBeDefined();
      expect(icons[map[key]].length).toBeGreaterThan(0);
    }
  });

  it('keeps all tab icon path coordinates inside the 1–15 drawing area', () => {
    const icons = parseIconPaths();
    const map = parseTabIconMap();
    for (const [tab, icon] of Object.entries(map)) {
      const paths = icons[icon];
      expect(paths, `no paths for ${icon}`).toBeDefined();
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const d of paths) {
        for (const p of pathEndpoints(d)) {
          expect(p.x, `${tab}/${icon} x=${p.x} in ${d}`).toBeGreaterThanOrEqual(1);
          expect(p.x, `${tab}/${icon} x=${p.x} in ${d}`).toBeLessThanOrEqual(15);
          expect(p.y, `${tab}/${icon} y=${p.y} in ${d}`).toBeGreaterThanOrEqual(1);
          expect(p.y, `${tab}/${icon} y=${p.y} in ${d}`).toBeLessThanOrEqual(15);
          minX = Math.min(minX, p.x);
          minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x);
          maxY = Math.max(maxY, p.y);
        }
      }
      expect(maxX - minX, `${tab}/${icon} is too narrow`).toBeGreaterThanOrEqual(6);
      expect(maxY - minY, `${tab}/${icon} is too short`).toBeGreaterThanOrEqual(6);
    }
  });

  it('documents the icon grid and row rhythm in the settings module docs', () => {
    expect(read('frontend/src/features/settings/README.md')).toContain('size-4');
    expect(read('docs/research/94-settings-sidebar.md')).toContain('size-4');
    expect(read('docs/subsystems/94-settings-sidebar.md')).toContain('size-4');
  });
});

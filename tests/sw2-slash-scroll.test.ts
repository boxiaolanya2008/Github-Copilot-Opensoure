import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { ensureOptionVisible } from '../frontend/src/features/composer/SlashCommandMenu';

const SOURCE = readFileSync(
  fileURLToPath(new URL('../frontend/src/features/composer/SlashCommandMenu.tsx', import.meta.url)),
  'utf8',
).replace(/\r\n/g, '\n');

describe('ensureOptionVisible', () => {
  const listAt = (top: number, bottom: number, scrollTop = 100) => ({
    getBoundingClientRect: () => ({ top, bottom }),
    scrollTop,
  });

  it('does nothing when the option is already inside the list viewport', () => {
    const option = { getBoundingClientRect: () => ({ top: 120, bottom: 150 }), scrollIntoView: vi.fn() };
    const list = listAt(100, 200);
    ensureOptionVisible(list, option);
    expect(option.scrollIntoView).not.toHaveBeenCalled();
    expect(list.scrollTop).toBe(100);
  });

  it('scrolls to the nearest edge when the option is above or below the viewport', () => {
    const above = { getBoundingClientRect: () => ({ top: 80, bottom: 110 }), scrollIntoView: vi.fn() };
    ensureOptionVisible(listAt(100, 200), above);
    expect(above.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });

    const below = { getBoundingClientRect: () => ({ top: 190, bottom: 220 }), scrollIntoView: vi.fn() };
    ensureOptionVisible(listAt(100, 200), below);
    expect(below.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  });

  it('falls back to minimal scrollTop adjustment without scrollIntoView', () => {
    const aboveList = listAt(100, 200, 100);
    ensureOptionVisible(aboveList, { getBoundingClientRect: () => ({ top: 80, bottom: 110 }) });
    expect(aboveList.scrollTop).toBe(80);

    const belowList = listAt(100, 200, 100);
    ensureOptionVisible(belowList, { getBoundingClientRect: () => ({ top: 190, bottom: 220 }) });
    expect(belowList.scrollTop).toBe(120);
  });
});

describe('SlashCommandMenu scroll stability source contract', () => {
  it('uses nearest scrollIntoView and never writes list.scrollTop unconditionally', () => {
    expect(SOURCE).toContain("scrollIntoView({ block: 'nearest' })");
    expect(SOURCE).not.toMatch(/list\.scrollTop\s*=/);
  });

  it('keeps position out of the active-option scroll effect deps', () => {
    const effect = SOURCE.match(/ensureOptionVisible\(list, option\);[\s\S]*?\}, \[([^\]]*)\]\);/);
    expect(effect).not.toBeNull();
    const deps = effect![1];
    expect(deps).toContain('activeIndex');
    expect(deps).toContain('options.length');
    expect(deps).not.toContain('position');
  });

  it('skips position updates for list scrolls and compares before setPosition', () => {
    expect(SOURCE).toContain('list.contains(target)');
    expect(SOURCE).toContain('samePosition(previous, next) ? previous : next');
  });

  it('only changes the active index on pointer move when the row is not selected', () => {
    expect(SOURCE).toMatch(/onPointerMove=\{\(\) => \{\s*if \(!selected\) onActiveIndexChange\(index\);/);
  });
});

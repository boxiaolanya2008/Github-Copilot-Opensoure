import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  findEnabledIndex,
  resolveSelectKeyDown,
  type SelectKeyAction,
} from '../frontend/src/components/ui/Select';

const SELECT_PATH = fileURLToPath(new URL('../frontend/src/components/ui/Select.tsx', import.meta.url));
const SETTINGS_CONTROLS_PATH = fileURLToPath(
  new URL('../frontend/src/features/settings/SettingsControls.tsx', import.meta.url),
);

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

const MIXED = [{}, { disabled: true }, {}, { disabled: true }];
const FIRST_DISABLED = [{ disabled: true }, {}, { disabled: true }];
const ALL_DISABLED = [{ disabled: true }, { disabled: true }];

describe('findEnabledIndex', () => {
  it('returns the starting index when it is enabled', () => {
    expect(findEnabledIndex(MIXED, 0, 1)).toBe(0);
    expect(findEnabledIndex(MIXED, 2, -1)).toBe(2);
  });

  it('skips disabled options while moving down and wraps around', () => {
    expect(findEnabledIndex(MIXED, 1, 1)).toBe(2);
    expect(findEnabledIndex(MIXED, 3, 1)).toBe(0);
    expect(findEnabledIndex(FIRST_DISABLED, 0, 1)).toBe(1);
  });

  it('skips disabled options while moving up and wraps around', () => {
    expect(findEnabledIndex(MIXED, 3, -1)).toBe(2);
    expect(findEnabledIndex(MIXED, 1, -1)).toBe(0);
    expect(findEnabledIndex(FIRST_DISABLED, 2, -1)).toBe(1);
    expect(findEnabledIndex(FIRST_DISABLED, 0, -1)).toBe(1);
  });

  it('normalizes out-of-range starting indexes', () => {
    expect(findEnabledIndex(MIXED, 4, 1)).toBe(0);
    expect(findEnabledIndex(MIXED, -1, 1)).toBe(0);
    expect(findEnabledIndex(MIXED, 9, 1)).toBe(2);
  });

  it('returns -1 when there is no enabled option', () => {
    expect(findEnabledIndex(ALL_DISABLED, 0, 1)).toBe(-1);
    expect(findEnabledIndex(ALL_DISABLED, 1, -1)).toBe(-1);
    expect(findEnabledIndex([], 0, 1)).toBe(-1);
  });
});

describe('resolveSelectKeyDown on a closed select', () => {
  it.each(['ArrowDown', 'ArrowUp', 'Enter', ' '])('opens on %j', (key) => {
    expect(resolveSelectKeyDown(MIXED, { open: false, activeIndex: -1 }, key)).toEqual({ type: 'open' });
  });

  it.each(['Escape', 'Tab', 'a', 'Home', 'End'])('does nothing on %j while closed', (key) => {
    expect(resolveSelectKeyDown(MIXED, { open: false, activeIndex: -1 }, key)).toEqual({ type: 'none' });
  });
});

describe('resolveSelectKeyDown on an open select', () => {
  it('moves down, skipping disabled options and wrapping', () => {
    expect(resolveSelectKeyDown(MIXED, { open: true, activeIndex: 0 }, 'ArrowDown')).toEqual({
      type: 'move',
      index: 2,
    });
    expect(resolveSelectKeyDown(MIXED, { open: true, activeIndex: 2 }, 'ArrowDown')).toEqual({
      type: 'move',
      index: 0,
    });
  });

  it('moves up, skipping disabled options and wrapping', () => {
    expect(resolveSelectKeyDown(MIXED, { open: true, activeIndex: 2 }, 'ArrowUp')).toEqual({
      type: 'move',
      index: 0,
    });
    expect(resolveSelectKeyDown(MIXED, { open: true, activeIndex: 0 }, 'ArrowUp')).toEqual({
      type: 'move',
      index: 2,
    });
  });

  it('jumps to the first enabled option on Home', () => {
    expect(resolveSelectKeyDown(MIXED, { open: true, activeIndex: 2 }, 'Home')).toEqual({
      type: 'move',
      index: 0,
    });
    expect(resolveSelectKeyDown(FIRST_DISABLED, { open: true, activeIndex: 1 }, 'Home')).toEqual({
      type: 'move',
      index: 1,
    });
  });

  it('jumps to the last enabled option on End', () => {
    expect(resolveSelectKeyDown(MIXED, { open: true, activeIndex: 0 }, 'End')).toEqual({
      type: 'move',
      index: 2,
    });
    expect(resolveSelectKeyDown([{}, { disabled: true }, { disabled: true }], { open: true, activeIndex: 0 }, 'End')).toEqual({
      type: 'move',
      index: 0,
    });
  });

  it('ignores navigation keys when every option is disabled', () => {
    for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End']) {
      expect(resolveSelectKeyDown(ALL_DISABLED, { open: true, activeIndex: -1 }, key)).toEqual({ type: 'none' });
    }
  });

  it('commits the active option on Enter and Space', () => {
    const state = { open: true, activeIndex: 2 };
    expect(resolveSelectKeyDown(MIXED, state, 'Enter')).toEqual({ type: 'commit', index: 2 });
    expect(resolveSelectKeyDown(MIXED, state, ' ')).toEqual({ type: 'commit', index: 2 });
  });

  it('closes on Escape and Tab', () => {
    const state = { open: true, activeIndex: 0 };
    expect(resolveSelectKeyDown(MIXED, state, 'Escape')).toEqual({ type: 'close' });
    expect(resolveSelectKeyDown(MIXED, state, 'Tab')).toEqual({ type: 'close' });
  });

  it('ignores unrelated keys', () => {
    const state = { open: true, activeIndex: 0 };
    expect(resolveSelectKeyDown(MIXED, state, 'a')).toEqual({ type: 'none' });
    expect(resolveSelectKeyDown(MIXED, state, 'PageDown')).toEqual({ type: 'none' });
  });

  it('every action has a discriminated type', () => {
    const actions: SelectKeyAction[] = [
      resolveSelectKeyDown(MIXED, { open: false, activeIndex: -1 }, 'ArrowDown'),
      resolveSelectKeyDown(MIXED, { open: true, activeIndex: 0 }, 'ArrowDown'),
      resolveSelectKeyDown(MIXED, { open: true, activeIndex: 0 }, 'Enter'),
      resolveSelectKeyDown(MIXED, { open: true, activeIndex: 0 }, 'Escape'),
    ];
    expect(actions.map((action) => action.type)).toEqual(['open', 'move', 'commit', 'close']);
  });
});

describe('Select component source contract', () => {
  const source = readSource(SELECT_PATH);

  it('renders the listbox in a portal with fixed positioning outside overflow containers', () => {
    expect(source).toContain("import { createPortal } from 'react-dom'");
    expect(source).toMatch(/createPortal\([\s\S]*document\.body\s*,?\s*\)/);
    expect(source).toMatch(/position:\s*'fixed'|position:\s*"fixed"|fixed z-context-menu/);
    expect(source).toContain('surface-floating');
  });

  it('wires keyboard handling through resolveSelectKeyDown', () => {
    expect(source).toContain('resolveSelectKeyDown(options, { open, activeIndex }, event.key)');
    expect(source).toContain('onKeyDown={handleTriggerKeyDown}');
  });

  it('exposes combobox/listbox/option accessibility attributes', () => {
    for (const token of [
      'role="combobox"',
      'role="listbox"',
      'role="option"',
      'aria-expanded={open}',
      'aria-haspopup="listbox"',
      'aria-controls={open ? listId : undefined}',
      'aria-activedescendant=',
      'aria-selected={isSelected}',
      'data-disabled=',
    ]) {
      expect(source).toContain(token);
    }
    expect(source).not.toMatch(/<select[\s>]/);
  });
});

describe('SettingsSelect no longer renders a native select', () => {
  const source = readSource(SETTINGS_CONTROLS_PATH);

  it('does not contain any native <select> markup', () => {
    expect(source).not.toMatch(/<select[\s>]/);
    expect(source).not.toContain('</select>');
  });

  it('imports the custom Select from components/ui and delegates SettingsSelect to it', () => {
    expect(source).toMatch(/import\s*\{\s*Select\s*\}\s*from\s*['"][^'"]*components\/ui\/Select['"]/);
    const settingsSelectBody = /\nexport function SettingsSelect\b[\s\S]*?\n}\n/.exec(source)?.[0] ?? '';
    expect(settingsSelectBody).toContain('<Select');
    for (const prop of [
      'aria-label={label}',
      'aria-describedby={describedBy}',
      'value={value}',
      'options={options}',
      'onChange={onChange}',
      'disabled={disabled}',
      'className={className}',
      'id={id}',
    ]) {
      expect(settingsSelectBody).toContain(prop);
    }
  });
});

import { describe, expect, it } from 'vitest';
import {
  COLOR_PROBE_ID,
  DEFAULT_FALLBACK_COLOR,
  THEME_ATTRIBUTES,
  createColorProbe,
  extractVarColor,
  isResolvedColor,
  observeThemeChanges,
  resolveColor,
  resolveThemeColors,
  type CssColorEnv,
} from '../frontend/src/lib/cssColor';

const COLOR_PATTERN = /^(?:rgba?\(|#[0-9a-f]{3,8}$)/i;

interface FakeElement {
  id: string;
  isConnected: boolean;
  style: Record<string, string>;
}

interface FakeMutationRecord {
  attributeName?: string | null;
}

type MutationCallback = (records: FakeMutationRecord[], observer: FakeMutationObserver) => void;

class FakeMutationObserver {
  static instances: FakeMutationObserver[] = [];

  callback: MutationCallback;
  target: unknown = null;
  options: Record<string, unknown> | null = null;
  disconnected = false;

  constructor(callback: MutationCallback) {
    this.callback = callback;
    FakeMutationObserver.instances.push(this);
  }

  observe(target: unknown, options: Record<string, unknown>) {
    this.target = target;
    this.options = options;
  }

  disconnect() {
    this.disconnected = true;
  }

  trigger(records: FakeMutationRecord[] = [{ attributeName: 'data-color-mode' }]) {
    if (!this.disconnected) this.callback(records, this);
  }
}

function createFakeEnv(theme: Record<string, string>) {
  const elements = new Map<string, FakeElement>();
  const appended: FakeElement[] = [];
  const doc = {
    documentElement: {
      appendChild(node: FakeElement) {
        node.isConnected = true;
        if (node.id) elements.set(node.id, node);
        appended.push(node);
        return node;
      },
    },
    getElementById(id: string) {
      return elements.get(id) ?? null;
    },
    createElement() {
      return { id: '', isConnected: false, style: {} } as FakeElement;
    },
  };

  const getComputedStyle = (element: FakeElement) => {
    const raw = element.style.color ?? '';
    let computed = raw;
    const match = /^var\(\s*(--[^,)]+?)\s*(?:,\s*([\s\S]+))?\)$/.exec(raw);
    if (match) {
      const name = match[1].trim();
      computed = Object.prototype.hasOwnProperty.call(theme, name) ? theme[name] : (match[2]?.trim() ?? '');
    }
    return { color: computed };
  };

  const env = {
    document: doc,
    getComputedStyle,
    MutationObserver: FakeMutationObserver,
  } as unknown as CssColorEnv;

  return { env, theme, elements, appended, doc };
}

describe('extractVarColor', () => {
  it('parses var() with fallback', () => {
    expect(extractVarColor('var(--true-color-cyan, #42b8dd)')).toEqual({
      name: '--true-color-cyan',
      fallback: '#42b8dd',
    });
  });

  it('parses fallback containing commas and parentheses', () => {
    expect(extractVarColor('var(--shadow-color, rgba(0, 0, 0, 0.5))')).toEqual({
      name: '--shadow-color',
      fallback: 'rgba(0, 0, 0, 0.5)',
    });
  });

  it('parses bare custom property names and var() without fallback', () => {
    expect(extractVarColor('--text-color-muted')).toEqual({ name: '--text-color-muted', fallback: '' });
    expect(extractVarColor('var(--text-color-muted)')).toEqual({ name: '--text-color-muted', fallback: '' });
  });

  it('rejects malformed input', () => {
    expect(extractVarColor('#42b8dd')).toBeNull();
    expect(extractVarColor('var(color, #fff)')).toBeNull();
    expect(extractVarColor('var(--ok, #fff')).toBeNull();
    expect(extractVarColor('')).toBeNull();
  });
});

describe('createColorProbe', () => {
  it('creates a hidden probe once and reuses it', () => {
    const { env, appended, elements } = createFakeEnv({ '--true-color-cyan': 'rgb(66, 184, 221)' });
    const probe = createColorProbe(env);
    const second = createColorProbe(env);
    expect(appended).toHaveLength(1);
    expect(probe.element).toBe(second.element);
    const element = elements.get(COLOR_PROBE_ID);
    expect(element).toBeDefined();
    expect(element?.style.position).toBe('absolute');
    expect(element?.style.width).toBe('0');
    expect(element?.style.height).toBe('0');
    expect(element?.style.overflow).toBe('hidden');
    expect(element?.style.pointerEvents).toBe('none');
  });

  it('reads computed rgb color from the probe', () => {
    const { env } = createFakeEnv({ '--true-color-cyan': 'rgb(12, 34, 56)' });
    const probe = createColorProbe(env);
    expect(probe.read('var(--true-color-cyan, #42b8dd)')).toBe('rgb(12, 34, 56)');
  });

  it('returns null for empty, var() or invalid computed values', () => {
    const { env } = createFakeEnv({
      '--empty': '',
      '--nested': 'var(--missing)',
      '--invalid': 'not-a-color',
    });
    const probe = createColorProbe(env);
    expect(probe.read('var(--empty, #fff)')).toBeNull();
    expect(probe.read('var(--nested, #fff)')).toBeNull();
    expect(probe.read('var(--invalid, #fff)')).toBeNull();
    expect(probe.read('var(--missing-hex-only, rgb(1, 2, 3))')).toBe('rgb(1, 2, 3)');
  });

  it('returns null when no document is available', () => {
    const probe = createColorProbe({ document: null, getComputedStyle: null });
    expect(probe.element).toBeNull();
    expect(probe.read('var(--true-color-cyan, #42b8dd)')).toBeNull();
  });
});

describe('resolveColor', () => {
  it('returns probed color for a theme variable', () => {
    const { env } = createFakeEnv({ '--true-color-violet': 'rgb(130, 80, 223)' });
    expect(resolveColor('var(--true-color-violet, #8250df)', '#8250df', env)).toBe('rgb(130, 80, 223)');
  });

  it('falls back to declared fallback when probe result is empty or invalid', () => {
    const { env } = createFakeEnv({ '--true-color-pink': 'var(--nope)', '--empty': '' });
    expect(resolveColor('var(--true-color-pink, #db61a2)', '#000000', env)).toBe('#db61a2');
    expect(resolveColor('var(--empty, #db61a2)', '#000000', env)).toBe('#db61a2');
  });

  it('falls back to the fallback argument and never returns var(...)', () => {
    const { env } = createFakeEnv({ '--true-color-green': 'invalid' });
    const result = resolveColor('var(--true-color-green, var(--undefined))', '#3fb950', env);
    expect(result).toBe('#3fb950');
    expect(result).not.toContain('var(');
    expect(result).toMatch(COLOR_PATTERN);
  });

  it('returns the default fallback when the provided fallback is unusable', () => {
    const env = { document: null, getComputedStyle: null } as CssColorEnv;
    expect(resolveColor('var(--anything)', 'var(--also-missing)', env)).toBe(DEFAULT_FALLBACK_COLOR);
  });

  it('passes through already resolved colors', () => {
    const env = { document: null, getComputedStyle: null } as CssColorEnv;
    expect(resolveColor('#42b8dd', DEFAULT_FALLBACK_COLOR, env)).toBe('#42b8dd');
    expect(resolveColor('rgb(1, 2, 3)', DEFAULT_FALLBACK_COLOR, env)).toBe('rgb(1, 2, 3)');
  });

  it('always outputs a resolved color format for every input', () => {
    const { env } = createFakeEnv({ '--true-color-cyan': 'rgb(66, 184, 221)' });
    const inputs = [
      'var(--true-color-cyan, #42b8dd)',
      'var(--unknown, #123456)',
      'var(--unknown, var(--unknown-2))',
      'var(--unknown)',
      'red',
      '',
    ];
    for (const input of inputs) {
      const output = resolveColor(input, '#8b949e', env);
      expect(isResolvedColor(output)).toBe(true);
      expect(output).toMatch(COLOR_PATTERN);
      expect(output).not.toContain('var(');
    }
  });
});

describe('resolveThemeColors', () => {
  it('resolves the four wave colors from theme variables', () => {
    const { env } = createFakeEnv({
      '--true-color-cyan': 'rgb(1, 2, 3)',
      '--true-color-violet': 'rgb(4, 5, 6)',
      '--true-color-pink': 'rgb(7, 8, 9)',
      '--true-color-green': 'rgb(10, 11, 12)',
    });
    expect(resolveThemeColors(env)).toEqual({
      cyan: 'rgb(1, 2, 3)',
      violet: 'rgb(4, 5, 6)',
      pink: 'rgb(7, 8, 9)',
      green: 'rgb(10, 11, 12)',
    });
  });

  it('uses the original bundle fallbacks when no probe is available', () => {
    const colors = resolveThemeColors({ document: null, getComputedStyle: null });
    expect(colors).toEqual({ cyan: '#42b8dd', violet: '#8250df', pink: '#db61a2', green: '#3fb950' });
  });

  it('updates colors when the theme changes', () => {
    const { env, theme } = createFakeEnv({
      '--true-color-cyan': 'rgb(66, 184, 221)',
      '--true-color-violet': 'rgb(130, 80, 223)',
      '--true-color-pink': 'rgb(219, 97, 162)',
      '--true-color-green': 'rgb(63, 185, 80)',
    });
    const light = resolveThemeColors(env);
    expect(light.cyan).toBe('rgb(66, 184, 221)');
    theme['--true-color-cyan'] = 'rgb(10, 20, 30)';
    theme['--true-color-violet'] = 'rgb(40, 50, 60)';
    const dark = resolveThemeColors(env);
    expect(dark.cyan).toBe('rgb(10, 20, 30)');
    expect(dark.violet).toBe('rgb(40, 50, 60)');
    expect(dark.pink).toBe('rgb(219, 97, 162)');
  });
});

describe('observeThemeChanges', () => {
  it('observes theme attributes on documentElement and fires callback', () => {
    FakeMutationObserver.instances = [];
    const { env, doc } = createFakeEnv({});
    let calls = 0;
    const disconnect = observeThemeChanges(() => {
      calls += 1;
    }, env);
    const observer = FakeMutationObserver.instances[0];
    expect(observer.target).toBe(doc.documentElement);
    expect(observer.options).toMatchObject({ attributes: true, attributeFilter: [...THEME_ATTRIBUTES] });
    observer.trigger([{ attributeName: 'data-color-mode' }]);
    expect(calls).toBe(1);
    observer.trigger();
    expect(calls).toBe(2);
    disconnect();
    expect(observer.disconnected).toBe(true);
    observer.trigger();
    expect(calls).toBe(2);
  });

  it('returns a no-op disconnect without DOM support', () => {
    const disconnect = observeThemeChanges(() => {}, { document: null, MutationObserver: null });
    expect(() => disconnect()).not.toThrow();
  });
});

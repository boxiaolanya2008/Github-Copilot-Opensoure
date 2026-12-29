export const COLOR_PROBE_ID = '__invertocat_color_probe';
export const DEFAULT_FALLBACK_COLOR = '#8b949e';

export const THEME_ATTRIBUTES = [
  'data-theme-source',
  'data-color-mode',
  'data-theme-tone',
  'data-light-theme',
  'data-dark-theme',
  'data-high-contrast',
  'data-color-vision-profile',
  'style',
  'class',
] as const;

export interface CssColorEnv {
  document?: Document | null;
  getComputedStyle?: ((element: Element) => CSSStyleDeclaration) | null;
  MutationObserver?: typeof MutationObserver | null;
}

export interface ParsedVarColor {
  name: string;
  fallback: string;
}

export interface ColorProbe {
  element: HTMLElement | null;
  read(cssValue: string): string | null;
}

export interface ThemeColors {
  cyan: string;
  violet: string;
  pink: string;
  green: string;
}

const RESOLVED_COLOR_PATTERN = /^(?:rgba?\(.+|#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8}))$/i;
const CUSTOM_PROPERTY_PATTERN = /^--[A-Za-z0-9_-]+$/;

const probeByDocument = new WeakMap<Document, HTMLElement>();

function resolveDocument(env?: CssColorEnv): Document | null {
  if (env && 'document' in env) return env.document ?? null;
  return typeof document !== 'undefined' ? document : null;
}

function resolveStyleGetter(env?: CssColorEnv): ((element: Element) => CSSStyleDeclaration) | null {
  if (env && 'getComputedStyle' in env) return env.getComputedStyle ?? null;
  return typeof getComputedStyle !== 'undefined' ? getComputedStyle.bind(globalThis) : null;
}

function resolveMutationObserver(env?: CssColorEnv): typeof MutationObserver | null {
  if (env && 'MutationObserver' in env) return env.MutationObserver ?? null;
  return typeof MutationObserver !== 'undefined' ? MutationObserver : null;
}

export function isResolvedColor(value: string): boolean {
  return RESOLVED_COLOR_PATTERN.test(value.trim());
}

export function extractVarColor(input: string): ParsedVarColor | null {
  const trimmed = input.trim();
  if (CUSTOM_PROPERTY_PATTERN.test(trimmed)) {
    return { name: trimmed, fallback: '' };
  }
  if (!trimmed.startsWith('var(') || !trimmed.endsWith(')')) return null;
  const inner = trimmed.slice(4, -1);
  let depth = 0;
  let comma = -1;
  for (let index = 0; index < inner.length; index += 1) {
    const char = inner[index];
    if (char === '(') {
      depth += 1;
    } else if (char === ')') {
      if (depth === 0) return null;
      depth -= 1;
    } else if (char === ',' && depth === 0) {
      comma = index;
      break;
    }
  }
  if (depth !== 0) return null;
  const name = (comma === -1 ? inner : inner.slice(0, comma)).trim();
  if (!CUSTOM_PROPERTY_PATTERN.test(name)) return null;
  const fallback = comma === -1 ? '' : inner.slice(comma + 1).trim();
  return { name, fallback };
}

function getOrCreateProbeElement(doc: Document): HTMLElement {
  const cached = probeByDocument.get(doc);
  if (cached && cached.isConnected) return cached;
  const existing = doc.getElementById(COLOR_PROBE_ID);
  if (existing) {
    probeByDocument.set(doc, existing);
    return existing;
  }
  const element = doc.createElement('div');
  element.id = COLOR_PROBE_ID;
  element.style.position = 'absolute';
  element.style.width = '0';
  element.style.height = '0';
  element.style.overflow = 'hidden';
  element.style.pointerEvents = 'none';
  doc.documentElement.appendChild(element);
  probeByDocument.set(doc, element);
  return element;
}

export function createColorProbe(env?: CssColorEnv): ColorProbe {
  const doc = resolveDocument(env);
  const styleGetter = resolveStyleGetter(env);
  let element: HTMLElement | null = null;
  if (doc && doc.documentElement) {
    element = getOrCreateProbeElement(doc);
  }
  return {
    element,
    read(cssValue: string): string | null {
      if (!element || !styleGetter) return null;
      element.style.color = cssValue;
      const computed = styleGetter(element).color;
      if (!computed) return null;
      const trimmed = computed.trim();
      return isResolvedColor(trimmed) ? trimmed : null;
    },
  };
}

function resolveFallbackValue(
  fallback: string,
  depth: number,
  env: CssColorEnv | undefined,
  outerFallback: string,
): string | null {
  const trimmed = fallback.trim();
  if (!trimmed) return null;
  if (isResolvedColor(trimmed)) return trimmed;
  if (depth < 4 && extractVarColor(trimmed)) {
    return resolveColor(trimmed, outerFallback, env, depth + 1);
  }
  return null;
}

export function resolveColor(
  cssValue: string,
  fallback: string = DEFAULT_FALLBACK_COLOR,
  env?: CssColorEnv,
  depth = 0,
): string {
  const trimmed = cssValue.trim();
  if (isResolvedColor(trimmed)) return trimmed;
  const parsed = extractVarColor(trimmed);
  if (parsed) {
    const declaredFallback = parsed.fallback || fallback;
    const probeValue = `var(${parsed.name}, ${declaredFallback})`;
    const probed = createColorProbe(env).read(probeValue);
    if (probed) return probed;
    const nestedFallback = resolveFallbackValue(parsed.fallback, depth, env, fallback);
    if (nestedFallback) return nestedFallback;
  }
  const declared = resolveFallbackValue(fallback, depth + 1, env, DEFAULT_FALLBACK_COLOR);
  return declared ?? DEFAULT_FALLBACK_COLOR;
}

export function resolveThemeColors(env?: CssColorEnv): ThemeColors {
  return {
    cyan: resolveColor('var(--true-color-cyan, #42b8dd)', '#42b8dd', env),
    violet: resolveColor('var(--true-color-violet, #8250df)', '#8250df', env),
    pink: resolveColor('var(--true-color-pink, #db61a2)', '#db61a2', env),
    green: resolveColor('var(--true-color-green, #3fb950)', '#3fb950', env),
  };
}

export function observeThemeChanges(callback: () => void, env?: CssColorEnv): () => void {
  const doc = resolveDocument(env);
  const Observer = resolveMutationObserver(env);
  if (!doc || !Observer || !doc.documentElement) return () => {};
  const allowed = new Set<string>(THEME_ATTRIBUTES);
  const observer = new Observer((records) => {
    const relevant = records.length === 0 || records.some((record) => !record.attributeName || allowed.has(record.attributeName));
    if (relevant) callback();
  });
  observer.observe(doc.documentElement, { attributes: true, attributeFilter: [...THEME_ATTRIBUTES] });
  return () => observer.disconnect();
}

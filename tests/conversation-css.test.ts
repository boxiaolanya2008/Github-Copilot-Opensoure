import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '..');
const ORIGINAL_CSS_DIR = path.join(ROOT, 'frontend/src/styles/original');
const CONVERSATION_DIR = path.join(ROOT, 'frontend/src/features/conversation');
const COMPOSER_DIR = path.join(ROOT, 'frontend/src/features/composer');
const CHAT_PAGE = path.join(ROOT, 'frontend/src/pages/ChatDetailPage.tsx');
const RESEARCH_DOC = path.join(ROOT, 'docs/research/56-conversation-css.md');
const SUBSYSTEM_DOC = path.join(ROOT, 'docs/subsystems/56-conversation-css.md');

// Classes referenced by conversation/composer/ChatDetailPage that are NOT generated in the
// original prebuilt stylesheets. Each one is documented with its replacement in 56-conversation-css.md.
const KNOWN_MISSING_CLASSES = new Set([
  'aria-disabled:pointer-events-none',
  'aria-[invalid=true]:border-danger',
  'disabled:pointer-events-none',
  'bg-black/40',
  'bg-default/30',
  'bg-image-preview-backdrop',
  'bg-[var(--background-color-diffBlob-normalNum)]',
  'border-danger',
  'diff-content',
  'shadow-large',
  'w-[min(32rem,calc(100vw-2rem))]',
]);

function loadOriginalCss(): string {
  return fs
    .readdirSync(ORIGINAL_CSS_DIR)
    .filter((name) => name.endsWith('.css'))
    .sort()
    .map((name) => fs.readFileSync(path.join(ORIGINAL_CSS_DIR, name), 'utf8'))
    .join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '');
}

const css = loadOriginalCss();
const cssClassCache = new Map<string, boolean>();

function escapeClassToken(token: string): string {
  return token.replace(/([!"#$%&'()*+,./:;<=>?@[\\\]^`{|}~])/g, '\\$1');
}

function hasOriginalClass(token: string): boolean {
  const cached = cssClassCache.get(token);
  if (cached !== undefined) return cached;
  const needle = `.${escapeClassToken(token)}`;
  let from = 0;
  let found = false;
  for (;;) {
    const index = css.indexOf(needle, from);
    if (index < 0) break;
    const after = css[index + needle.length];
    if (!after || !/[A-Za-z0-9_-]/.test(after)) {
      found = true;
      break;
    }
    from = index + 1;
  }
  cssClassCache.set(token, found);
  return found;
}

function listSourceFiles(): string[] {
  const dirs = [CONVERSATION_DIR, COMPOSER_DIR];
  const files: string[] = [];
  for (const dir of dirs) {
    for (const name of fs.readdirSync(dir)) {
      if (name.endsWith('.tsx')) files.push(path.join(dir, name));
    }
  }
  files.push(CHAT_PAGE);
  return files.sort();
}

const badTokenChars = /[;{}<>"'\\]/;

// SVG attributes such as transform="rotate(-90 8 8)" are string literals too, so whitespace
// splitting yields fragments like "rotate(-90" that are not class tokens. Arbitrary-value class
// tokens keep their parentheses balanced (e.g. w-[min(32rem,calc(100vw-2rem))]); reject the rest.
function hasBalancedParens(part: string): boolean {
  let depth = 0;
  for (const ch of part) {
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth < 0) return false;
    }
  }
  return depth === 0;
}

function isClassCandidate(part: string): boolean {
  if (part.length < 3 || part.length > 90) return false;
  if (!/^!?[a-z[]/.test(part)) return false;
  if (badTokenChars.test(part)) return false;
  if (!hasBalancedParens(part)) return false;
  if (part.endsWith(':')) return false;
  // Template-literal prefixes ("language-${lang}") and comma-separated style value
  // fragments ("opacity 150ms ease-out, transform ...") are not class tokens.
  if (part.endsWith('-')) return false;
  if (part.includes(',') && !part.includes('[')) return false;
  if (!/[:\-[\]]/.test(part)) return false;
  return true;
}

function splitLiterals(source: string): string[] {
  const literals: string[] = [];
  const regexLead = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '\n', '>', '+', '-', '*', '%', '~', '^']);
  let i = 0;
  let lastSignificant = '\n';
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];
    if (ch === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }
    if (ch === '/' && regexLead.has(lastSignificant)) {
      i += 1;
      let inClass = false;
      while (i < source.length) {
        const c = source[i];
        if (c === '\\') { i += 2; continue; }
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) { i += 1; break; }
        else if (c === '\n') break;
        i += 1;
      }
      lastSignificant = '/';
      continue;
    }
    if (ch === '"' || ch === "'") {
      let value = '';
      i += 1;
      while (i < source.length && source[i] !== ch && source[i] !== '\n') {
        if (source[i] === '\\') { value += source[i + 1] ?? ''; i += 2; continue; }
        value += source[i];
        i += 1;
      }
      i += 1;
      literals.push(value);
      lastSignificant = 's';
      continue;
    }
    if (ch === '`') {
      let value = '';
      i += 1;
      let depth = 0;
      while (i < source.length) {
        const c = source[i];
        if (c === '\\') { value += source[i + 1] ?? ''; i += 2; continue; }
        if (c === '$' && source[i + 1] === '{') { depth += 1; value += ' '; i += 2; continue; }
        if (depth > 0) {
          if (c === '{') depth += 1;
          if (c === '}') depth -= 1;
          i += 1;
          continue;
        }
        if (c === '`') { i += 1; break; }
        value += c;
        i += 1;
      }
      literals.push(value);
      lastSignificant = 's';
      continue;
    }
    if (!/\s/.test(ch)) lastSignificant = ch;
    i += 1;
  }
  return literals;
}

function extractClassTokens(source: string): string[] {
  const tokens = new Set<string>();
  for (const raw of splitLiterals(source)) {
    const parts = raw.split(/\s+/).filter(Boolean);
    if (parts.length === 0 || parts.length > 40) continue;
    if (!parts.some((part) => hasOriginalClass(part))) continue;
    for (const part of parts) {
      if (!isClassCandidate(part)) continue;
      tokens.add(part);
    }
  }
  return [...tokens];
}

function collectMissingClasses(): Map<string, string[]> {
  const missing = new Map<string, string[]>();
  for (const file of listSourceFiles()) {
    const source = fs.readFileSync(file, 'utf8');
    for (const token of extractClassTokens(source)) {
      if (hasOriginalClass(token)) continue;
      if (!missing.has(token)) missing.set(token, []);
      missing.get(token)!.push(path.basename(file));
    }
  }
  return missing;
}

describe('conversation CSS classes against original stylesheets', () => {
  it('resolves the original stylesheet directory and source files', () => {
    expect(fs.existsSync(ORIGINAL_CSS_DIR)).toBe(true);
    expect(listSourceFiles().length).toBeGreaterThan(30);
  });

  it('has the original typography, surface and menu utilities used by rebuilt components', () => {
    const required = [
      'text-body-ui',
      'leading-body-ui',
      'text-body-medium',
      'text-body-small',
      'text-caption',
      'text-code-block',
      'leading-code-block',
      'rounded-large',
      'rounded-medium',
      'rounded-small',
      'bg-default',
      'bg-muted',
      'border-muted',
      'surface-floating',
      'surface-overlay',
      'shadow-floating-medium',
      'shadow-floating-small',
      'z-context-menu',
      'z-dialog',
      'z-base',
      'z-raised',
      'before:z-underlay',
      'data-highlighted:before:z-underlay',
      'group-hover/message:opacity-100',
      'group-focus-within/message:opacity-100',
      'has-[[aria-expanded=true]]:opacity-100',
      'data-highlighted:before:bg-control-transparent-hover',
    ];
    const absent = required.filter((token) => !hasOriginalClass(token));
    expect(absent).toEqual([]);
  });

  it('reports only the documented missing classes (no new dead utilities)', () => {
    const missing = collectMissingClasses();
    const unexpected = [...missing.keys()].filter((token) => !KNOWN_MISSING_CLASSES.has(token)).sort();
    expect(unexpected, `unexpected missing classes: ${unexpected.join(', ')}`).toEqual([]);
  });

  it('keeps every known missing class referenced by source code', () => {
    const missing = collectMissingClasses();
    const stale = [...KNOWN_MISSING_CLASSES].filter((token) => !missing.has(token)).sort();
    expect(stale, `stale known missing classes: ${stale.join(', ')}`).toEqual([]);
  });

  it('documents each missing class and its replacement in the research note', () => {
    const doc = fs.readFileSync(RESEARCH_DOC, 'utf8');
    for (const token of KNOWN_MISSING_CLASSES) {
      expect(doc, `missing class not documented: ${token}`).toContain(token);
    }
    expect(doc).toContain('截图 #11');
    expect(doc).toContain('截图 #12');
    expect(doc).toContain('R9-B-07');
  });

  it('registers the subsystem doc and keeps required sections', () => {
    const doc = fs.readFileSync(SUBSYSTEM_DOC, 'utf8');
    expect(doc).toContain('# S56');
    expect(doc).toContain('docs/research/56-conversation-css.md');
    expect(doc).toContain('tests/conversation-css.test.ts');
    expect(doc).toContain('R9-B-07');
  });
});

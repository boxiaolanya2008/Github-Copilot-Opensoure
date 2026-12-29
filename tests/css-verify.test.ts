import { describe, expect, it } from 'vitest';
import {
  CSS_RENAME_MAP,
  canonicalStylesheetName,
  legacyStylesheetName,
  mergeConsecutiveLayerUtilities,
  normalizeCss,
  normalizeImportPath,
  parseArgs,
  parseImports,
} from '../tools/css-verify.mjs';

describe('CSS rename map', () => {
  it('maps all 22 hashed legacy stylesheets to readable domain names', () => {
    const entries = Object.entries(CSS_RENAME_MAP);
    expect(entries).toHaveLength(22);
    const canonical = entries.map(([, renamed]) => renamed);
    expect(new Set(canonical).size).toBe(22);
    for (const [legacy, renamed] of entries) {
      expect(legacy).toMatch(/^[A-Za-z0-9_-]+(-[A-Za-z0-9_-]{5,})?\.css$/);
      expect(renamed).toMatch(/^[a-z][a-z0-9-]*\.css$/);
      expect(renamed).not.toBe(legacy);
    }
  });

  it('canonicalizes legacy names, part files and already-renamed names', () => {
    expect(canonicalStylesheetName('App-qt0aIhk0.css')).toBe('app-base.css');
    expect(canonicalStylesheetName('./App-qt0aIhk0.part3.css')).toBe('app-base.part3.css');
    expect(canonicalStylesheetName('main-DsiH8pLb.part2.css')).toBe('github-theme.part2.css');
    expect(canonicalStylesheetName('composer-CoBxeWEg.css')).toBe('composer.css');
    expect(canonicalStylesheetName('app-base.css')).toBe('app-base.css');
    expect(canonicalStylesheetName('app-base.part1.css')).toBe('app-base.part1.css');
    expect(canonicalStylesheetName('index.css')).toBe('index.css');
  });

  it('recovers the legacy baseline name from a canonical name', () => {
    for (const [legacy, renamed] of Object.entries(CSS_RENAME_MAP)) {
      expect(legacyStylesheetName(renamed)).toBe(legacy);
      expect(canonicalStylesheetName(legacyStylesheetName(renamed))).toBe(renamed);
    }
    expect(legacyStylesheetName('index.css')).toBe('index.css');
  });
});

describe('normalizeCss', () => {
  it('drops comments and whitespace outside strings while preserving tokens', () => {
    const raw = '/*! license */\n.a , .b {\n  color : "a b\\"c";\n  margin : 0.5rem;\n}\n';
    const { text } = normalizeCss(raw);
    expect(text).toBe('.a,.b{color:"a b\\"c";margin:0.5rem;}');
  });

  it('keeps escapes and string content verbatim', () => {
    const { text } = normalizeCss(".\\!h-4 { content: \"\\f101\"; }");
    expect(text).toBe('.\\!h-4{content:"\\f101";}');
  });

  it('maps normalized offsets back to raw offsets', () => {
    const raw = '.a {\n  color: red;\n}';
    const { text, map } = normalizeCss(raw);
    expect(text).toContain('color:red;');
    const index = text.indexOf('red');
    expect(raw.slice(map[index], map[index] + 3)).toBe('red');
  });
});

describe('imports and manifest parsing', () => {
  it('parses quoted, unquoted and url() imports while ignoring commented ones', () => {
    const raw = [
      "/* @import './Commented.css'; */",
      "@import './a.css';",
      '@import "b.part1.css" screen;',
      '@import url(c.css);',
    ].join('\n');
    expect(parseImports(raw).map((entry) => entry.path)).toEqual(['./a.css', 'b.part1.css', 'c.css']);
  });

  it('normalizes leading ./ from import paths', () => {
    expect(normalizeImportPath('./composer.css')).toBe('composer.css');
    expect(normalizeImportPath('composer.css')).toBe('composer.css');
  });

  it('parses CLI flags', () => {
    expect(parseArgs([])).toEqual({ list: false, json: false, help: false });
    expect(parseArgs(['--list'])).toEqual({ list: true, json: false, help: false });
    expect(parseArgs(['--json', '--list', '--help'])).toEqual({ list: true, json: true, help: true });
  });
});

describe('mergeConsecutiveLayerUtilities', () => {
  const segments = [{ file: 'a.part1.css' }, { file: 'a.part2.css' }];

  it('merges adjacent @layer utilities blocks back into one', () => {
    const combined = {
      text: normalizeCss('@layer utilities{.a{color:red}}@layer utilities{.b{color:blue}}.tail{}').text,
      segments,
    };
    const merged = mergeConsecutiveLayerUtilities(combined);
    expect(merged.text).toBe('@layerutilities{.a{color:red}.b{color:blue}}.tail{}');
    expect(merged.originMap).toBeInstanceOf(Int32Array);
  });

  it('leaves non-adjacent blocks untouched', () => {
    const combined = {
      text: normalizeCss('@layer utilities{.a{}}/*x*/.x{}@layer utilities{.b{}}').text,
      segments,
    };
    expect(mergeConsecutiveLayerUtilities(combined)).toBe(combined);
  });
});

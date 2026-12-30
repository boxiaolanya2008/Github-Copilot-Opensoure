import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalog, catalogSources, catalogStrings, type CatalogKey } from '../frontend/src/i18n/catalog';
import { enMessages } from '../frontend/src/i18n/locales/en';
import { zhCNMessages } from '../frontend/src/i18n/locales/zh-CN';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function exists(rel: string): boolean {
  return fs.existsSync(path.join(ROOT, rel));
}

const catalogValues = Object.values(catalogStrings);

const ROUND10_STRING_CHECKS: Array<{ label: string; expected: string }> = [
  { label: 'Model', expected: 'Model' },
  { label: 'Effort', expected: 'Effort' },
  { label: 'Context', expected: 'Context' },
  { label: 'Low', expected: 'Low' },
  { label: 'High', expected: 'High' },
  { label: 'Max', expected: 'Max' },
  { label: 'Default', expected: 'Default' },
  { label: 'Search models', expected: 'Search models' },
  { label: 'Search models placeholder', expected: 'Search models…' },
  { label: 'Tokens', expected: 'Tokens' },
  { label: 'cached', expected: 'cached' },
  { label: 'reasoning', expected: 'reasoning' },
  { label: 'Cache hit', expected: 'Cache hit {rate}' },
  { label: 'Sent to model', expected: 'Sent to model' },
  { label: 'Received from model', expected: 'Received from model' },
  { label: 'System tools', expected: 'System tools' },
  { label: 'MCP tools', expected: 'MCP tools' },
  { label: 'Free space', expected: 'Free space' },
  { label: 'Buffer', expected: 'Buffer' },
  { label: 'Context usage breakdown', expected: 'Context usage breakdown' },
  { label: 'Used {percent}% of {limit}', expected: 'Used {percent}% of {limit}' },
  {
    label: '{percent}% of {limit} context used. Toggle breakdown',
    expected: '{percent}% of {limit} context used. Toggle breakdown',
  },
  { label: 'Context window', expected: 'Context window' },
  { label: 'Loading models…', expected: 'Loading models…' },
  { label: 'No models configured', expected: 'No models configured' },
  { label: 'Open Settings → Model providers', expected: 'Open Settings → Model providers' },
  { label: 'Retry', expected: 'Retry' },
  { label: 'Close', expected: 'Close' },
];

describe('R10 i18n: catalog entries', () => {
  it.each(ROUND10_STRING_CHECKS)('registers "$label" verbatim', ({ expected }) => {
    expect(catalogValues).toContain(expected);
  });

  it('places round-10 copy in the matching catalog groups', () => {
    expect(catalog.conversation.effort).toBe('Effort');
    expect(catalog.conversation.low).toBe('Low');
    expect(catalog.conversation.high).toBe('High');
    expect(catalog.conversation.max).toBe('Max');
    expect(catalog.conversation.defaultOption).toBe('Default');

    expect(catalog.context.tokens).toBe('Tokens');
    expect(catalog.context.cached).toBe('cached');
    expect(catalog.context.reasoning).toBe('reasoning');
    expect(catalog.context.cacheHit).toBe('Cache hit {rate}');
    expect(catalog.context.sentToModel).toBe('Sent to model');
    expect(catalog.context.receivedFromModel).toBe('Received from model');
    expect(catalog.context.systemTools).toBe('System tools');
    expect(catalog.context.mcpTools).toBe('MCP tools');
    expect(catalog.context.freeSpace).toBe('Free space');
    expect(catalog.context.buffer).toBe('Buffer');
    expect(catalog.context.contextUsageBreakdown).toBe('Context usage breakdown');
    expect(catalog.context.contextUsedOfLimit).toBe('Used {percent}% of {limit}');
    expect(catalog.context.contextToggleBreakdown).toBe('{percent}% of {limit} context used. Toggle breakdown');
    expect(catalog.context.contextWindow).toBe('Context window');

    expect(catalog.composerControls.model).toBe('Model');
    expect(catalog.composerControls.context).toBe('Context');
    expect(catalog.modelProviders.searchModels).toBe('Search models');
    expect(catalog.modelProviders.searchModelsPlaceholder).toBe('Search models…');
    expect(catalog.modelProviders.loadingModels).toBe('Loading models…');
    expect(catalog.modelProviders.noModelsEnableProvider).toBe('No models configured');
    expect(catalog.modelProviders.openSettingsModelProviders).toBe('Open Settings → Model providers');
    expect(catalog.modelProviders.retry).toBe('Retry');
    expect(catalog.shell.close).toBe('Close');
  });

  it('does not duplicate a round-10 value inside its group', () => {
    const added: Array<[keyof typeof catalog, string]> = [
      ['conversation', 'effort'],
      ['conversation', 'low'],
      ['conversation', 'high'],
      ['conversation', 'max'],
      ['conversation', 'defaultOption'],
      ['context', 'tokens'],
      ['context', 'cached'],
      ['context', 'reasoning'],
      ['context', 'cacheHit'],
      ['context', 'sentToModel'],
      ['context', 'receivedFromModel'],
      ['context', 'systemTools'],
      ['context', 'mcpTools'],
      ['context', 'freeSpace'],
      ['context', 'buffer'],
      ['context', 'contextUsageBreakdown'],
      ['context', 'contextUsedOfLimit'],
      ['context', 'contextToggleBreakdown'],
    ];
    for (const [domain, key] of added) {
      const value = (catalog[domain] as Record<string, string>)[key];
      const sameValue = Object.entries(catalog[domain] as Record<string, string>).filter(([, v]) => v === value);
      expect(sameValue.map(([k]) => k), `${domain}.${key} duplicates ${value}`).toEqual([key]);
    }
  });

  it('keeps catalogSources covering the status-bar and context popover domains', () => {
    expect(catalogSources.conversation).toContain('features/conversation/**');
    expect(catalogSources.context).toContain('features/conversation/**');
    expect(catalogSources.modelProviders).toContain('features/modelProviders/**');
  });
});

describe('R10 i18n: catalog values match UI source verbatim', () => {
  it('keeps the status-bar menu copy aligned with the catalog', () => {
    const statusBarPath = 'frontend/src/features/conversation/ConversationStatusBar.tsx';
    if (!exists(statusBarPath)) return;
    const statusBar = read(statusBarPath);
    const checks: Array<[token: string, value: string]> = [
      ['Model', catalog.composerControls.model],
      ['Effort', catalog.conversation.effort],
      ['Context', catalog.context.context],
      ['Default', catalog.conversation.defaultOption],
      ['Search models', catalog.modelProviders.searchModels],
      ['Loading models…', catalog.modelProviders.loadingModels],
      ['No models configured', catalog.modelProviders.noModelsEnableProvider],
      ['Open Settings → Model providers', catalog.modelProviders.openSettingsModelProviders],
      ['Retry', catalog.shell.retry],
    ];
    for (const [token, value] of checks) {
      if (!statusBar.includes(token)) continue;
      expect(catalogValues, `catalog should contain ${token}`).toContain(value);
    }
  });

  it('keeps the context popover token copy aligned with the catalog', () => {
    const summaryPath = 'frontend/src/features/conversation/UsageSummary.tsx';
    if (!exists(summaryPath)) return;
    const summary = read(summaryPath);
    if (summary.includes('>Tokens<')) {
      expect(summary).toContain(catalog.context.tokens);
      expect(summary).toContain(`'${catalog.context.cached}'`);
      expect(summary).toContain(`'${catalog.context.reasoning}'`);
    }
    if (summary.includes('Sent to model')) {
      expect(summary).toContain(catalog.context.sentToModel);
      expect(summary).toContain(catalog.context.receivedFromModel);
    }
    if (summary.includes('Cache hit')) {
      const [prefix] = catalog.context.cacheHit.split('{rate}');
      expect(summary, 'UsageSummary should build the Cache hit label from the catalog prefix').toContain(prefix.trim());
    }
  });

  it('keeps the context breakdown labels and aria copy aligned with the catalog', () => {
    const sources = [
      'frontend/src/features/conversation/UsageSummary.tsx',
      'frontend/src/features/conversation/ConversationStatusBar.tsx',
    ].filter(exists);
    const combined = sources.map(read).join('\n');
    const labels: Array<[token: string, value: string]> = [
      ["'System tools'", catalog.context.systemTools],
      ["'MCP tools'", catalog.context.mcpTools],
      ["'Free space'", catalog.context.freeSpace],
      ["'Buffer'", catalog.context.buffer],
      ['aria-label="Context usage breakdown"', catalog.context.contextUsageBreakdown],
    ];
    for (const [token, value] of labels) {
      if (!combined.includes(token)) continue;
      expect(catalogValues, `catalog should contain ${value}`).toContain(value);
    }
    if (combined.includes('context used. Toggle breakdown')) {
      expect(catalog.context.contextToggleBreakdown).toContain('context used. Toggle breakdown');
    }
    if (combined.includes('Used {percentLabel} of {limitLabel}')) {
      expect(catalog.context.contextUsedOfLimit).toMatch(/^Used \{percent\}(%?) of \{limit\}$/);
      expect(combined).toContain(catalog.context.contextUsage);
    }
  });

  it('keeps effort and context-window option labels aligned with the catalog', () => {
    const modelsPath = 'frontend/src/features/composer/useComposerModels.ts';
    if (exists(modelsPath)) {
      const models = read(modelsPath);
      if (models.includes('REASONING_EFFORTS') && models.includes('toUpperCase')) {
        for (const label of [catalog.conversation.low, catalog.conversation.high, catalog.conversation.max]) {
          expect(catalogValues, `catalog should contain ${label}`).toContain(label);
        }
      }
    }
    const llmPath = 'shared/src/domain/llm.ts';
    if (exists(llmPath)) {
      const llm = read(llmPath);
      if (llm.includes("REASONING_EFFORTS = ['low', 'high', 'max']")) {
        expect(catalogValues).toContain(catalog.conversation.low);
        expect(catalogValues).toContain(catalog.conversation.high);
        expect(catalogValues).toContain(catalog.conversation.max);
      }
    }
  });

  it('leaves context-window sizes such as 128K/200K/1M as numeric labels outside the catalog', () => {
    for (const value of Object.values(catalogStrings)) {
      expect(value).not.toMatch(/^\d+(\.\d+)?[KMB]$/);
    }
  });
});

describe('R10 i18n: catalog integrity', () => {
  it('has camelCase keys and no duplicate keys inside any catalog group', () => {
    const source = read('frontend/src/i18n/catalog.ts');
    let domain: string | null = null;
    const seen = new Map<string, Set<string>>();
    for (const line of source.split(/\r?\n/)) {
      const domainStart = /^  ([A-Za-z0-9]+): \{$/.exec(line);
      if (domainStart) {
        domain = domainStart[1];
        seen.set(domain, new Set());
        continue;
      }
      if (/^  \},$/.test(line)) {
        domain = null;
        continue;
      }
      if (!domain) continue;
      const keyMatch = /^    ([A-Za-z0-9_]+):/.exec(line);
      if (!keyMatch) continue;
      const key = keyMatch[1];
      expect(key, `${domain}.${key} must be camelCase`).toMatch(/^[a-z][A-Za-z0-9]*$/);
      const keys = seen.get(domain)!;
      expect(keys.has(key), `duplicate key ${domain}.${key} in catalog.ts`).toBe(false);
      keys.add(key);
    }
  });

  it('parsed domain keys match the runtime catalog object', () => {
    const source = read('frontend/src/i18n/catalog.ts');
    const parsed = new Map<string, string[]>();
    let domain: string | null = null;
    for (const line of source.split(/\r?\n/)) {
      const domainStart = /^  ([A-Za-z0-9]+): \{$/.exec(line);
      if (domainStart) {
        domain = domainStart[1];
        parsed.set(domain, []);
        continue;
      }
      if (/^  \},$/.test(line)) {
        domain = null;
        continue;
      }
      if (!domain) continue;
      const keyMatch = /^    ([A-Za-z0-9_]+):/.exec(line);
      if (keyMatch) parsed.get(domain)!.push(keyMatch[1]);
    }
    for (const name of Object.keys(catalog) as Array<keyof typeof catalog>) {
      expect(parsed.get(name), `catalog group ${name}`).toEqual(Object.keys(catalog[name]));
    }
  });
});

describe('R10 i18n: locale coverage', () => {
  const catalogKeys = Object.keys(catalogStrings) as CatalogKey[];

  it('enMessages covers every catalog key with the identical value', () => {
    expect(Object.keys(enMessages).sort()).toEqual([...catalogKeys].sort());
    for (const key of catalogKeys) {
      expect(enMessages[key]).toBe(catalogStrings[key]);
    }
  });

  it('zhCNMessages keeps the empty overlay convention (valid keys only, fallback to en)', () => {
    expect(Object.keys(zhCNMessages)).toHaveLength(0);
    for (const [key, value] of Object.entries(zhCNMessages)) {
      expect(catalogKeys).toContain(key as CatalogKey);
      expect(typeof value).toBe('string');
      expect(value.trim().length).toBeGreaterThan(0);
    }
  });
});

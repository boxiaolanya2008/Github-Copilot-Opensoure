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

const ROUND12_STRING_CHECKS: Array<{ label: string; expected: string }> = [
  { label: 'Tool permissions', expected: 'Tool permissions' },
  { label: 'Approve all', expected: 'Approve all' },
  { label: 'Ask every time', expected: 'Ask every time' },
  { label: 'Assisted', expected: 'Assisted' },
  { label: 'Step-by-step collaboration', expected: 'Step-by-step collaboration' },
  { label: 'Plan first, execute when ready', expected: 'Plan first, execute when ready' },
  { label: 'End-to-end execution without interruption', expected: 'End-to-end execution without interruption' },
  { label: 'Mode', expected: 'Mode' },
  { label: 'Mode: {mode}', expected: 'Mode: {mode}' },
  { label: 'Model', expected: 'Model' },
  { label: 'Effort', expected: 'Effort' },
  { label: 'Context', expected: 'Context' },
  { label: 'Default', expected: 'Default' },
  { label: 'Low', expected: 'Low' },
  { label: 'High', expected: 'High' },
  { label: 'Max', expected: 'Max' },
  { label: 'Search models', expected: 'Search models' },
  { label: 'Loading models…', expected: 'Loading models…' },
  { label: 'No models configured', expected: 'No models configured' },
  { label: 'Open Settings → Model providers', expected: 'Open Settings → Model providers' },
  { label: 'Retry', expected: 'Retry' },
  { label: 'Close', expected: 'Close' },
];

describe('R12 i18n: catalog entries', () => {
  it.each(ROUND12_STRING_CHECKS)('registers "$label" verbatim', ({ expected }) => {
    expect(catalogValues).toContain(expected);
  });

  it('places round-12 status-bar and mode-menu copy in the matching catalog groups', () => {
    expect(catalog.mode.interactive).toBe('Interactive');
    expect(catalog.mode.plan).toBe('Plan');
    expect(catalog.mode.autopilot).toBe('Autopilot');
    expect(catalog.mode.interactiveDescription).toBe('Step-by-step collaboration');
    expect(catalog.mode.planDescription).toBe('Plan first, execute when ready');
    expect(catalog.mode.autopilotDescription).toBe('End-to-end execution without interruption');

    expect(catalog.composer.interactive).toBe('Interactive');
    expect(catalog.composer.plan).toBe('Plan');
    expect(catalog.composer.autopilot).toBe('Autopilot');
    expect(catalog.composer.interactiveDescription).toBe('Step-by-step collaboration');
    expect(catalog.composer.planDescription).toBe('Plan first, execute when ready');
    expect(catalog.composer.autopilotDescription).toBe('End-to-end execution without interruption');
    expect(catalog.composer.approveAll).toBe('Approve all');
    expect(catalog.composer.toolPermissions).toBe('Tool permissions');

    expect(catalog.settings.toolPermissions).toBe('Tool permissions');
    expect(catalog.settings.toolPermissionsDescription).toBe('Choose when new local sessions ask before running tools.');
    expect(catalog.settings.askEveryTime).toBe('Ask every time');
    expect(catalog.settings.assisted).toBe('Assisted');

    expect(catalog.composerControls.mode).toBe('Mode');
    expect(catalog.composerControls.model).toBe('Model');
    expect(catalog.composerControls.context).toBe('Context');
    expect(catalog.composerControls.modeAriaLabel).toBe('Mode: {mode}');

    expect(catalog.conversation.effort).toBe('Effort');
    expect(catalog.conversation.low).toBe('Low');
    expect(catalog.conversation.high).toBe('High');
    expect(catalog.conversation.max).toBe('Max');
    expect(catalog.conversation.defaultOption).toBe('Default');

    expect(catalog.modelProviders.searchModels).toBe('Search models');
    expect(catalog.modelProviders.loadingModels).toBe('Loading models…');
    expect(catalog.modelProviders.noModelsEnableProvider).toBe('No models configured');
    expect(catalog.modelProviders.openSettingsModelProviders).toBe('Open Settings → Model providers');
    expect(catalog.modelProviders.retry).toBe('Retry');
    expect(catalog.shell.close).toBe('Close');
  });

  it('does not duplicate the round-12 added values inside their groups', () => {
    const added: Array<[keyof typeof catalog, string]> = [
      ['settings', 'askEveryTime'],
      ['settings', 'assisted'],
      ['composerControls', 'modeAriaLabel'],
    ];
    for (const [domain, key] of added) {
      const group = catalog[domain] as Record<string, string>;
      const value = group[key];
      const sameValue = Object.entries(group).filter(([, v]) => v === value);
      expect(sameValue.map(([k]) => k), `${domain}.${key} duplicates ${value}`).toEqual([key]);
    }
  });

  it('keeps catalogSources covering the status-bar, mode-menu and settings domains', () => {
    expect(catalogSources.conversation).toContain('features/conversation/**');
    expect(catalogSources.composerControls).toContain('features/composer/**');
    expect(catalogSources.mode).toContain('features/composer/**');
    expect(catalogSources.settings).toContain('features/settings/**');
  });
});

describe('R12 i18n: catalog values match UI source verbatim', () => {
  it('keeps mode labels, descriptions and the Mode title aligned with composerStrings', () => {
    const stringsPath = 'frontend/src/features/composer/composerStrings.ts';
    if (!exists(stringsPath)) return;
    const source = read(stringsPath);
    const checks: Array<[token: string, value: string]> = [
      ["interactive: 'Interactive'", catalog.composer.interactive],
      ["plan: 'Plan'", catalog.composer.plan],
      ["autopilot: 'Autopilot'", catalog.composer.autopilot],
      ["interactive: 'Step-by-step collaboration'", catalog.composer.interactiveDescription],
      ["plan: 'Plan first, execute when ready'", catalog.composer.planDescription],
      ["autopilot: 'End-to-end execution without interruption'", catalog.composer.autopilotDescription],
      ["MODE_MENU_TITLE = 'Mode'", catalog.composerControls.mode],
      ["TOOL_PERMISSIONS_LABEL = 'Tool permissions'", catalog.composer.toolPermissions],
      ["APPROVE_ALL_LABEL = 'Approve all'", catalog.composer.approveAll],
    ];
    for (const [token, value] of checks) {
      if (!source.includes(token)) continue;
      expect(catalogValues, `catalog should contain ${value}`).toContain(value);
    }
    if (source.includes('`Mode: ${MODE_LABELS[mode]}`')) {
      const [prefix] = catalog.composerControls.modeAriaLabel.split('{mode}');
      expect(prefix).toBe('Mode: ');
      expect(source).toContain(prefix);
    }
  });

  it('keeps the status-bar menu copy aligned with the catalog', () => {
    const statusBarPath = 'frontend/src/features/conversation/ConversationStatusBar.tsx';
    if (!exists(statusBarPath)) return;
    const statusBar = read(statusBarPath);
    const checks: Array<[token: string, value: string]> = [
      ['Model', catalog.composerControls.model],
      ['Effort', catalog.conversation.effort],
      ['Context', catalog.composerControls.context],
      ['Default', catalog.conversation.defaultOption],
      ['Search models', catalog.modelProviders.searchModels],
      ['Loading models…', catalog.modelProviders.loadingModels],
      ['No models configured', catalog.modelProviders.noModelsEnableProvider],
      ['Open Settings → Model providers', catalog.modelProviders.openSettingsModelProviders],
      ['Retry', catalog.shell.retry],
      ['Stop (Esc)', catalog.conversation.stopEscTitle],
    ];
    for (const [token, value] of checks) {
      if (!statusBar.includes(token)) continue;
      expect(catalogValues, `catalog should contain ${token}`).toContain(value);
    }
  });

  it('keeps the mode menu component copy aligned with the catalog', () => {
    const menuPath = 'frontend/src/features/composer/ComposerModeMenu.tsx';
    if (!exists(menuPath)) return;
    const menu = read(menuPath);
    if (menu.includes('MODE_DESCRIPTIONS')) {
      expect(catalogValues).toContain(catalog.composer.interactiveDescription);
      expect(catalogValues).toContain(catalog.composer.planDescription);
      expect(catalogValues).toContain(catalog.composer.autopilotDescription);
    }
    if (menu.includes('MODE_MENU_TITLE')) {
      expect(catalogValues).toContain(catalog.composerControls.mode);
    }
    if (menu.includes('modeAriaLabel')) {
      const [prefix] = catalog.composerControls.modeAriaLabel.split('{mode}');
      expect(prefix).toBe('Mode: ');
    }
  });

  it('keeps the Tool permissions segmented control copy aligned with the catalog', () => {
    const settingsPath = 'frontend/src/features/settings/views/SessionsSettingsView.tsx';
    if (!exists(settingsPath)) return;
    const settings = read(settingsPath);
    const checks: Array<[token: string, value: string]> = [
      ["label: 'Ask every time'", catalog.settings.askEveryTime],
      ["label: 'Assisted'", catalog.settings.assisted],
      ["label: 'Approve all'", catalog.composer.approveAll],
      ['title="Tool permissions"', catalog.settings.toolPermissions],
    ];
    for (const [token, value] of checks) {
      if (!settings.includes(token)) continue;
      expect(catalogValues, `catalog should contain ${value}`).toContain(value);
    }
  });
});

describe('R12 i18n: catalog integrity', () => {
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

describe('R12 i18n: locale coverage', () => {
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

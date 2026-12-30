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

const A_STRING_CHECKS: Array<{ label: string; expected: string }> = [
  { label: 'Sign in with GitHub', expected: 'Sign in with GitHub' },
  { label: 'Sign in with device code', expected: 'Sign in with device code' },
  { label: 'Other sign-in options', expected: 'Other sign-in options' },
  { label: 'Browser sign-in', expected: 'Browser sign-in' },
  { label: 'Enterprise', expected: 'Enterprise' },
  { label: 'Device code sign-in', expected: 'Device code sign-in' },
  { label: 'Device code sign-in steps', expected: 'Device code sign-in steps' },
  { label: 'Sign in with GitHub in browser', expected: 'Sign in with GitHub in browser' },
  { label: 'Use device code instead', expected: 'Use device code instead' },
  { label: 'Copy code', expected: 'Copy code' },
  { label: 'Open GitHub', expected: 'Open GitHub' },
  { label: 'Authorize', expected: 'Authorize' },
  {
    label: 'redirect_uri rejected message',
    expected:
      'GitHub rejected the redirect URI for this app. Register the callback URL in your GitHub OAuth App settings, or use device code instead.',
  },
  { label: 'Cloud sign-in', expected: 'Cloud sign-in' },
  {
    label: 'sign-in code expired while unreachable',
    expected:
      "Your sign-in code expired while {host} couldn't be reached. Check your connection or VPN, then get a new code.",
  },
  { label: 'sign-in code expired', expected: 'Your sign-in code expired. Get a new code to keep going.' },
  {
    label: 'sign-in start unreachable',
    expected: "Couldn't reach {host} to start sign-in. Check your connection or VPN, then try again.",
  },
  { label: 'sign-in start unavailable', expected: "{host} couldn't start sign-in right now. Try again in a moment." },
  { label: 'sign-in refused', expected: '{host} refused sign-in: {description}' },
  {
    label: 'sign-in refused status',
    expected: '{host} refused sign-in ({status}). Check the address and try again.',
  },
  { label: 'sign-in did not finish', expected: "{host} didn't finish sign-in. Get a new code and try again." },
  { label: 'Search models…', expected: 'Search models…' },
  { label: 'Search models', expected: 'Search models' },
  { label: 'Browse catalog', expected: 'Browse catalog' },
  { label: 'Select all', expected: 'Select all' },
  { label: 'Clear all', expected: 'Clear all' },
  { label: 'No models match the filter.', expected: 'No models match the filter.' },
  { label: 'Add selected models', expected: 'Add selected models' },
  { label: '{selected} of {total} selected', expected: '{selected} of {total} selected' },
  { label: 'Open Settings → Model providers', expected: 'Open Settings → Model providers' },
  { label: 'No models configured', expected: 'No models configured' },
  { label: 'Loading models…', expected: 'Loading models…' },
  { label: 'Auto', expected: 'Auto' },
  { label: 'Show context usage', expected: 'Show context usage' },
  { label: 'Context usage unavailable', expected: 'Context usage unavailable' },
  { label: 'Loading context usage…', expected: 'Loading context usage…' },
  { label: 'Context usage', expected: 'Context usage' },
  { label: '{percent}% context used. Show context usage', expected: '{percent}% context used. Show context usage' },
  { label: 'Fetched {count} model.', expected: 'Fetched {count} model.' },
  { label: 'Fetched {count} models.', expected: 'Fetched {count} models.' },
  { label: 'Model: {model}', expected: 'Model: {model}' },
  { label: 'Stop (Esc)', expected: 'Stop (Esc)' },
  { label: 'Elapsed {elapsed}', expected: 'Elapsed {elapsed}' },
];

describe('R9-A i18n: catalog entries', () => {
  it.each(A_STRING_CHECKS)('registers "$label" verbatim', ({ expected }) => {
    expect(catalogValues).toContain(expected);
  });

  it('places A-domain copy in the matching catalog groups', () => {
    expect(catalog.auth.signInWithGitHub).toBe('Sign in with GitHub');
    expect(catalog.auth.signInWithDeviceCode).toBe('Sign in with device code');
    expect(catalog.auth.otherSignInOptions).toBe('Other sign-in options');
    expect(catalog.auth.openGitHub).toBe('Open GitHub');
    expect(catalog.auth.deviceCodeSignInSteps).toBe('Device code sign-in steps');
    expect(catalog.auth.cloudSignIn).toBe('Cloud sign-in');
    expect(catalog.auth.signInCodeExpired).toBe('Your sign-in code expired. Get a new code to keep going.');
    expect(catalog.auth.signInRefused).toBe('{host} refused sign-in: {description}');
    expect(catalog.auth.redirectUriRejected).toContain('GitHub rejected the redirect URI');
    expect(catalog.auth.copyCode).toBe('Copy code');
    expect(catalog.auth.authorize).toBe('Authorize');
    expect(catalog.signIn.signInWithGitHubInBrowser).toBe('Sign in with GitHub in browser');
    expect(catalog.signIn.useDeviceCodeInstead).toBe('Use device code instead');

    expect(catalog.modelProviders.browseCatalog).toBe('Browse catalog');
    expect(catalog.modelProviders.searchModels).toBe('Search models');
    expect(catalog.modelProviders.searchModelsPlaceholder).toBe('Search models…');
    expect(catalog.modelProviders.selectAll).toBe('Select all');
    expect(catalog.modelProviders.clearAll).toBe('Clear all');
    expect(catalog.modelProviders.noModelsMatchFilter).toBe('No models match the filter.');
    expect(catalog.modelProviders.addSelectedModels).toBe('Add selected models');
    expect(catalog.modelProviders.openSettingsModelProviders).toBe('Open Settings → Model providers');
    expect(catalog.modelProviders.noModelsEnableProvider).toBe('No models configured');
    expect(catalog.modelProviders.loadingModels).toBe('Loading models…');
    expect(catalog.modelProviders.auto).toBe('Auto');
    expect(catalog.modelProviders.selectedModelsCount).toBe('{selected} of {total} selected');
    expect(catalog.modelProviders.fetchedModel).toBe('Fetched {count} model.');
    expect(catalog.modelProviders.fetchedModels).toBe('Fetched {count} models.');

    expect(catalog.context.auto).toBe('Auto');
    expect(catalog.context.showContextUsage).toBe('Show context usage');
    expect(catalog.context.usageUnavailable).toBe('Context usage unavailable');
    expect(catalog.context.contextUsage).toBe('Context usage');
    expect(catalog.context.contextUsedPercent).toBe('{percent}% context used. Show context usage');

    expect(catalog.composerControls.model).toBe('Model');
    expect(catalog.composerControls.modelAriaLabel).toBe('Model: {model}');
    expect(catalog.conversation.stopEscTitle).toBe('Stop (Esc)');
    expect(catalog.conversation.elapsedTitle).toBe('Elapsed {elapsed}');
  });
});

describe('R9-A i18n: catalog values match UI source verbatim', () => {
  it('keeps existing auth and model-provider copy in sync with the catalog', () => {
    const signInPage = read('frontend/src/pages/SignInPage.tsx');
    expect(signInPage).toContain('Other sign-in options');
    expect(catalog.auth.otherSignInOptions).toBe('Other sign-in options');

    const browserLogin = read('frontend/src/features/auth/GitHubBrowserLogin.tsx');
    expect(browserLogin).toContain('Sign in with GitHub in browser');
    expect(catalog.signIn.signInWithGitHubInBrowser).toBe('Sign in with GitHub in browser');

    const providers = read('frontend/src/features/modelProviders/index.tsx');
    for (const token of ['Loading models…', 'No models configured', 'Display name', 'Add model provider']) {
      expect(providers, `modelProviders/index.tsx should contain ${token}`).toContain(token);
      expect(catalogValues, `catalog should contain ${token}`).toContain(token);
    }
  });

  it('keeps the status-bar and open-settings copy discoverable', () => {
    const statusBar = read('frontend/src/features/conversation/ConversationStatusBar.tsx');
    for (const token of ['Stop', 'Retry', 'Idle']) {
      expect(statusBar).toContain(token);
      expect(catalogValues).toContain(token);
    }
    const openSettingsSources = [
      'frontend/src/pages/ChatDetailPage.tsx',
      'frontend/src/features/conversation/ConversationStatusBar.tsx',
    ].filter(exists);
    const combined = openSettingsSources.map(read).join('\n');
    expect(combined).toContain('Open Settings → Model providers');
    expect(catalogValues).toContain('Open Settings → Model providers');
  });

  it('stays aligned with the round-9 source once the auth and catalog dialog files land', () => {
    const redirectFiles = [
      'frontend/src/features/auth/GitHubBrowserLogin.tsx',
      'frontend/src/pages/SignInPage.tsx',
    ].filter(exists);
    const combinedRedirect = redirectFiles.map(read).join('\n');
    if (combinedRedirect.includes('GitHub rejected the redirect URI')) {
      expect(combinedRedirect).toContain(catalog.auth.redirectUriRejected);
    }

    if (exists('frontend/src/features/modelProviders/ModelCatalogDialog.tsx')) {
      const dialog = read('frontend/src/features/modelProviders/ModelCatalogDialog.tsx');
      for (const key of [
        'browseCatalog',
        'searchModels',
        'searchModelsPlaceholder',
        'selectAll',
        'clearAll',
        'noModelsMatchFilter',
        'addSelectedModels',
      ] as const) {
        const value = catalog.modelProviders[key];
        if (value.includes('{')) continue;
        expect(dialog, `ModelCatalogDialog should contain ${value}`).toContain(value);
      }
    }

    const pollingPath = 'frontend/src/features/auth/useDeviceLoginPolling.ts';
    if (exists(pollingPath)) {
      const polling = read(pollingPath);
      if (polling.includes('describeDeviceLoginError')) {
        for (const fragment of [
          "couldn't be reached. Check your connection or VPN, then get a new code.",
          'Your sign-in code expired. Get a new code to keep going.',
          "to start sign-in. Check your connection or VPN, then try again.",
          "couldn't start sign-in right now. Try again in a moment.",
          'refused sign-in: ',
          'refused sign-in (${status}). Check the address and try again.',
          "didn't finish sign-in. Get a new code and try again.",
        ]) {
          expect(polling, `useDeviceLoginPolling should contain ${fragment}`).toContain(fragment);
        }
      }
    }

    if (exists('frontend/src/features/auth/AccountDeviceCodeView.tsx')) {
      const deviceView = read('frontend/src/features/auth/AccountDeviceCodeView.tsx');
      if (deviceView.includes('Device code sign-in steps')) {
        for (const value of [
          catalog.auth.copyCode,
          catalog.auth.openGitHub,
          catalog.auth.authorize,
          catalog.auth.deviceCodeSignInSteps,
        ]) {
          expect(deviceView, `AccountDeviceCodeView should contain ${value}`).toContain(value);
        }
      }
    }

    const modelsPath = 'frontend/src/features/composer/useComposerModels.ts';
    if (exists(modelsPath)) {
      const models = read(modelsPath);
      if (models.includes('describeModelLabel')) {
        for (const key of ['loadingModels', 'noModelsEnableProvider', 'auto'] as const) {
          expect(models, `useComposerModels should contain ${catalog.modelProviders[key]}`).toContain(
            catalog.modelProviders[key],
          );
        }
      }
    }
  });
});

describe('R9-A i18n: catalog integrity', () => {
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

  it('does not repeat a round-9 value twice within the same group', () => {
    const added: Array<[keyof typeof catalog, string]> = [
      ['auth', 'signInWithGitHub'],
      ['auth', 'signInWithDeviceCode'],
      ['auth', 'otherSignInOptions'],
      ['auth', 'browserSignIn'],
      ['auth', 'enterprise'],
      ['auth', 'deviceCodeSignIn'],
      ['auth', 'deviceCodeSignInSteps'],
      ['auth', 'openGitHub'],
      ['auth', 'cloudSignIn'],
      ['auth', 'redirectUriRejected'],
      ['auth', 'signInCodeExpiredUnreachable'],
      ['auth', 'signInCodeExpired'],
      ['auth', 'signInStartUnreachable'],
      ['auth', 'signInStartUnavailable'],
      ['auth', 'signInRefused'],
      ['auth', 'signInRefusedStatus'],
      ['auth', 'signInDidntFinish'],
      ['modelProviders', 'browseCatalog'],
      ['modelProviders', 'searchModels'],
      ['modelProviders', 'searchModelsPlaceholder'],
      ['modelProviders', 'selectAll'],
      ['modelProviders', 'clearAll'],
      ['modelProviders', 'noModelsMatchFilter'],
      ['modelProviders', 'addSelectedModels'],
      ['modelProviders', 'selectedModelsCount'],
      ['modelProviders', 'openSettingsModelProviders'],
      ['modelProviders', 'auto'],
      ['context', 'auto'],
      ['context', 'contextUsage'],
      ['context', 'usageUnavailable'],
      ['context', 'loadingUsage'],
      ['context', 'contextUsedPercent'],
      ['modelProviders', 'fetchedModel'],
      ['modelProviders', 'fetchedModels'],
      ['conversation', 'stopEscTitle'],
      ['conversation', 'elapsedTitle'],
      ['composerControls', 'modelAriaLabel'],
    ];
    for (const [domain, key] of added) {
      const value = (catalog[domain] as Record<string, string>)[key];
      const sameValue = Object.entries(catalog[domain] as Record<string, string>).filter(([, v]) => v === value);
      expect(sameValue.map(([k]) => k), `${domain}.${key} duplicates ${value}`).toEqual([key]);
    }
  });

  it('keeps catalogSources covering the round-9 domains', () => {
    expect(catalogSources.auth).toContain('features/auth/**');
    expect(catalogSources.modelProviders).toContain('features/modelProviders/**');
    expect(catalogSources.context).toContain('features/conversation/**');
  });
});

describe('R9-A i18n: locale coverage', () => {
  const catalogKeys = Object.keys(catalogStrings) as CatalogKey[];

  it('enMessages covers every catalog key with the identical value', () => {
    expect(Object.keys(enMessages).sort()).toEqual([...catalogKeys].sort());
    for (const key of catalogKeys) {
      expect(enMessages[key]).toBe(catalogStrings[key]);
    }
  });

  it('zhCNMessages only overlays valid catalog keys (empty overlay falls back to en)', () => {
    for (const [key, value] of Object.entries(zhCNMessages)) {
      expect(catalogKeys).toContain(key as CatalogKey);
      expect(typeof value).toBe('string');
      expect(value.trim().length).toBeGreaterThan(0);
    }
  });
});

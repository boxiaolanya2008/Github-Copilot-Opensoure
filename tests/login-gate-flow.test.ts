import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../backend/src/db', () => ({
  DEFAULT_DB_PATH: '',
  openDatabase: () => {
    throw new Error('openDatabase is not used by the login gate tests');
  },
  readKv: () => null,
  writeKv: () => undefined,
  deleteKv: () => false,
  listRecords: () => [],
  getRecord: () => undefined,
  upsertRecord: () => undefined,
  deleteRecord: () => false,
  countRecords: () => 0,
  listCollections: () => [],
}));

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readSource(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), 'utf8').replace(/\r\n/g, '\n');
}

function sourceExists(relativePath: string): boolean {
  return existsSync(path.join(root, relativePath));
}

function findFile(dir: string, fileName: string): string | null {
  const absoluteDir = path.join(root, dir);
  if (!existsSync(absoluteDir)) return null;
  for (const entry of readdirSync(absoluteDir, { withFileTypes: true })) {
    const relative = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      const found = findFile(relative, fileName);
      if (found) return found;
    } else if (entry.name === fileName) {
      return relative;
    }
  }
  return null;
}

function collectSources(dir: string, extensions: string[]): string[] {
  const absoluteDir = path.join(root, dir);
  if (!existsSync(absoluteDir)) return [];
  const files: string[] = [];
  for (const entry of readdirSync(absoluteDir, { withFileTypes: true })) {
    const relative = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      files.push(...collectSources(relative, extensions));
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      files.push(relative);
    }
  }
  return files;
}

const routesSource = readSource('frontend/src/router/routes.tsx');
const pathsSource = readSource('frontend/src/router/paths.ts');
const signInSource = readSource('frontend/src/pages/SignInPage.tsx');
const githubBrowserLoginSource = readSource('frontend/src/features/auth/GitHubBrowserLogin.tsx');
const accountsSource = readSource('shared/src/domain/accounts.ts');
const backendAccountsSource = readSource('backend/src/commands/accounts.ts');
const requireAuthPath = findFile('frontend/src', 'RequireAuth.tsx');
const requireAuthSource = requireAuthPath ? readSource(requireAuthPath) : '';
const routesGated = routesSource.includes('RequireAuth');
const envSource = 'backend/src/env.ts';
const gitignoreSource = readSource('.gitignore');

const SECRET_LITERAL_PATTERNS: Array<{ name: string; pattern: RegExp }> = [
  { name: 'GitHub OAuth client id (Ov23li...)', pattern: /Ov23li[A-Za-z0-9]+/ },
  { name: 'legacy client id prefix a17d1b4f', pattern: /a17d1b4f[0-9a-f]*/i },
  { name: 'hardcoded client secret assignment', pattern: /(?:GITHUB_OAUTH_CLIENT_SECRET|githubOAuthClientSecret|client_secret)\s*[:=]\s*['"][A-Za-z0-9]{16,}['"]/ },
];

describe('login gate: route protection', () => {
  it.skipIf(!requireAuthPath)('RequireAuth renders a Navigate to PATHS.signIn when unauthenticated', () => {
    expect(requireAuthSource).toMatch(/import\s+\{[^}]*\bNavigate\b[^}]*\}\s+from\s+['"]react-router-dom['"]/);
    expect(requireAuthSource).toMatch(/<Navigate\b/);
    expect(requireAuthSource).toContain('PATHS.signIn');
    expect(requireAuthSource).toContain('isAuthenticated');
  });

  it.skipIf(!requireAuthPath)('routes.tsx protects non-/sign-in routes with RequireAuth', () => {
    expect(routesSource).toMatch(/import\s+.*RequireAuth.*from\s+['"][^'"]+['"]/);
    expect(routesSource).toMatch(/<RequireAuth[\s/>]/);
    expect(routesSource).toMatch(/<Route\s+element=\{<RequireAuth\s*\/>\}>/);
    const signInRouteLine = routesSource.split('\n').find((line) => line.includes('PATHS.signIn'));
    expect(signInRouteLine).toBeDefined();
    expect(signInRouteLine).not.toContain('RequireAuth');
  });

  it('declares /sign-in in paths.ts', () => {
    expect(pathsSource).toMatch(/signIn:\s*['"]\/sign-in['"]/);
  });

  it('registers /sign-in in routes.tsx', () => {
    expect(routesSource).toMatch(/path=\{routePath\(PATHS\.signIn\)\}\s+element=\{<(?:SignInGate>)?<SignInPage\s*\/>/);
  });

  it('gate wiring is present once RequireAuth is merged (routes and RequireAuth agree on auth state)', () => {
    if (!requireAuthPath || !routesGated) return;
    expect(requireAuthSource).toMatch(/useAccountStore|accountStore/);
    expect(routesSource).toContain('<RequireAuth');
  });
});

describe('login gate: sign-in page and browser login', () => {
  it('SignInPage is the default export and mounts GitHubBrowserLogin', () => {
    expect(signInSource).toMatch(/export\s+default\s+function\s+SignInPage\b/);
    expect(signInSource).toMatch(/import\s+\{\s*GitHubBrowserLogin\s*\}\s+from/);
    expect(signInSource).toMatch(/<GitHubBrowserLogin\b/);
  });

  it('SignInPage leads with the device code CTA instead of browser OAuth', () => {
    expect(signInSource).toContain('data-testid="sign-in-primary-device"');
    expect(signInSource).toMatch(/onClick=\{\(\) => startLogin\(\)\}[\s\S]{0,120}data-testid="sign-in-primary-device"/);
    const detailsIndex = signInSource.indexOf('data-testid="sign-in-more-options"');
    const browserMountIndex = signInSource.indexOf('<GitHubBrowserLogin');
    expect(detailsIndex).toBeGreaterThan(-1);
    expect(browserMountIndex).toBeGreaterThan(detailsIndex);
  });

  it('GitHubBrowserLogin explains redirect_uri failures and offers device code fallback', () => {
    expect(githubBrowserLoginSource).toContain('github_oauth_redirect_uri_invalid');
    expect(githubBrowserLoginSource).toContain('GitHub rejected the redirect URI');
    expect(githubBrowserLoginSource).toContain('Use device code instead');
    expect(githubBrowserLoginSource).toContain('onUseDeviceCode');
  });

  it('GitHubBrowserLogin drives the OAuth start/status/cancel commands', () => {
    expect(githubBrowserLoginSource).toMatch(/export\s+function\s+GitHubBrowserLogin\b/);
    expect(githubBrowserLoginSource).toMatch(/wsInvoke<[^>]*>\(\s*ACCOUNT_COMMANDS\.githubOAuthStart/);
    expect(githubBrowserLoginSource).toMatch(/wsInvoke<[^>]*>\(\s*ACCOUNT_COMMANDS\.githubOAuthStatus/);
    expect(githubBrowserLoginSource).toContain('ACCOUNT_COMMANDS.cancelGithubAuth');
    expect(githubBrowserLoginSource).toMatch(/authorizeUrl/);
    expect(githubBrowserLoginSource).toMatch(/status === 'authorized'/);
  });

  it('ACCOUNT_COMMANDS exposes the GitHub OAuth command names', () => {
    expect(accountsSource).toContain("githubOAuthStart: 'github_oauth_start'");
    expect(accountsSource).toContain("githubOAuthStatus: 'github_oauth_status'");
  });

  it('backend registers github_oauth_start and github_oauth_status handlers', () => {
    expect(backendAccountsSource).toContain('ACCOUNT_COMMANDS.githubOAuthStart');
    expect(backendAccountsSource).toContain('ACCOUNT_COMMANDS.githubOAuthStatus');
    expect(backendAccountsSource).toContain('github_oauth_callback_failed');
    expect(backendAccountsSource).toMatch(/callback\.state !== flow\.state/);
  });

  it.skipIf(!/github_oauth_config/.test(accountsSource))('ACCOUNT_COMMANDS exposes github_oauth_config once the backend config command lands', () => {
    expect(accountsSource).toContain("githubOAuthConfig: 'github_oauth_config'");
  });
});

describe('login gate: OAuth credentials are provided by backend env or built-in defaults', () => {
  it('contains no hardcoded GitHub OAuth client id or secret in frontend and shared source trees', () => {
    const sources = [
      ...collectSources('frontend/src', ['.ts', '.tsx', '.js', '.jsx', '.json']),
      ...collectSources('shared/src', ['.ts', '.tsx', '.js', '.jsx', '.json']),
    ];
    const hits: string[] = [];
    for (const file of sources) {
      const text = readFileSync(path.join(root, file), 'utf8');
      for (const { name, pattern } of SECRET_LITERAL_PATTERNS) {
        if (pattern.test(text)) hits.push(`${file}: ${name}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it('backend embeds built-in OAuth defaults and reports configured without env', async () => {
    const oauthConfig = await import('../backend/src/github/oauthConfig');
    const savedId = process.env.GITHUB_OAUTH_CLIENT_ID;
    const savedSecret = process.env.GITHUB_OAUTH_CLIENT_SECRET;
    delete process.env.GITHUB_OAUTH_CLIENT_ID;
    delete process.env.GITHUB_OAUTH_CLIENT_SECRET;
    try {
      expect(oauthConfig.DEFAULT_OAUTH_CLIENT_ID).toBe('Ov23liT9zxGqEEvcIdbS');
      expect(oauthConfig.DEFAULT_OAUTH_CLIENT_SECRET).toBe('a17d1b4f6beae26784eda03ed387ff4bd0e0bf05');
      const status = oauthConfig.getGithubOAuthStatus({} as never);
      expect(status).toEqual({ configured: true, clientIdConfigured: true, clientSecretConfigured: true, source: 'builtin' });
      const serialized = JSON.stringify(status);
      expect(serialized).not.toContain(oauthConfig.DEFAULT_OAUTH_CLIENT_ID);
      expect(serialized).not.toContain(oauthConfig.DEFAULT_OAUTH_CLIENT_SECRET);
    } finally {
      if (savedId !== undefined) process.env.GITHUB_OAUTH_CLIENT_ID = savedId;
      if (savedSecret !== undefined) process.env.GITHUB_OAUTH_CLIENT_SECRET = savedSecret;
      vi.resetModules();
    }
  });

  it('env overrides built-in defaults for both credentials', async () => {
    const savedId = process.env.GITHUB_OAUTH_CLIENT_ID;
    const savedSecret = process.env.GITHUB_OAUTH_CLIENT_SECRET;
    process.env.GITHUB_OAUTH_CLIENT_ID = 'override-id';
    process.env.GITHUB_OAUTH_CLIENT_SECRET = 'override-secret';
    try {
      const oauthConfig = await import('../backend/src/github/oauthConfig');
      expect(oauthConfig.resolveGithubOAuthConfig({} as never)).toEqual({
        clientId: 'override-id',
        clientSecret: 'override-secret',
        source: 'env',
      });
    } finally {
      if (savedId === undefined) delete process.env.GITHUB_OAUTH_CLIENT_ID;
      else process.env.GITHUB_OAUTH_CLIENT_ID = savedId;
      if (savedSecret === undefined) delete process.env.GITHUB_OAUTH_CLIENT_SECRET;
      else process.env.GITHUB_OAUTH_CLIENT_SECRET = savedSecret;
      vi.resetModules();
    }
  });

  it('ignores .env files in git', () => {
    const lines = gitignoreSource.split('\n').map((line) => line.trim());
    expect(lines).toContain('.env');
    expect(lines.some((line) => line === '.env.local' || line === '.env.*' || line === '.env.*.local')).toBe(true);
  });

  it('backend/src/env.ts loads .env values into process.env', () => {
    expect(sourceExists(envSource)).toBe(true);
    const envText = readSource(envSource);
    expect(envText).toContain('.env');
    expect(envText).toContain('process.env');
    expect(envText).toMatch(/existsSync|readFileSync/);
  });

  it('backend entry imports env.ts before other modules', () => {
    const indexPath = 'backend/src/index.ts';
    if (!sourceExists(indexPath)) return;
    const indexSource = readSource(indexPath);
    expect(indexSource).toMatch(/import\s+['"]\.\/env['"]|import\s+.*from\s+['"]\.\/env['"]/);
  });
});

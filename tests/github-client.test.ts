import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FAKE_GITHUB_TOKEN, createFakeGithubServer } from '../scripts/dev-fakes.mjs';
import { GithubApiError } from '../shared/src/domain/github';

// Vite 6 (vitest 2) strips the node: prefix and cannot resolve node:sqlite, so the backend db module is stubbed
// and the client gets a minimal in-memory DatabaseSync stand-in that only serves the accounts records query.
vi.mock('../backend/src/db', () => ({
  DEFAULT_DB_PATH: '',
  openDatabase: () => {
    throw new Error('openDatabase is not used by the github client tests');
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

const { getGithubClient } = await import('../backend/src/github/client');

interface FakeGithubHandle {
  url: string;
  state: { requests: Array<Record<string, unknown>> };
  close: () => Promise<void>;
}

interface AccountRow {
  id: string;
  data: string;
}

function createFakeDb() {
  let rows: AccountRow[] = [];
  const db = {
    prepare: () => ({
      all: () => rows.slice(),
      get: () => undefined,
      run: () => ({ changes: 0 }),
    }),
    exec: () => undefined,
    close: () => undefined,
  };
  return {
    db: db as unknown as Parameters<typeof getGithubClient>[0]['db'],
    setAccounts(accounts: Array<Record<string, unknown>>) {
      rows = accounts.map((account) => ({ id: String(account.id), data: JSON.stringify(account) }));
    },
    clear() {
      rows = [];
    },
  };
}

const previousBaseUrl = process.env.GITHUB_API_BASE_URL;

describe('getGithubClient against fake GitHub (GITHUB_API_BASE_URL override)', () => {
  let github: FakeGithubHandle;
  const store = createFakeDb();

  beforeAll(async () => {
    github = (await createFakeGithubServer({ port: 0 })) as FakeGithubHandle;
    process.env.GITHUB_API_BASE_URL = github.url;
  });

  afterAll(async () => {
    await github.close();
    if (previousBaseUrl === undefined) delete process.env.GITHUB_API_BASE_URL;
    else process.env.GITHUB_API_BASE_URL = previousBaseUrl;
  });

  const addAccount = (id: string, token: string, isDefault: boolean) => {
    store.setAccounts([
      {
        id,
        kind: 'github',
        login: 'octocat',
        name: 'The Octocat',
        avatarUrl: 'https://github.com/octocat.png?size=64',
        host: 'github.com',
        token,
        isDefault,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]);
  };

  const db = store.db;

  it('throws github_unauthorized when no account is stored', async () => {
    const client = getGithubClient({ db });
    await expect(client.request({ path: '/user' })).rejects.toSatisfy(
      (err: unknown) => err instanceof GithubApiError && err.code === 'github_unauthorized' && err.status === 401,
    );
    expect(client.getActiveAccount()).toBeNull();
  });

  it('sends the active account token and routes requests to the fake server', async () => {
    addAccount('acct-fake', FAKE_GITHUB_TOKEN, true);
    const client = getGithubClient({ db });
    const user = await client.request<{ login: string }>({ path: '/user' });
    expect(user.status).toBe(200);
    expect(user.data.login).toBe('octocat');
    expect(client.getActiveAccount()?.login).toBe('octocat');

    const repos = await client.request<Array<{ full_name: string }>>({
      path: '/user/repos',
      query: { sort: 'updated', per_page: 2 },
    });
    expect(repos.data.map((repo) => repo.full_name)).toContain('octocat/hello-world');
    const target = github.state.requests.filter((entry) => entry.path === '/user/repos').pop();
    expect(target?.query).toContain('sort=updated');
    expect(target?.query).toContain('per_page=2');
  });

  it('maps 404 responses to github_not_found', async () => {
    const client = getGithubClient({ db });
    await expect(client.request({ path: '/repos/octocat/missing-repo' })).rejects.toSatisfy(
      (err: unknown) => err instanceof GithubApiError && err.code === 'github_not_found' && err.status === 404,
    );
  });

  it('supports POST mutations with a JSON body', async () => {
    const client = getGithubClient({ db });
    const created = await client.request<{ number: number; title: string }>({
      method: 'POST',
      path: '/repos/octocat/hello-world/issues',
      body: { title: 'Client test issue', body: 'Body from github-client.test.ts' },
    });
    expect(created.status).toBe(201);
    expect(created.data.title).toBe('Client test issue');
    expect(created.data.number).toBe(4);
  });

  it('maps 401 from a rejected token to github_unauthorized', async () => {
    addAccount('acct-bad', 'invalid-token', true);
    const client = getGithubClient({ db });
    await expect(client.request({ path: '/user' })).rejects.toSatisfy(
      (err: unknown) => err instanceof GithubApiError && err.code === 'github_unauthorized',
    );
  });
});

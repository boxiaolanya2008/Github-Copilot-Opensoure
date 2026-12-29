import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import type { CloudProject, CloudWorkflowRun } from '../../shared/src/domain/cloud';

// Vite 6 (vitest 2) strips the node: prefix and cannot resolve node:sqlite, so the db helpers shared with the
// store are replaced by an in-memory records/kv implementation with the same contract as backend/src/db.ts.
vi.mock('../src/db', () => {
  interface Row {
    id: string;
    data: string;
    updated_at: string;
  }
  interface FakeDb {
    kv: Map<string, unknown>;
    records: Map<string, Map<string, Row>>;
    close(): void;
  }
  const collectionOf = (db: FakeDb, collection: string): Map<string, Row> => {
    let rows = db.records.get(collection);
    if (!rows) {
      rows = new Map();
      db.records.set(collection, rows);
    }
    return rows;
  };
  return {
    openDatabase: (): FakeDb => ({ kv: new Map(), records: new Map(), close: () => undefined }),
    readKv: (db: FakeDb, key: string, fallback: unknown) => (db.kv.has(key) ? db.kv.get(key) : fallback),
    writeKv: (db: FakeDb, key: string, value: unknown) => db.kv.set(key, value),
    deleteKv: (db: FakeDb, key: string) => db.kv.delete(key),
    countRecords: (db: FakeDb, collection: string) => db.records.get(collection)?.size ?? 0,
    getRecord: (db: FakeDb, collection: string, id: string) => {
      const row = db.records.get(collection)?.get(id);
      return row ? JSON.parse(row.data) : undefined;
    },
    listRecords: (db: FakeDb, collection: string) =>
      Array.from(db.records.get(collection)?.values() ?? [])
        .sort((a, b) => a.updated_at.localeCompare(b.updated_at) || a.id.localeCompare(b.id))
        .map((row) => JSON.parse(row.data)),
    upsertRecord: (db: FakeDb, collection: string, id: string, data: unknown) => {
      collectionOf(db, collection).set(id, { id, data: JSON.stringify(data), updated_at: new Date().toISOString() });
    },
    deleteRecord: (db: FakeDb, collection: string, id: string) => db.records.get(collection)?.delete(id) ?? false,
    listCollections: (db: FakeDb) => Array.from(db.records.keys()).sort(),
  };
});

const { openDatabase, writeKv, countRecords, getRecord } = await import('../src/db');
const {
  CLOUD_DATA_COLLECTIONS,
  CLOUD_DATA_ERROR_CODES,
  CLOUD_SESSION_KV_KEY,
  CloudDataError,
  createCloudDataStore,
  seedCloudData,
} = await import('../src/cloudData/store');
type CloudDataFetch = import('../src/cloudData/store').CloudDataFetch;

interface RecordedCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } });
}

function recordingFetch(handler: (call: RecordedCall) => Response | Promise<Response>): { fetchImpl: CloudDataFetch; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];
  const fetchImpl: CloudDataFetch = async (input, init) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const call: RecordedCall = {
      url: input,
      method: init?.method ?? 'GET',
      headers,
      body: typeof init?.body === 'string' ? init.body : undefined,
    };
    calls.push(call);
    return handler(call);
  };
  return { fetchImpl, calls };
}

let db: DatabaseSync;

beforeEach(() => {
  db = openDatabase(':memory:');
});

afterEach(() => {
  db.close();
});

describe('cloud data local store', () => {
  it('seeds demo records consistent with shared types on an empty database', async () => {
    const store = createCloudDataStore(db);
    const projects = await store.listProjects();
    expect(projects.source).toBe('local');
    expect(projects.items.map((item) => item.id)).toEqual(['cp_checkout', 'cp_docs']);
    expect(projects.items[0].repositories[0]).toMatchObject({ owner: 'acme', name: 'storefront', fullName: 'acme/storefront' });

    const workflows = await store.listWorkflows();
    expect(workflows.items.map((item) => item.id)).toEqual(['cwf_nightly_triage', 'cwf_pr_review']);

    const takeoff = await store.listTakeoffProjects();
    expect(takeoff.items.map((item) => item.id)).toEqual(['to_checkout', 'to_docs']);

    const dreams = await store.listDreams();
    expect(dreams.items.map((item) => item.id)).toEqual(['dr_personal_1', 'dr_repo_1']);

    const factories = await store.listFactories();
    expect(factories.items.map((item) => item.id)).toEqual(['sf_quality']);

    const workflow = await store.getWorkflow('cwf_nightly_triage');
    expect(workflow.source).toBe('local');
    expect(workflow.item.id).toBe('cwf_nightly_triage');
  });

  it('does not duplicate seeds on repeated reads', async () => {
    const store = createCloudDataStore(db);
    await store.listProjects();
    await store.listProjects();
    expect(countRecords(db, CLOUD_DATA_COLLECTIONS.projects)).toBe(2);
  });

  it('skips seeding when seed is disabled', async () => {
    const store = createCloudDataStore(db, { seed: false });
    const projects = await store.listProjects();
    expect(projects.items).toEqual([]);
    expect(projects.source).toBe('local');
  });

  it('creates and fetches a project locally', async () => {
    let tick = 0;
    const store = createCloudDataStore(db, {
      now: () => `2026-02-01T00:00:0${tick++}.000Z`,
      accountId: 'alice',
    });
    const created = await store.createProject({
      name: 'Billing reliability',
      description: 'Watch billing jobs',
      repository: { owner: 'acme', name: 'billing' },
    });
    expect(created.source).toBe('local');
    const project: CloudProject = created.item;
    expect(project.name).toBe('Billing reliability');
    expect(project.createdBy.login).toBe('alice');
    expect(project.repositories[0].fullName).toBe('acme/billing');
    expect(project.agentReady).toBe(true);

    const fetched = await store.getProject(project.id);
    expect(fetched.item).toEqual(project);
  });

  it('reports clear error codes for invalid input and missing records', async () => {
    const store = createCloudDataStore(db);
    await expect(store.createProject({ name: '   ' })).rejects.toMatchObject({ code: CLOUD_DATA_ERROR_CODES.invalidRequest });
    await expect(store.getProject('cp_missing')).rejects.toMatchObject({ code: CLOUD_DATA_ERROR_CODES.projectNotFound });
    await expect(store.getProject('')).rejects.toMatchObject({ code: CLOUD_DATA_ERROR_CODES.invalidRequest });
    await expect(store.getWorkflow('cwf_missing')).rejects.toMatchObject({ code: CLOUD_DATA_ERROR_CODES.workflowNotFound });
    await expect(store.getTakeoffProject('to_missing')).rejects.toMatchObject({ code: CLOUD_DATA_ERROR_CODES.takeoffProjectNotFound });
    await expect(store.getFactory('sf_missing')).rejects.toMatchObject({ code: CLOUD_DATA_ERROR_CODES.factoryNotFound });
    await expect(store.createFactory({ name: 'No repo', repository: { owner: '', name: '' } })).rejects.toMatchObject({
      code: CLOUD_DATA_ERROR_CODES.invalidRequest,
    });
    await expect(store.startWorkflowRun({ workflowId: 'cwf_missing' })).rejects.toMatchObject({
      code: CLOUD_DATA_ERROR_CODES.workflowNotFound,
    });
  });

  it('starts a local workflow run for an existing workflow', async () => {
    const store = createCloudDataStore(db, { now: () => '2026-02-02T10:00:00.000Z' });
    const result = await store.startWorkflowRun({ workflowId: 'cwf_nightly_triage', prompt: 'Run now' });
    const run: CloudWorkflowRun = result.item;
    expect(result.source).toBe('local');
    expect(run.workflowId).toBe('cwf_nightly_triage');
    expect(run.status).toBe('queued');
    expect(run.trigger).toBe('manual');
    expect(run.startedAt).toBe('2026-02-02T10:00:00.000Z');
    expect(getRecord(db, CLOUD_DATA_COLLECTIONS.runs, run.id)).toMatchObject({ id: run.id, workflowId: 'cwf_nightly_triage' });
  });

  it('starts a local dream run with default scope and account', async () => {
    const store = createCloudDataStore(db, { now: () => '2026-02-03T08:00:00.000Z' });
    const result = await store.startDream({ repository: { owner: 'acme', name: 'storefront' } });
    expect(result.source).toBe('local');
    expect(result.item.scope).toBe('personal');
    expect(result.item.kind).toBe('memory_curation');
    expect(result.item.status).toBe('running');
    expect(result.item.accountId).toBe('local');
    expect(result.item.repository).toEqual({ owner: 'acme', name: 'storefront' });
    expect(result.item.changes).toEqual([]);
  });

  it('creates and fetches a factory locally', async () => {
    const store = createCloudDataStore(db, { now: () => '2026-02-04T12:00:00.000Z' });
    const created = await store.createFactory({
      name: 'Release factory',
      repository: { owner: 'acme', name: 'storefront' },
      description: 'Ship releases',
    });
    expect(created.source).toBe('local');
    expect(created.item.name).toBe('Release factory');
    expect(created.item.enabled).toBe(true);
    expect(created.item.currentRevisionId).toBe(`rev_${created.item.id}`);
    const fetched = await store.getFactory(created.item.id);
    expect(fetched.item).toEqual(created.item);
  });

  it('filters lists by query and limit', async () => {
    const store = createCloudDataStore(db);
    const filtered = await store.listProjects({ query: 'docs' });
    expect(filtered.items.map((item) => item.id)).toEqual(['cp_docs']);
    const limited = await store.listWorkflows({ limit: 1 });
    expect(limited.items.map((item) => item.id)).toEqual(['cwf_nightly_triage']);
  });

  it('seeds explicit collections through seedCloudData', () => {
    seedCloudData(db, 'factories');
    expect(countRecords(db, CLOUD_DATA_COLLECTIONS.factories)).toBe(1);
    expect(countRecords(db, CLOUD_DATA_COLLECTIONS.projects)).toBe(0);
  });
});

describe('cloud data proxy', () => {
  it('forwards list requests to kcool.work with the bearer token and marks source cloud', async () => {
    const remoteProjects: CloudProject[] = [
      {
        id: 'cp_remote',
        name: 'Remote project',
        repositories: [],
        state: 'active',
        autonomy: 'autonomous',
        createdBy: { login: 'remote' },
        createdAt: '2026-02-01T00:00:00.000Z',
        updatedAt: '2026-02-01T00:00:00.000Z',
      },
    ];
    const { fetchImpl, calls } = recordingFetch(() => jsonResponse({ data: { projects: remoteProjects } }));
    const store = createCloudDataStore(db, { fetchImpl, token: 'secret-token', baseUrl: 'http://kcool.test/', env: {} });
    const result = await store.listProjects();
    expect(result.source).toBe('cloud');
    expect(result.items).toEqual(remoteProjects);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('http://kcool.test/api/projects.php');
    expect(calls[0].method).toBe('GET');
    expect(calls[0].headers.authorization).toBe('Bearer secret-token');
  });

  it('falls back to /api/<resource> when the .php endpoint is missing', async () => {
    const { fetchImpl, calls } = recordingFetch((call) => {
      if (call.url.includes('.php')) return jsonResponse({ error: 'not found' }, 404);
      return jsonResponse({
        items: [
          { id: 'sf_remote', name: 'Remote factory', repository: { owner: 'a', name: 'b' }, enabled: true, createdAt: 'x', updatedAt: 'x', currentRevisionId: 'r' },
        ],
      });
    });
    const store = createCloudDataStore(db, { fetchImpl, token: 'tok', baseUrl: 'http://kcool.test', env: {} });
    const result = await store.listFactories();
    expect(result.source).toBe('cloud');
    expect(result.items[0].id).toBe('sf_remote');
    expect(calls.map((call) => call.url)).toEqual(['http://kcool.test/api/factories.php', 'http://kcool.test/api/factories']);
  });

  it('falls back to local data when the cloud is unreachable or errors', async () => {
    const offline: CloudDataFetch = async () => {
      throw new Error('connect ECONNREFUSED');
    };
    const offlineStore = createCloudDataStore(db, { fetchImpl: offline, token: 'tok', baseUrl: 'http://kcool.test', env: {} });
    const projects = await offlineStore.listProjects();
    expect(projects.source).toBe('local');
    expect(projects.items.map((item) => item.id)).toContain('cp_checkout');

    const failing = createCloudDataStore(db, {
      fetchImpl: async () => jsonResponse({ message: 'boom' }, 503),
      token: 'tok',
      baseUrl: 'http://kcool.test',
      env: {},
    });
    const workflows = await failing.listWorkflows();
    expect(workflows.source).toBe('local');
    expect(workflows.items.length).toBeGreaterThan(0);
  });

  it('uses the stored cloud session token and base url when no explicit options are given', async () => {
    writeKv(db, CLOUD_SESSION_KV_KEY, {
      token: 'stored-token',
      account: { id: 1, login: 'alice' },
      expiresAt: '2999-01-01T00:00:00.000Z',
      baseUrl: 'http://stored.test',
    });
    const { fetchImpl, calls } = recordingFetch(() =>
      jsonResponse({
        item: {
          id: 'cp_remote',
          name: 'Remote',
          repositories: [],
          state: 'active',
          autonomy: 'supervised',
          createdBy: { login: 'alice' },
          createdAt: 'x',
          updatedAt: 'x',
        },
      }),
    );
    const store = createCloudDataStore(db, { fetchImpl, env: {} });
    const result = await store.getProject('cp_remote');
    expect(result.source).toBe('cloud');
    expect(result.item.id).toBe('cp_remote');
    expect(calls[0].url).toBe('http://stored.test/api/projects.php?id=cp_remote');
    expect(calls[0].headers.authorization).toBe('Bearer stored-token');
  });

  it('ignores expired stored sessions and stays local without calling fetch', async () => {
    writeKv(db, CLOUD_SESSION_KV_KEY, {
      token: 'old-token',
      account: { id: 1, login: 'alice' },
      expiresAt: '2000-01-01T00:00:00.000Z',
      baseUrl: 'http://stored.test',
    });
    const { fetchImpl, calls } = recordingFetch(() => jsonResponse({ items: [] }));
    const store = createCloudDataStore(db, { fetchImpl, now: () => '2026-02-05T00:00:00.000Z', env: {} });
    const result = await store.listProjects();
    expect(result.source).toBe('local');
    expect(calls).toHaveLength(0);
  });

  it('does not proxy when proxy is disabled', async () => {
    const { fetchImpl, calls } = recordingFetch(() => jsonResponse({ items: [] }));
    const store = createCloudDataStore(db, { fetchImpl, token: 'tok', proxy: false, env: {} });
    const result = await store.listProjects();
    expect(result.source).toBe('local');
    expect(calls).toHaveLength(0);
  });

  it('posts new projects, workflow runs, factories and dreams to the cloud when available', async () => {
    const { fetchImpl, calls } = recordingFetch((call) => {
      const body = JSON.parse(call.body ?? '{}') as Record<string, unknown>;
      if (call.url.endsWith('/api/projects.php')) {
        return jsonResponse({
          data: { id: 'cp_cloud', name: body.name, repositories: [], state: 'pending_setup', autonomy: 'supervised', createdBy: { login: 'alice' }, createdAt: 'x', updatedAt: 'x' },
        });
      }
      if (call.url.endsWith('/api/runs.php')) {
        return jsonResponse({ item: { id: 'crun_cloud', workflowId: body.workflow_id, status: 'queued', trigger: 'manual', startedAt: 'x' } });
      }
      if (call.url.endsWith('/api/factories.php')) {
        return jsonResponse({ id: 'sf_cloud', name: body.name, repository: body.repository, enabled: true, createdAt: 'x', updatedAt: 'x', currentRevisionId: 'r' });
      }
      if (call.url.endsWith('/api/dreams.php')) {
        return jsonResponse({ data: { id: 'dr_cloud', accountId: 'alice', scope: body.scope, kind: body.kind, label: 'Remote', status: 'running', startedAt: 'x', outcome: 'unknown', changes: [] } });
      }
      return jsonResponse({}, 404);
    });
    const store = createCloudDataStore(db, { fetchImpl, token: 'tok', baseUrl: 'http://kcool.test', env: {} });

    const project = await store.createProject({ name: 'Cloud project' });
    expect(project.source).toBe('cloud');
    expect(project.item.id).toBe('cp_cloud');

    const run = await store.startWorkflowRun({ workflowId: 'cwf_remote', branch: 'main', prompt: 'go' });
    expect(run.source).toBe('cloud');
    expect(run.item.workflowId).toBe('cwf_remote');

    const factory = await store.createFactory({ name: 'Cloud factory', repository: { owner: 'acme', name: 'storefront' } });
    expect(factory.source).toBe('cloud');
    expect(factory.item.id).toBe('sf_cloud');

    const dream = await store.startDream({ scope: 'repository', repository: { owner: 'acme', name: 'storefront' } });
    expect(dream.source).toBe('cloud');
    expect(dream.item.id).toBe('dr_cloud');

    expect(calls.map((call) => `${call.method} ${new URL(call.url).pathname}`)).toEqual([
      'POST /api/projects.php',
      'POST /api/runs.php',
      'POST /api/factories.php',
      'POST /api/dreams.php',
    ]);
    expect(JSON.parse(calls[1].body ?? '{}')).toMatchObject({ workflow_id: 'cwf_remote', branch: 'main', prompt: 'go' });
    for (const call of calls) expect(call.headers.authorization).toBe('Bearer tok');
  });

  it('creates locally when a cloud write fails, without losing the record', async () => {
    const store = createCloudDataStore(db, {
      fetchImpl: async () => jsonResponse({ message: 'down' }, 500),
      token: 'tok',
      baseUrl: 'http://kcool.test',
      env: {},
    });
    const created = await store.createFactory({ name: 'Offline factory', repository: { owner: 'acme', name: 'storefront' } });
    expect(created.source).toBe('local');
    const fetched = await store.getFactory(created.item.id);
    expect(fetched.source).toBe('local');
    expect(fetched.item.name).toBe('Offline factory');
  });

  it('exposes CloudDataError codes', () => {
    const error = new CloudDataError('Project not found: x', CLOUD_DATA_ERROR_CODES.projectNotFound);
    expect(error.name).toBe('CloudDataError');
    expect(error.code).toBe('project_not_found');
  });
});

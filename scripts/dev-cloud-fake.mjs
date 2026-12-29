#!/usr/bin/env node
// In-memory fake of the kcool.work cloud service for offline verification: browser auth redirect
// chain (index.php?return=myapp://auth/callback&state= -> fake GitHub authorize -> index.php
// callback -> myapp://auth/callback?ticket=...&state=...), one-time ticket exchange
// (api/token.php, form-urlencoded or JSON), Bearer user lookup (api/me.php) and sample cloud data
// endpoints. No third-party dependencies; importable from tests, or run directly.
import http from 'node:http';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const DEFAULT_CLOUD_PORT = 4670;
export const FAKE_CLOUD_ORIGIN = 'http://kcool.work';
export const FAKE_CLOUD_CLIENT_ID = 'kcool-cloud-desktop';
export const FAKE_CLOUD_RETURN_URL = 'myapp://auth/callback';
export const FAKE_CLOUD_TICKET_TTL_MS = 5 * 60 * 1000;
export const FAKE_CLOUD_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;

const USAGE = `Usage: node scripts/dev-cloud-fake.mjs [options]

Starts a local HTTP server that emulates the kcool.work cloud backend:

  GET  /index.php?return=myapp://auth/callback&state=<s>
                                           302 -> fake GitHub authorize (state)
  GET  /github/authorize?state=&redirect_uri=  302 -> /index.php?code=&state=
  GET  /index.php?code=&state=             302 -> myapp://auth/callback?ticket=<one-time>&state=<s>
  POST /api/token.php ticket=<ticket>      (application/x-www-form-urlencoded or JSON)
                                           -> { token, user, token_type, expires_in }
  GET  /api/me.php   (Bearer)              -> user profile
  GET  /api/projects.php, /api/workflows.php, /api/workflow_runs.php,
       /api/takeoff_projects.php, /api/dreams.php, /api/factories.php (Bearer)
                                           -> sample cloud records
  POST /api/projects.php, /api/factories.php (Bearer) create a record in memory

Options:
  --port <n>       Port to listen on (default 4670, 0 = random; env CLOUD_FAKE_PORT)
  --host <addr>    Bind address (default 127.0.0.1; env CLOUD_FAKE_HOST)
  --quiet          Do not print per-request lines
  --help, -h       Show this help
`;

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function readBody(req, limit = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function readFormOrJson(req) {
  const text = await readBody(req);
  const trimmed = text.trim();
  if (!trimmed) return {};
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      return isRecord(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return Object.fromEntries(new URLSearchParams(trimmed).entries());
}

function sendJson(res, status, body, extraHeaders = {}) {
  if (res.writableEnded) return;
  const text = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'access-control-allow-origin': '*',
    ...extraHeaders,
  });
  res.end(text);
}

function redirect(res, location) {
  if (res.writableEnded) return;
  res.writeHead(302, {
    location,
    'cache-control': 'no-store',
    'access-control-allow-origin': '*',
  });
  res.end();
}

const CORS_PREFLIGHT = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'Authorization, Content-Type, Accept',
  'access-control-max-age': '600',
};

function randomHex(bytes) {
  return randomBytes(bytes).toString('hex');
}

function bearerToken(req) {
  const header = req.headers.authorization ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : '';
}

export const FAKE_CLOUD_USER = {
  id: 'u_1001',
  login: 'octocat',
  name: 'The Octocat',
  email: 'octocat@kcool.work',
  avatar_url: `${FAKE_CLOUD_ORIGIN}/avatars/octocat.png`,
  html_url: 'https://github.com/octocat',
  provider: 'github',
  plan: 'pro',
  created_at: '2025-01-01T00:00:00.000Z',
};

const CREATED_BY = { login: 'octocat', name: 'The Octocat' };

export const FAKE_CLOUD_PROJECTS = [
  {
    id: 'proj_1',
    name: 'Copilot Desktop',
    description: 'Desktop client for cloud workflows.',
    goal: 'Keep every cloud workflow runnable from the desktop app.',
    icon: 'rocket',
    color: 'blue',
    repositories: [
      { id: 'repo_1', fullName: 'octocat/copilot-desktop', owner: 'octocat', name: 'copilot-desktop', private: true, defaultBranch: 'main', pushAccess: true },
    ],
    repositoriesComplete: true,
    state: 'active',
    autonomy: 'semi_autonomous',
    codeShipping: 'propose',
    sessionLimit: 3,
    metrics: [
      { id: 'metric_1', name: 'Merged pull requests', measure: 'prs_merged', comparison: 'at_least', target: 5, window: '7d' },
    ],
    needsYouCount: 2,
    createdBy: CREATED_BY,
    createdAt: '2025-11-01T09:00:00.000Z',
    updatedAt: '2026-02-10T10:00:00.000Z',
    agentReady: true,
    origin: 'projects',
  },
  {
    id: 'proj_2',
    name: 'Billing Service',
    description: 'Invoices, subscription renewals and usage metering.',
    icon: 'server',
    color: 'green',
    repositories: [
      { id: 'repo_2', fullName: 'acme/billing-service', owner: 'acme', name: 'billing-service', private: true, defaultBranch: 'main', pushAccess: false },
    ],
    repositoriesComplete: true,
    state: 'stopped',
    autonomy: 'supervised',
    codeShipping: 'propose',
    sessionLimit: 2,
    needsYouCount: 0,
    createdBy: CREATED_BY,
    createdAt: '2025-12-15T08:30:00.000Z',
    updatedAt: '2026-01-28T16:45:00.000Z',
    agentReady: false,
    origin: 'projects',
  },
];

export const FAKE_CLOUD_WORKFLOWS = [
  {
    id: 'wf_1',
    name: 'Nightly regression tests',
    description: 'Run the full test suite every night and summarise failures.',
    prompt: 'Run the test suite and report failing specs.',
    disabled: false,
    repository: { owner: 'octocat', name: 'copilot-desktop' },
    model: 'auto',
    reasoningEffort: 'medium',
    tools: ['run_command', 'read_file'],
    triggers: [{ event: 'schedule', cron: '0 2 * * *', label: 'Nightly' }],
    runLimit: 10,
    createdBy: CREATED_BY,
    createdAt: '2025-11-10T09:00:00.000Z',
    updatedAt: '2026-02-09T12:00:00.000Z',
    currentRevisionId: 'rev_1',
    environment: 'cloud',
    branch: 'main',
  },
  {
    id: 'wf_2',
    name: 'Triage new issues',
    description: 'Label and assign issues opened in the repository.',
    prompt: 'Triage new issues and assign owners.',
    disabled: false,
    repository: { owner: 'octocat', name: 'copilot-desktop' },
    tools: ['read_file'],
    triggers: [{ event: 'issues', label: 'On issue opened' }],
    createdBy: CREATED_BY,
    createdAt: '2025-11-12T09:00:00.000Z',
    updatedAt: '2026-02-01T09:00:00.000Z',
    currentRevisionId: 'rev_2',
    environment: 'cloud',
    branch: 'main',
  },
];

export const FAKE_CLOUD_WORKFLOW_RUNS = [
  {
    id: 'run_1',
    workflowId: 'wf_1',
    status: 'succeeded',
    trigger: 'scheduled',
    startedAt: '2026-02-10T02:00:00.000Z',
    finishedAt: '2026-02-10T02:04:12.000Z',
    summary: '412 tests passed.',
    updatedAt: '2026-02-10T02:04:12.000Z',
  },
  {
    id: 'run_2',
    workflowId: 'wf_1',
    status: 'failed',
    trigger: 'manual',
    startedAt: '2026-02-09T14:20:00.000Z',
    finishedAt: '2026-02-09T14:23:40.000Z',
    error: 'Command exited with code 1',
    attention: { severity: 'warning', message: '2 tests failed in session store suite.' },
    updatedAt: '2026-02-09T14:23:40.000Z',
  },
  {
    id: 'run_3',
    workflowId: 'wf_2',
    status: 'running',
    trigger: 'manual',
    startedAt: '2026-02-10T11:00:00.000Z',
    updatedAt: '2026-02-10T11:00:05.000Z',
  },
];

export const FAKE_CLOUD_TAKEOFF_PROJECTS = [
  {
    id: 'takeoff_1',
    projectId: 'proj_1',
    name: 'Copilot Desktop',
    state: 'active',
    autonomy: 'semi_autonomous',
    codeShipping: 'propose',
    progress: 0.6,
    automations: [
      {
        id: 'auto_1',
        name: 'Nightly regression tests',
        description: 'Run the full test suite every night.',
        prompt: 'Run the test suite and report failing specs.',
        repository: { owner: 'octocat', name: 'copilot-desktop' },
        enabled: true,
        schedule: '0 2 * * *',
        lastRunAt: '2026-02-10T02:00:00.000Z',
        status: 'active',
      },
    ],
    createdBy: CREATED_BY,
    createdAt: '2025-11-01T09:00:00.000Z',
    updatedAt: '2026-02-10T10:00:00.000Z',
  },
];

export const FAKE_CLOUD_DREAMS = [
  {
    id: 'dream_1',
    accountId: 'u_1001',
    scope: 'personal',
    kind: 'memory_curation',
    label: 'Weekly memory curation',
    status: 'completed',
    startedAt: '2026-02-08T09:00:00.000Z',
    finishedAt: '2026-02-08T09:02:30.000Z',
    summary: 'Merged duplicate preferences and refreshed coding conventions.',
    outcome: 'proposed_changes',
    changes: [
      { id: 'change_1', changeKind: 'updated', memoryId: 'mem_1', title: 'Prefer pnpm for workspaces', updatedText: 'Use pnpm in all monorepos.', createdAt: '2026-02-08T09:02:30.000Z' },
    ],
  },
];

export const FAKE_CLOUD_FACTORIES = [
  {
    id: 'factory_1',
    name: 'Copilot Desktop factory',
    description: 'Continuously improve the desktop client workflows.',
    repository: { owner: 'octocat', name: 'copilot-desktop' },
    enabled: true,
    createdAt: '2025-12-01T09:00:00.000Z',
    updatedAt: '2026-02-05T09:00:00.000Z',
    currentRevisionId: 'frev_1',
  },
];

export function createCloudFakeState(options = {}) {
  return {
    user: { ...FAKE_CLOUD_USER, ...(options.user ?? {}) },
    projects: clone(options.projects ?? FAKE_CLOUD_PROJECTS),
    workflows: clone(options.workflows ?? FAKE_CLOUD_WORKFLOWS),
    workflowRuns: clone(options.workflowRuns ?? FAKE_CLOUD_WORKFLOW_RUNS),
    takeoffProjects: clone(options.takeoffProjects ?? FAKE_CLOUD_TAKEOFF_PROJECTS),
    dreams: clone(options.dreams ?? FAKE_CLOUD_DREAMS),
    factories: clone(options.factories ?? FAKE_CLOUD_FACTORIES),
    authRequests: new Map(),
    tickets: new Map(),
    tokens: new Map(),
    ticketTtlMs: options.ticketTtlMs ?? FAKE_CLOUD_TICKET_TTL_MS,
    tokenTtlSeconds: options.tokenTtlSeconds ?? FAKE_CLOUD_TOKEN_TTL_SECONDS,
    baseUrl: options.baseUrl ?? FAKE_CLOUD_ORIGIN,
    requests: [],
    nextId: 100,
  };
}

function recordRequest(state, req, url) {
  state.requests.push({ method: req.method, path: url.pathname, query: url.search, at: Date.now() });
  if (state.requests.length > 200) state.requests.splice(0, state.requests.length - 200);
}

function authorize(state, req, res) {
  const token = bearerToken(req);
  if (!token) {
    sendJson(res, 401, { error: 'unauthorized', message: 'Missing Authorization: Bearer <token> header.' }, { 'www-authenticate': 'Bearer' });
    return null;
  }
  const session = state.tokens.get(token);
  if (!session) {
    sendJson(res, 401, { error: 'invalid_token', message: 'The access token is not valid.' }, { 'www-authenticate': 'Bearer error="invalid_token"' });
    return null;
  }
  if (session.expiresAt <= Date.now()) {
    state.tokens.delete(token);
    sendJson(res, 401, { error: 'token_expired', message: 'The access token has expired.' }, { 'www-authenticate': 'Bearer error="invalid_token"' });
    return null;
  }
  return session;
}

function listPayload(resource, items) {
  return { [resource]: items, items, total: items.length };
}

function findByIdOrQuery(items, url) {
  const id = url.searchParams.get('id');
  const query = (url.searchParams.get('q') ?? url.searchParams.get('query') ?? '').trim().toLowerCase();
  let result = items;
  if (id) result = result.filter((item) => item.id === id);
  if (query) {
    result = result.filter((item) => JSON.stringify(item).toLowerCase().includes(query));
  }
  return result;
}

function nextRecordId(state, prefix) {
  state.nextId += 1;
  return `${prefix}_${state.nextId}`;
}

function validReturnUrl(value) {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(value);
}

function appendQuery(url, key, value) {
  const target = new URL(url);
  target.searchParams.set(key, value);
  return target.toString();
}

function createCloudHandler(state, options = {}) {
  const log = (line) => {
    if (!options.quiet) console.log(line);
  };

  return async function handleCloudRequest(req, res) {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS_PREFLIGHT);
      res.end();
      return;
    }
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    recordRequest(state, req, url);
    log(`[cloud-fake] ${req.method} ${url.pathname}${url.search}`);

    try {
      if (req.method === 'GET' && url.pathname === '/') {
        sendJson(res, 200, {
          service: 'dev-cloud-fake (kcool.work)',
          baseUrl: state.baseUrl,
          endpoints: [
            '/index.php?return=myapp://auth/callback&state=<state>',
            '/github/authorize',
            '/api/token.php',
            '/api/me.php',
            '/api/projects.php',
            '/api/workflows.php',
            '/api/workflow_runs.php',
            '/api/takeoff_projects.php',
            '/api/dreams.php',
            '/api/factories.php',
          ],
        });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/__state') {
        sendJson(res, 200, {
          baseUrl: state.baseUrl,
          pendingAuthRequests: [...state.authRequests.values()].filter((entry) => !entry.consumed).length,
          tickets: [...state.tickets.values()].map((entry) => ({ used: entry.used, expiresAt: entry.expiresAt })),
          tokens: [...state.tokens.values()].map((entry) => ({ userId: entry.userId, expiresAt: entry.expiresAt })),
          requests: state.requests.slice(-20),
        });
        return;
      }

      if (url.pathname === '/index.php') {
        if (req.method !== 'GET') {
          sendJson(res, 405, { error: 'method_not_allowed', message: 'Use GET for the authorization endpoint.' });
          return;
        }
        const errorParam = url.searchParams.get('error');
        if (errorParam) {
          sendJson(res, 400, { error: errorParam, message: 'Authorization was not completed.' });
          return;
        }
        const code = url.searchParams.get('code');
        const stateParam = url.searchParams.get('state');
        if (code && stateParam) {
          const request = state.authRequests.get(stateParam);
          if (!request || request.consumed || request.code !== code) {
            sendJson(res, 400, { error: 'invalid_state', message: 'The authorization state is unknown, expired or already used.' });
            return;
          }
          request.consumed = true;
          request.code = null;
          const ticket = `ticket_${randomHex(18)}`;
          const now = Date.now();
          state.tickets.set(ticket, { userId: state.user.id, createdAt: now, expiresAt: now + state.ticketTtlMs, used: false });
          redirect(res, appendQuery(appendQuery(request.returnUrl, 'ticket', ticket), 'state', stateParam));
          return;
        }
        const returnParam = url.searchParams.get('return') ?? FAKE_CLOUD_RETURN_URL;
        if (!validReturnUrl(returnParam)) {
          sendJson(res, 400, { error: 'invalid_return', message: 'The return parameter must be an absolute URL such as myapp://auth/callback.' });
          return;
        }
        const providedState = (url.searchParams.get('state') ?? '').trim();
        const stateValue = providedState || `state_${randomHex(16)}`;
        const existing = state.authRequests.get(stateValue);
        if (existing && !existing.consumed) {
          sendJson(res, 409, { error: 'state_in_use', message: 'An authorization request with this state is already pending.' });
          return;
        }
        state.authRequests.set(stateValue, { returnUrl: returnParam, code: null, consumed: false, createdAt: Date.now() });
        const authorizeUrl = new URL('/github/authorize', state.baseUrl);
        authorizeUrl.searchParams.set('client_id', FAKE_CLOUD_CLIENT_ID);
        authorizeUrl.searchParams.set('redirect_uri', `${state.baseUrl}/index.php`);
        authorizeUrl.searchParams.set('scope', 'read:user cloud:projects cloud:workflows');
        authorizeUrl.searchParams.set('state', stateValue);
        redirect(res, authorizeUrl.toString());
        return;
      }

      if (req.method === 'GET' && url.pathname === '/github/authorize') {
        const stateParam = url.searchParams.get('state') ?? '';
        const request = state.authRequests.get(stateParam);
        const redirectUri = url.searchParams.get('redirect_uri') ?? '';
        if (!request || request.consumed) {
          sendJson(res, 400, { error: 'invalid_state', message: 'Unknown or already used authorization state.' });
          return;
        }
        if (!validReturnUrl(redirectUri) || !redirectUri.startsWith(state.baseUrl)) {
          sendJson(res, 400, { error: 'invalid_redirect_uri', message: 'redirect_uri must point back to this server.' });
          return;
        }
        if (url.searchParams.get('error') === 'access_denied' || url.searchParams.get('deny') === '1') {
          redirect(res, appendQuery(appendQuery(redirectUri, 'error', 'access_denied'), 'state', stateParam));
          return;
        }
        if (request.code) {
          sendJson(res, 409, { error: 'authorization_pending', message: 'This state already has an issued code.' });
          return;
        }
        const code = `code_${randomHex(12)}`;
        request.code = code;
        redirect(res, appendQuery(appendQuery(redirectUri, 'code', code), 'state', stateParam));
        return;
      }

      if (url.pathname === '/api/token.php') {
        if (req.method !== 'POST') {
          sendJson(res, 405, { error: 'method_not_allowed', message: 'Use POST with ticket in an application/x-www-form-urlencoded or JSON body.' });
          return;
        }
        const body = await readFormOrJson(req);
        const ticket = typeof body.ticket === 'string' ? body.ticket.trim() : '';
        if (!ticket) {
          sendJson(res, 400, { error: 'invalid_request', message: 'ticket is required.' });
          return;
        }
        const record = state.tickets.get(ticket);
        const now = Date.now();
        if (!record) {
          sendJson(res, 400, { error: 'invalid_ticket', message: 'The ticket is invalid.' });
          return;
        }
        if (record.used) {
          sendJson(res, 400, { error: 'ticket_already_used', message: 'The ticket has already been exchanged.' });
          return;
        }
        if (record.expiresAt <= now) {
          state.tickets.delete(ticket);
          sendJson(res, 400, { error: 'ticket_expired', message: 'The ticket has expired.' });
          return;
        }
        record.used = true;
        const token = `cloud_${randomHex(24)}`;
        state.tokens.set(token, {
          userId: record.userId,
          issuedAt: now,
          expiresAt: now + state.tokenTtlSeconds * 1000,
        });
        sendJson(res, 200, { token, user: { ...state.user }, token_type: 'Bearer', expires_in: state.tokenTtlSeconds });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/me.php') {
        if (!authorize(state, req, res, url)) return;
        sendJson(res, 200, { ...state.user, user: { ...state.user } });
        return;
      }

      const dataRoutes = {
        '/api/projects.php': { resource: 'projects', items: () => state.projects },
        '/api/workflows.php': { resource: 'workflows', items: () => state.workflows },
        '/api/workflow_runs.php': { resource: 'runs', items: () => state.workflowRuns },
        '/api/workflow-runs.php': { resource: 'runs', items: () => state.workflowRuns },
        '/api/takeoff_projects.php': { resource: 'takeoff_projects', items: () => state.takeoffProjects },
        '/api/takeoff-projects.php': { resource: 'takeoff_projects', items: () => state.takeoffProjects },
        '/api/dreams.php': { resource: 'dreams', items: () => state.dreams },
        '/api/factories.php': { resource: 'factories', items: () => state.factories },
      };

      if (req.method === 'GET' && dataRoutes[url.pathname]) {
        if (!authorize(state, req, res, url)) return;
        const route = dataRoutes[url.pathname];
        let items = findByIdOrQuery(route.items(), url);
        const workflowId = url.searchParams.get('workflow_id');
        if (workflowId) items = items.filter((item) => item.workflowId === workflowId);
        const projectId = url.searchParams.get('project_id');
        if (projectId) items = items.filter((item) => item.projectId === projectId || item.id === projectId);
        sendJson(res, 200, listPayload(route.resource, items));
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/projects.php') {
        if (!authorize(state, req, res, url)) return;
        const body = await readFormOrJson(req);
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        if (!name) {
          sendJson(res, 400, { error: 'invalid_request', message: 'name is required.' });
          return;
        }
        const now = new Date().toISOString();
        const id = nextRecordId(state, 'proj');
        const project = {
          id,
          name,
          description: typeof body.description === 'string' ? body.description : '',
          repositories: [],
          repositoriesComplete: true,
          state: 'pending_setup',
          autonomy: 'supervised',
          codeShipping: 'propose',
          createdBy: CREATED_BY,
          createdAt: now,
          updatedAt: now,
          origin: 'new',
        };
        state.projects.unshift(project);
        sendJson(res, 201, { ...project, project: { ...project } });
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/factories.php') {
        if (!authorize(state, req, res, url)) return;
        const body = await readFormOrJson(req);
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        if (!name) {
          sendJson(res, 400, { error: 'invalid_request', message: 'name is required.' });
          return;
        }
        const now = new Date().toISOString();
        const repository = isRecord(body.repository) && typeof body.repository.owner === 'string'
          ? { owner: body.repository.owner, name: typeof body.repository.name === 'string' ? body.repository.name : name }
          : { owner: state.user.login, name: name.toLowerCase().replace(/[^a-z0-9]+/g, '-') };
        const factory = {
          id: nextRecordId(state, 'factory'),
          name,
          description: typeof body.description === 'string' ? body.description : '',
          repository,
          enabled: true,
          createdAt: now,
          updatedAt: now,
          currentRevisionId: `frev_${randomHex(4)}`,
        };
        state.factories.unshift(factory);
        sendJson(res, 201, { ...factory, factory: { ...factory } });
        return;
      }

      sendJson(res, 404, { error: 'not_found', message: `No route for ${req.method} ${url.pathname}` });
    } catch (err) {
      if (!res.headersSent) sendJson(res, 500, { error: 'internal_error', message: err instanceof Error ? err.message : String(err) });
      else res.end();
    }
  };
}

export async function createCloudFakeServer(options = {}) {
  const state = options.state ?? createCloudFakeState(options);
  const host = options.host ?? '127.0.0.1';
  const handler = createCloudHandler(state, options);
  const server = http.createServer((req, res) => {
    handler(req, res).catch((err) => {
      if (!res.headersSent) sendJson(res, 500, { error: 'internal_error', message: err instanceof Error ? err.message : String(err) });
      else res.end();
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 0, host, resolve);
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : options.port ?? 0;
  state.baseUrl = `http://${host}:${port}`;
  return {
    server,
    port,
    url: state.baseUrl,
    baseUrl: state.baseUrl,
    state,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      }),
  };
}

export function parseCliArgs(argv) {
  const options = {
    port: process.env.CLOUD_FAKE_PORT !== undefined && process.env.CLOUD_FAKE_PORT !== '' ? Number(process.env.CLOUD_FAKE_PORT) : DEFAULT_CLOUD_PORT,
    host: process.env.CLOUD_FAKE_HOST || '127.0.0.1',
    quiet: false,
    help: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--quiet') options.quiet = true;
    else if (arg === '--port' || arg === '-p') {
      options.port = Number(argv[index + 1]);
      index += 1;
    } else if (arg.startsWith('--port=')) options.port = Number(arg.slice('--port='.length));
    else if (arg === '--host') {
      options.host = argv[index + 1] ?? '';
      index += 1;
    } else if (arg.startsWith('--host=')) options.host = arg.slice('--host='.length);
    else throw new Error(`Unknown option: ${arg}`);
  }
  if (!Number.isInteger(options.port) || options.port < 0 || options.port > 65535) throw new Error('Invalid --port');
  if (!options.host) throw new Error('Invalid --host');
  return options;
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2));
  if (options.help) {
    process.stdout.write(USAGE);
    return;
  }
  const fake = await createCloudFakeServer({ port: options.port, host: options.host, quiet: options.quiet });
  console.log(`[cloud-fake] kcool.work fake baseUrl  ${fake.baseUrl}`);
  console.log(`[cloud-fake]   auth:  ${fake.baseUrl}/index.php?return=myapp://auth`);
  console.log(`[cloud-fake]   env:   CLOUD_API_BASE=${fake.baseUrl}`);
  console.log('[cloud-fake] Press Ctrl+C to stop');
  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    await fake.close();
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}

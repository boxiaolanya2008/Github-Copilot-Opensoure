import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createCloudFakeServer, parseCliArgs } from '../scripts/dev-cloud-fake.mjs';
import { runCloudAuthFlow } from '../scripts/smoke-cloud.mjs';

interface CloudFakeHandle {
  port: number;
  url: string;
  baseUrl: string;
  close: () => Promise<void>;
}

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const RETURN_URL = 'myapp://auth/callback';

function startUrl(base: string, state: string): string {
  return `${base}/index.php?return=${encodeURIComponent(RETURN_URL)}&state=${encodeURIComponent(state)}`;
}

async function walkAuthFlow(base: string): Promise<{ ticket: string; state: string }> {
  const pendingState = randomUUID();
  const start = await fetch(startUrl(base, pendingState), { redirect: 'manual' });
  expect(start.status).toBe(302);
  const authorizeUrl = new URL(start.headers.get('location') ?? '');
  expect(authorizeUrl.searchParams.get('state')).toBe(pendingState);

  const authorize = await fetch(authorizeUrl, { redirect: 'manual' });
  expect(authorize.status).toBe(302);
  const callbackUrl = new URL(authorize.headers.get('location') ?? '');
  expect(callbackUrl.searchParams.get('state')).toBe(pendingState);
  expect(callbackUrl.searchParams.get('code')).toBeTruthy();

  const callback = await fetch(callbackUrl, { redirect: 'manual' });
  expect(callback.status).toBe(302);
  const appLocation = callback.headers.get('location') ?? '';
  expect(appLocation.startsWith(`${RETURN_URL}?`)).toBe(true);
  const appUrl = new URL(appLocation);
  const ticket = appUrl.searchParams.get('ticket') ?? '';
  expect(ticket).not.toBe('');
  expect(appUrl.searchParams.get('state')).toBe(pendingState);
  return { ticket, state: pendingState };
}

async function exchangeTicket(base: string, ticket: string): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await fetch(`${base}/api/token.php`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ticket }).toString(),
  });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

describe('dev-cloud-fake: kcool.work authorization flow', () => {
  let fake: CloudFakeHandle;

  beforeAll(async () => {
    fake = (await createCloudFakeServer({ port: 0, quiet: true })) as CloudFakeHandle;
  });

  afterAll(async () => {
    await fake.close();
  });

  it('runs the full browser auth chain and returns user plus cloud data', async () => {
    const result = await runCloudAuthFlow(fake.baseUrl);
    expect(result.token.startsWith('cloud_')).toBe(true);
    expect(result.ticket.startsWith('ticket_')).toBe(true);
    expect(result.user.login).toBe('octocat');
    expect(typeof result.user.email).toBe('string');
    expect(result.data.projects.length).toBeGreaterThan(0);
    expect(result.data.workflows.length).toBeGreaterThan(0);
    expect(result.data.factories.length).toBeGreaterThan(0);
    expect(result.steps.length).toBeGreaterThanOrEqual(10);
  });

  it('returns { token, user } from token.php for form bodies and stays JSON compatible', async () => {
    const { ticket } = await walkAuthFlow(fake.baseUrl);
    const form = await exchangeTicket(fake.baseUrl, ticket);
    expect(form.status).toBe(200);
    expect(typeof form.body.token).toBe('string');
    const user = form.body.user as Record<string, unknown>;
    expect(user.login).toBe('octocat');
    expect(user.email).toBe('octocat@kcool.work');

    const { ticket: jsonTicket } = await walkAuthFlow(fake.baseUrl);
    const jsonRes = await fetch(`${fake.baseUrl}/api/token.php`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ticket: jsonTicket }),
    });
    const jsonBody = (await jsonRes.json()) as Record<string, unknown>;
    expect(jsonRes.status).toBe(200);
    expect(typeof jsonBody.token).toBe('string');
    expect((jsonBody.user as Record<string, unknown>).login).toBe('octocat');
  });

  it('rejects a reused, unknown or missing ticket', async () => {
    const { ticket } = await walkAuthFlow(fake.baseUrl);
    const first = await exchangeTicket(fake.baseUrl, ticket);
    expect(first.status).toBe(200);
    expect(typeof first.body.token).toBe('string');

    const reused = await exchangeTicket(fake.baseUrl, ticket);
    expect(reused.status).toBe(400);
    expect(reused.body.error).toBe('ticket_already_used');

    const unknown = await exchangeTicket(fake.baseUrl, 'ticket_does_not_exist');
    expect(unknown.status).toBe(400);
    expect(unknown.body.error).toBe('invalid_ticket');

    const missing = await exchangeTicket(fake.baseUrl, '');
    expect(missing.status).toBe(400);
    expect(missing.body.error).toBe('invalid_request');
  });

  it('rejects an expired ticket', async () => {
    const shortLived = (await createCloudFakeServer({ port: 0, quiet: true, ticketTtlMs: 1 })) as CloudFakeHandle;
    try {
      const { ticket } = await walkAuthFlow(shortLived.baseUrl);
      await new Promise((resolve) => setTimeout(resolve, 20));
      const result = await exchangeTicket(shortLived.baseUrl, ticket);
      expect(result.status).toBe(400);
      expect(result.body.error).toBe('ticket_expired');
    } finally {
      await shortLived.close();
    }
  });

  it('rejects callbacks with a mismatched, unknown or replayed state', async () => {
    const pendingState = randomUUID();
    const start = await fetch(startUrl(fake.baseUrl, pendingState), { redirect: 'manual' });
    const authorizeUrl = new URL(start.headers.get('location') ?? '');
    const state = authorizeUrl.searchParams.get('state') ?? '';
    const authorize = await fetch(authorizeUrl, { redirect: 'manual' });
    const callbackUrl = new URL(authorize.headers.get('location') ?? '');
    const code = callbackUrl.searchParams.get('code') ?? '';

    const wrongState = await fetch(`${fake.baseUrl}/index.php?code=${code}&state=state_wrong`, { redirect: 'manual' });
    expect(wrongState.status).toBe(400);
    expect((await wrongState.json()).error).toBe('invalid_state');

    const firstCallback = await fetch(callbackUrl, { redirect: 'manual' });
    expect(firstCallback.status).toBe(302);
    expect(firstCallback.headers.get('location')).toContain(RETURN_URL);

    const replay = await fetch(callbackUrl, { redirect: 'manual' });
    expect(replay.status).toBe(400);
    expect(await replay.text()).toContain('invalid_state');

    const badAuthorize = await fetch(`${fake.baseUrl}/github/authorize?state=state_unknown&redirect_uri=${encodeURIComponent(`${fake.baseUrl}/index.php`)}`, { redirect: 'manual' });
    expect(badAuthorize.status).toBe(400);

    const badReturn = await fetch(`${fake.baseUrl}/index.php?return=not-a-url&state=${state}`, { redirect: 'manual' });
    expect(badReturn.status).toBe(400);
  });

  it('rejects a second login reusing a pending state', async () => {
    const state = randomUUID();
    const first = await fetch(startUrl(fake.baseUrl, state), { redirect: 'manual' });
    expect(first.status).toBe(302);
    const second = await fetch(startUrl(fake.baseUrl, state), { redirect: 'manual' });
    expect(second.status).toBe(409);
    expect((await second.json()).error).toBe('state_in_use');
  });

  it('handles a denied authorization without issuing a ticket', async () => {
    const start = await fetch(startUrl(fake.baseUrl, randomUUID()), { redirect: 'manual' });
    const authorizeUrl = new URL(start.headers.get('location') ?? '');
    const state = authorizeUrl.searchParams.get('state') ?? '';
    authorizeUrl.searchParams.set('error', 'access_denied');
    const denied = await fetch(authorizeUrl, { redirect: 'manual' });
    expect(denied.status).toBe(302);
    const back = new URL(denied.headers.get('location') ?? '');
    expect(back.searchParams.get('error')).toBe('access_denied');
    expect(back.searchParams.get('state')).toBe(state);
    expect(back.searchParams.get('ticket')).toBeNull();

    const callbackWithError = await fetch(back, { redirect: 'manual' });
    expect(callbackWithError.status).toBe(400);
    expect((await callbackWithError.json()).error).toBe('access_denied');
  });

  it('requires a valid Bearer token for me.php and data endpoints', async () => {
    const me = await fetch(`${fake.baseUrl}/api/me.php`);
    expect(me.status).toBe(401);

    const badToken = await fetch(`${fake.baseUrl}/api/me.php`, { headers: { authorization: 'Bearer cloud_not-a-real-token' } });
    expect(badToken.status).toBe(401);

    for (const endpoint of ['projects', 'workflows', 'workflow_runs', 'takeoff_projects', 'dreams', 'factories']) {
      const anonymous = await fetch(`${fake.baseUrl}/api/${endpoint}.php`);
      expect(anonymous.status).toBe(401);
    }
  });

  it('serves sample cloud data with Bearer auth and supports create plus lookup', async () => {
    const { ticket } = await walkAuthFlow(fake.baseUrl);
    const exchanged = await exchangeTicket(fake.baseUrl, ticket);
    const token = String(exchanged.body.token);
    const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };

    const projectsRes = await fetch(`${fake.baseUrl}/api/projects.php`, { headers });
    const projects = await projectsRes.json();
    expect(projectsRes.status).toBe(200);
    expect(projects.projects.length).toBe(projects.total);
    expect(projects.items).toEqual(projects.projects);
    const firstProjectId = projects.projects[0].id as string;

    const filtered = await (await fetch(`${fake.baseUrl}/api/projects.php?id=${encodeURIComponent(firstProjectId)}`, { headers })).json();
    expect(filtered.projects).toHaveLength(1);
    expect(filtered.projects[0].id).toBe(firstProjectId);

    const createdRes = await fetch(`${fake.baseUrl}/api/projects.php`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'New cloud project', description: 'created by test' }),
    });
    const created = await createdRes.json();
    expect(createdRes.status).toBe(201);
    expect(created.name).toBe('New cloud project');
    expect(created.state).toBe('pending_setup');

    const workflows = await (await fetch(`${fake.baseUrl}/api/workflows.php`, { headers })).json();
    expect(workflows.workflows.length).toBeGreaterThanOrEqual(2);
    const workflowId = workflows.workflows[0].id as string;

    const runs = await (await fetch(`${fake.baseUrl}/api/workflow_runs.php?workflow_id=${encodeURIComponent(workflowId)}`, { headers })).json();
    expect(runs.runs.length).toBeGreaterThan(0);
    expect(runs.runs.every((run: { workflowId: string }) => run.workflowId === workflowId)).toBe(true);

    const factoryRes = await fetch(`${fake.baseUrl}/api/factories.php`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'Second factory', repository: { owner: 'octocat', name: 'widgets' } }),
    });
    const factory = await factoryRes.json();
    expect(factoryRes.status).toBe(201);
    expect(factory.repository).toEqual({ owner: 'octocat', name: 'widgets' });

    const createdFactory = await (await fetch(`${fake.baseUrl}/api/factories.php?id=${encodeURIComponent(factory.id)}`, { headers })).json();
    expect(createdFactory.factories).toHaveLength(1);
    expect(createdFactory.factories[0].name).toBe('Second factory');

    const me = await (await fetch(`${fake.baseUrl}/api/me.php`, { headers })).json();
    expect(me.login).toBe('octocat');
    expect(me.user.login).toBe('octocat');
  });

  it('parses CLI options and environment defaults', () => {
    expect(parseCliArgs(['--port', '0', '--quiet'])).toMatchObject({ port: 0, quiet: true, help: false });
    expect(parseCliArgs(['--port=4999', '--host=0.0.0.0'])).toMatchObject({ port: 4999, host: '0.0.0.0' });
    expect(parseCliArgs(['--help']).help).toBe(true);
    expect(() => parseCliArgs(['--port', 'nope'])).toThrow(/Invalid --port/);
    expect(() => parseCliArgs(['--unknown'])).toThrow(/Unknown option/);
  });

  it('starts as a standalone CLI process that prints its baseUrl', async () => {
    const child = spawn(process.execPath, [path.join(root, 'scripts', 'dev-cloud-fake.mjs'), '--port', '0', '--quiet'], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr += String(chunk);
    });
    try {
      const baseUrl = await new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`CLI did not print baseUrl in time. stdout=${stdout} stderr=${stderr}`)), 8000);
        child.stdout.on('data', (chunk) => {
          stdout += String(chunk);
          const match = /baseUrl\s+(http:\/\/127\.0\.0\.1:\d+)/.exec(stdout);
          if (match) {
            clearTimeout(timer);
            resolve(match[1]);
          }
        });
        child.once('exit', (code) => {
          clearTimeout(timer);
          reject(new Error(`CLI exited early with code ${code}: ${stderr}`));
        });
      });

      const info = await fetch(`${baseUrl}/`);
      expect(info.status).toBe(200);
      const body = await info.json();
      expect(body.baseUrl).toBe(baseUrl);

      const auth = await fetch(`${baseUrl}/index.php?return=${encodeURIComponent('myapp://auth')}`, { redirect: 'manual' });
      expect(auth.status).toBe(302);
      expect(auth.headers.get('location')).toContain('/github/authorize');
    } finally {
      child.kill();
      await new Promise<void>((resolve) => {
        if (child.exitCode !== null || child.killed) resolve();
        child.once('exit', () => resolve());
        setTimeout(resolve, 1000);
      });
    }
  });
});

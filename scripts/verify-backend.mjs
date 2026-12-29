#!/usr/bin/env node
// End-to-end verification of the backend against local fake GitHub + fake LLM servers.
// Starts scripts/dev-fakes.mjs in-process, boots backend/src/index.ts on a random port with a temp SQLite DB,
// and drives it through a WebSocket client. Commands that are not registered are reported as "unimplemented"
// (未实现) without failing the run; real errors are reported as failures.
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { FAKE_GITHUB_TOKEN, FAKE_LLM_API_KEY, FAKE_STREAM_MARKER, startFakeServers } from './dev-fakes.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const tsxCli = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs');

const USAGE = `Usage: node scripts/verify-backend.mjs [options]

Starts the fake GitHub/LLM servers on ephemeral ports and the real backend on a random port with a temp SQLite DB,
then verifies via WebSocket:
  1. account_sign_in (PAT), invalid token rejection, list_accounts, device flow (start + poll)
  2. list_repositories / get_repository / list_branches / list_commits / tree / file
     list_pull_requests / get_pull_request (+ files) / list_issues / get_issue / create_issue / notifications
  3. upsert_model_provider (baseUrl -> fake LLM) -> test_model_provider / list_provider_models / list_models
     set_active_model / get_active_model
  4. create_session -> send_message streaming (message_delta, tool_call, tool_result, message_completed)
     for OpenAI-compatible and Anthropic-compatible providers; list_session_messages; unknown model error
  5. workspaces.open (temp git dir) -> list / list_files / read_file / write_file / get_workspace_changes /
     path traversal rejection / terminal_create + input + output + close / send_message with workspaceId

Commands not registered by the backend are recorded as "unimplemented" and do not fail the run.

Options:
  --keep-temp      Keep the temporary DB and workspace directory
  --json           Print the JSON result summary after the text report
  --timeout <ms>   Per-command timeout in ms (default 30000)
  --help, -h       Show this help
`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class UnimplementedError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UnimplementedError';
  }
}

class PrerequisiteError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PrerequisiteError';
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function isUnknownCommand(result) {
  return result.error_code === 'unknown_command' || /unknown command/i.test(result.error ?? '');
}

function textOf(value) {
  if (typeof value === 'string') return value;
  try {
    const json = JSON.stringify(value);
    return json === undefined ? String(value) : json;
  } catch {
    return String(value);
  }
}

function listFrom(data, keys) {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  for (const key of keys) {
    if (Array.isArray(data[key])) return data[key];
  }
  return [];
}

function parseArgs(argv) {
  const options = { keepTemp: false, json: false, timeout: 30000, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--keep-temp') options.keepTemp = true;
    else if (arg === '--json') options.json = true;
    else if (arg === '--timeout') options.timeout = Number(argv[++index]) || 30000;
    else {
      console.error(`Unknown argument: ${arg}\n`);
      console.error(USAGE);
      process.exit(2);
    }
  }
  return options;
}

function prepareWorkspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'copilot-verify-ws-'));
  fs.writeFileSync(path.join(dir, 'README.md'), '# Verify workspace\n\nhello from workspace\n', 'utf8');
  fs.writeFileSync(path.join(dir, 'hello.txt'), 'hello from workspace\n', 'utf8');
  let isGit = false;
  try {
    const git = (args) => execFileSync('git', args, { cwd: dir, stdio: 'ignore', windowsHide: true });
    git(['init', '-q']);
    git(['config', 'user.email', 'verify@example.com']);
    git(['config', 'user.name', 'Verify Bot']);
    git(['add', '.']);
    git(['commit', '-q', '-m', 'Initial commit']);
    isGit = true;
  } catch {
    isGit = false;
  }
  return { dir, isGit };
}

function waitForServerLine(child, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    let buffer = '';
    const timer = setTimeout(() => {
      child.stdout.off('data', onData);
      reject(new Error(`backend did not report a listening port within ${timeoutMs}ms\n${buffer}`));
    }, timeoutMs);
    const onData = (chunk) => {
      buffer += chunk.toString();
      const match = buffer.match(/ws:\/\/[^\s?]+:(\d+)\?token=/);
      if (match) {
        clearTimeout(timer);
        child.stdout.off('data', onData);
        resolve({ port: Number(match[1]), log: buffer });
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', (chunk) => {
      buffer += chunk.toString();
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`backend exited early with code ${code}\n${buffer}`));
    });
  });
}

function connect(url, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const timer = setTimeout(() => {
      try {
        socket.terminate();
      } catch {
        // ignore
      }
      reject(new Error('websocket connection timed out'));
    }, timeoutMs);
    socket.once('open', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function createClient(socket) {
  const pending = new Map();
  const frames = [];
  const waiters = new Set();
  socket.on('message', (raw) => {
    let frame;
    try {
      frame = JSON.parse(String(raw));
    } catch {
      return;
    }
    frames.push(frame);
    if (typeof frame.request_id === 'string' && pending.has(frame.request_id)) {
      const entry = pending.get(frame.request_id);
      pending.delete(frame.request_id);
      clearTimeout(entry.timer);
      entry.resolve(frame);
      return;
    }
    for (const waiter of [...waiters]) waiter();
  });

  const invoke = (type, params = {}, timeoutMs = 30000) =>
    new Promise((resolve, reject) => {
      const request_id = randomUUID();
      const timer = setTimeout(() => {
        pending.delete(request_id);
        reject(new Error(`command "${type}" timed out after ${timeoutMs}ms`));
      }, timeoutMs);
      pending.set(request_id, { resolve, timer });
      socket.send(JSON.stringify({ type, request_id, ...params }));
    });

  const call = async (type, params = {}, timeoutMs = 30000) => {
    try {
      const frame = await invoke(type, params, timeoutMs);
      const failed = typeof frame.error === 'string' && frame.error.length > 0;
      return { ok: !failed, data: frame.data, error: frame.error, error_code: frame.error_code, request_id: frame.request_id };
    } catch (err) {
      return { ok: false, data: null, error: err instanceof Error ? err.message : String(err), error_code: 'client_error' };
    }
  };

  const waitFor = (predicate, timeoutMs, fromIndex = 0) =>
    new Promise((resolve, reject) => {
      const check = () => {
        const found = frames.slice(fromIndex).find(predicate);
        if (found) {
          cleanup();
          resolve(found);
        }
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('timed out waiting for server event'));
      }, timeoutMs);
      const cleanup = () => {
        clearTimeout(timer);
        waiters.delete(waiter);
      };
      const waiter = () => check();
      waiters.add(waiter);
      check();
    });

  return { invoke, call, frames, waitFor };
}

async function callFirst(client, names, variants, timeoutMs = 30000) {
  let lastFailure = null;
  let anyKnown = false;
  for (const name of names) {
    for (const params of variants) {
      const res = await client.call(name, params, timeoutMs);
      if (res.ok) return { ...res, command: name, params };
      if (isUnknownCommand(res)) {
        lastFailure = { ...res, command: name };
        continue;
      }
      anyKnown = true;
      lastFailure = { ...res, command: name };
    }
  }
  if (anyKnown && lastFailure) {
    const suffix = lastFailure.error_code ? ` [${lastFailure.error_code}]` : '';
    throw new Error(`${lastFailure.command} failed: ${lastFailure.error}${suffix}`);
  }
  throw new UnimplementedError(`未实现: ${names.join(' / ')} (${lastFailure?.error ?? 'unknown command'})`);
}

async function runAndCollect(client, sendParams, timeoutMs = 30000) {
  const sessionId = sendParams.session_id;
  const mark = client.frames.length;
  const res = await client.call('send_message', sendParams, 15000);
  if (!res.ok) {
    if (isUnknownCommand(res)) throw new UnimplementedError('未实现: send_message');
    throw new Error(`send_message failed: ${res.error}${res.error_code ? ` [${res.error_code}]` : ''}`);
  }
  const deadline = Date.now() + timeoutMs;
  let finished = false;
  while (Date.now() < deadline) {
    const evs = client.frames
      .slice(mark)
      .filter((frame) => frame.type === 'session_event' && frame.session_id === sessionId && frame.event)
      .map((frame) => frame.event);
    if (evs.some((event) => event.type === 'error')) {
      finished = true;
      break;
    }
    if (evs.some((event) => event.type === 'status' && event.data && (event.data.phase === 'idle' || event.data.phase === 'turn_end'))) {
      finished = true;
      break;
    }
    await sleep(40);
  }
  const events = client.frames
    .slice(mark)
    .filter((frame) => frame.type === 'session_event' && frame.session_id === sessionId && frame.event)
    .map((frame) => frame.event);
  return { res, events, finished };
}

function summarizeRun(events) {
  const types = events.map((event) => event.type);
  const deltas = events
    .filter((event) => event.type === 'message_delta')
    .map((event) => event.data?.deltaContent ?? event.data?.delta ?? event.data?.content ?? '')
    .join('');
  const toolCalls = events.filter((event) => event.type === 'tool_call').map((event) => event.data ?? {});
  const toolResults = events.filter((event) => event.type === 'tool_result').map((event) => event.data ?? {});
  const errors = events.filter((event) => event.type === 'error').map((event) => event.data ?? {});
  const completed = events.filter((event) => event.type === 'message_completed').map((event) => event.data ?? {});
  return { types, deltas, toolCalls, toolResults, errors, completed };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    process.stdout.write(USAGE);
    return;
  }
  if (!fs.existsSync(tsxCli)) throw new Error(`tsx CLI not found at ${tsxCli}; run npm install first`);

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'copilot-verify-'));
  const dbPath = path.join(tempDir, 'app.db');
  const workspace = prepareWorkspace();
  const results = [];
  const createdFiles = [];

  const record = (group, name, status, detail = '') => {
    results.push({ group, name, status, detail });
    const label = status === 'pass' ? 'ok   ' : status === 'fail' ? 'FAIL ' : status === 'unimplemented' ? 'UNIMPLEMENTED' : 'SKIP ';
    console.log(`${label} - [${group}] ${name}${detail ? ` :: ${detail}` : ''}`);
  };

  const check = async (group, name, fn) => {
    try {
      const detail = await fn();
      record(group, name, 'pass', typeof detail === 'string' ? detail : detail === undefined ? '' : JSON.stringify(detail).slice(0, 300));
    } catch (err) {
      if (process.env.VERIFY_DEBUG && err instanceof Error && err.stack) console.error(err.stack);
      if (err instanceof UnimplementedError) record(group, name, 'unimplemented', err.message);
      else if (err instanceof PrerequisiteError) record(group, name, 'skipped', err.message);
      else record(group, name, 'fail', err instanceof Error ? err.message : String(err));
    }
  };

  let fakes = null;
  let child = null;
  let socket = null;
  let exitCode = 1;

  try {
    fakes = await startFakeServers({ githubPort: 0, llmPort: 0, pendingDevicePolls: 1 });
    console.log(`[verify] fakes: github=${fakes.githubUrl} llm=${fakes.llmUrl}`);

    const token = `verify-${randomUUID()}`;
    child = spawn(process.execPath, [tsxCli, path.join(root, 'backend', 'src', 'index.ts')], {
      cwd: root,
      env: {
        ...process.env,
        PORT: '0',
        WS_TOKEN: token,
        DB_PATH: dbPath,
        GITHUB_API_BASE_URL: fakes.githubUrl,
        GITHUB_WEB_BASE_URL: fakes.githubUrl,
        GITHUB_OAUTH_CLIENT_ID: 'fake-oauth-client-id',
        NO_COLOR: '1',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let backendLog = '';
    child.stderr.on('data', (chunk) => {
      backendLog += chunk.toString();
    });
    const server = await waitForServerLine(child, 40000);
    console.log(`[verify] backend: ws://127.0.0.1:${server.port} db=${dbPath}`);

    socket = await connect(`ws://127.0.0.1:${server.port}?token=${encodeURIComponent(token)}`);
    const client = createClient(socket);
    const T = options.timeout;

    // ---- fake servers ----
    await check('fakes', 'fake GitHub rejects missing Authorization (401) and accepts a token (200)', async () => {
      const unauth = await fetch(`${fakes.githubUrl}/user`);
      assert(unauth.status === 401, `expected 401 without Authorization, got ${unauth.status}`);
      const auth = await fetch(`${fakes.githubUrl}/user`, { headers: { authorization: `Bearer ${FAKE_GITHUB_TOKEN}` } });
      assert(auth.status === 200, `expected 200 with Authorization, got ${auth.status}`);
      const body = await auth.json();
      assert(body.login === 'octocat', `expected login octocat, got ${body.login}`);
      const models = await (await fetch(`${fakes.llmUrl}/models`)).json();
      assert(Array.isArray(models.data) && models.data.some((entry) => entry.id === 'fake-gpt'), 'fake LLM /v1/models missing fake-gpt');
      return 'github 401/200 ok; llm models ok';
    });

    // ---- auth ----
    let signedIn = false;
    await check('auth', 'account_sign_in rejects invalid token', async () => {
      const res = await client.call('account_sign_in', { host: 'github.com', token: 'invalid-token' }, T);
      if (isUnknownCommand(res)) throw new UnimplementedError('未实现: account_sign_in');
      assert(!res.ok, 'expected invalid token to be rejected, but sign-in succeeded');
      return `rejected: ${res.error} [${res.error_code ?? 'error'}]`;
    });

    await check('auth', 'account_sign_in with fake GitHub PAT', async () => {
      const res = await callFirst(
        client,
        ['account_sign_in'],
        [
          { host: 'github.com', token: FAKE_GITHUB_TOKEN },
          { host: 'github.com', token: FAKE_GITHUB_TOKEN, kind: 'github' },
        ],
        T,
      );
      const data = res.data ?? {};
      const account = data.account ?? (Array.isArray(data.accounts) ? data.accounts.find((item) => item.login === 'octocat') : null) ?? data;
      assert(account && account.login === 'octocat', `expected octocat account, got ${textOf(data).slice(0, 300)}`);
      assert(!textOf(res.data).includes(FAKE_GITHUB_TOKEN), 'raw token leaked in account_sign_in response');
      assert(account.hasToken === true || account.token === undefined, `account should expose hasToken=true without raw token, got ${textOf(account).slice(0, 200)}`);
      signedIn = true;
      return `account=${account.login} id=${account.id}`;
    });

    await check('auth', 'list_accounts returns signed-in account without raw token', async () => {
      if (!signedIn) throw new PrerequisiteError('blocked: account_sign_in failed');
      const res = await callFirst(client, ['list_accounts', 'accounts_list'], [{}], T);
      const accounts = listFrom(res.data, ['accounts', 'items']);
      assert(accounts.some((item) => item.login === 'octocat'), `accounts missing octocat: ${textOf(res.data).slice(0, 200)}`);
      assert(!textOf(res.data).includes(FAKE_GITHUB_TOKEN), 'raw token leaked in list_accounts response');
      return `accounts=${accounts.length}`;
    });

    await check('auth', 'device flow: account_start_login returns device/user codes', async () => {
      const res = await callFirst(client, ['account_start_login'], [{ host: 'github.com', kind: 'github_enterprise_server' }, { host: 'github.com' }], T);
      const data = res.data ?? {};
      const deviceCode = data.deviceCode ?? data.device_code;
      const userCode = data.userCode ?? data.user_code;
      const verificationUri = data.verificationUri ?? data.verification_uri;
      assert(deviceCode && userCode && verificationUri, `incomplete device grant: ${textOf(data).slice(0, 300)}`);
      return `userCode=${userCode} interval=${data.interval ?? data.intervalSeconds ?? '?'}`;
    });

    await check('auth', 'device flow: account_poll_login reaches authorized', async () => {
      const start = await callFirst(client, ['account_start_login'], [{ host: 'github.com' }, { host: 'github.com', kind: 'github' }], T);
      const startData = start.data ?? {};
      const deviceCode = startData.deviceCode ?? startData.device_code;
      assert(deviceCode, `no device code: ${textOf(startData).slice(0, 200)}`);
      let last = null;
      for (let attempt = 0; attempt < 12; attempt += 1) {
        const res = await client.call('account_poll_login', { host: 'github.com', device_code: deviceCode, deviceCode }, T);
        if (isUnknownCommand(res)) throw new UnimplementedError('未实现: account_poll_login');
        if (!res.ok) throw new Error(`account_poll_login failed: ${res.error} [${res.error_code}]`);
        last = res.data ?? {};
        const status = last.status ?? (last.account ? 'authorized' : 'pending');
        if (status === 'authorized') return `authorized after ${attempt + 1} poll(s), account=${last.account?.login ?? '?'}`;
        if (status === 'expired' || status === 'error') throw new Error(`device flow ended with ${status}: ${last.message ?? textOf(last)}`);
        await sleep(300);
      }
      throw new Error(`device flow never authorized: last=${textOf(last)}`);
    });

    // ---- GitHub data ----
    let repoFound = false;
    const repoVariants = [{ full_name: 'octocat/hello-world' }, { owner: 'octocat', repo: 'hello-world' }, { repository_id: 'octocat/hello-world' }];

    await check('github', 'list_repositories returns fake repos', async () => {
      if (!signedIn) throw new PrerequisiteError('blocked: account_sign_in failed');
      const res = await callFirst(client, ['list_repositories', 'repos_list'], [{ per_page: 100 }, {}], T);
      const repos = listFrom(res.data, ['repositories', 'repos', 'items']);
      const nameOf = (repo) => repo.full_name ?? repo.fullName ?? repo.name ?? '';
      assert(repos.some((repo) => nameOf(repo) === 'octocat/hello-world'), `repos missing octocat/hello-world: ${textOf(res.data).slice(0, 300)}`);
      repoFound = true;
      return `repos=${repos.map(nameOf).join(', ')} (${res.command})`;
    });

    await check('github', 'get_repository / list_branches / list_commits', async () => {
      if (!repoFound) throw new PrerequisiteError('blocked: list_repositories failed');
      const repo = await callFirst(client, ['get_repository', 'repos_get'], repoVariants, T);
      assert(textOf(repo.data).includes('octocat/hello-world'), `get_repository missing repo: ${textOf(repo.data).slice(0, 200)}`);
      const branches = await callFirst(client, ['list_branches', 'repos_branches'], repoVariants, T);
      const branchList = listFrom(branches.data, ['branches', 'items']);
      const branchNameOf = (item) => (typeof item === 'string' ? item : item?.name ?? '');
      assert(branchList.some((item) => branchNameOf(item) === 'main'), `branches missing main: ${textOf(branches.data).slice(0, 200)}`);
      const commits = await callFirst(client, ['list_commits', 'repos_commits'], repoVariants, T);
      const commitList = listFrom(commits.data, ['commits', 'items']);
      assert(commitList.length > 0, `no commits returned: ${textOf(commits.data).slice(0, 200)}`);
      return `branches=${branchList.length} commits=${commitList.length}`;
    });

    await check('github', 'get_repository_tree / get_repository_file', async () => {
      if (!repoFound) throw new PrerequisiteError('blocked: list_repositories failed');
      const tree = await callFirst(client, ['get_repository_tree', 'repos_tree'], repoVariants, T);
      assert(textOf(tree.data).includes('README.md'), `tree missing README.md: ${textOf(tree.data).slice(0, 200)}`);
      const file = await callFirst(client, ['get_repository_file', 'repos_file'], [...repoVariants.map((v) => ({ ...v, path: 'README.md' }))], T);
      const flat = textOf(file.data);
      assert(flat.includes('hello-world') || flat.includes('aGVsbG8td29ybGQ'), `file content missing README marker: ${flat.slice(0, 200)}`);
      return `tree ok, file=${flat.length} chars`;
    });

    await check('github', 'list_pull_requests / get_pull_request / files', async () => {
      if (!repoFound) throw new PrerequisiteError('blocked: list_repositories failed');
      const list = await callFirst(
        client,
        ['list_pull_requests', 'pulls_list'],
        [
          { repo_full_name: 'octocat/hello-world', state: 'open' },
          { repo_full_name: 'octocat/hello-world', state: 'all' },
          { repository: 'octocat/hello-world', state: 'all' },
          { full_name: 'octocat/hello-world' },
        ],
        T,
      );
      const pulls = listFrom(list.data, ['pull_requests', 'pulls', 'items']);
      assert(pulls.some((pull) => pull.number === 1), `pulls missing #1: ${textOf(list.data).slice(0, 300)}`);
      const detail = await callFirst(
        client,
        ['get_pull_request', 'pull_request_full', 'pulls_get'],
        [
          { repo_full_name: 'octocat/hello-world', number: 1 },
          { repository: 'octocat/hello-world', number: 1 },
          { full_name: 'octocat/hello-world', number: 1 },
        ],
        T,
      );
      const detailText = textOf(detail.data);
      assert(detailText.includes('Add greeting helper'), `detail missing PR title: ${detailText.slice(0, 300)}`);
      const files = await callFirst(
        client,
        ['get_pull_request_files', 'pulls_get_files'],
        [
          { repo_full_name: 'octocat/hello-world', number: 1 },
          { repository: 'octocat/hello-world', number: 1 },
        ],
        T,
      );
      assert(textOf(files.data).includes('src/greeting.ts'), `files missing src/greeting.ts: ${textOf(files.data).slice(0, 300)}`);
      return `pulls=${pulls.length}, detail=${detailText.length} chars, files ok`;
    });

    let issueNumber = null;
    await check('github', 'list_issues / get_issue / create_issue / create_issue_comment', async () => {
      if (!repoFound) throw new PrerequisiteError('blocked: list_repositories failed');
      const issueVariants = [
        { owner: 'octocat', repo: 'hello-world', include_closed: true, query: 'state:all' },
        { owner: 'octocat', repo: 'hello-world', include_closed: true },
        { repos: ['octocat/hello-world'], include_closed: true, query: 'state:all' },
        { repo_full_name: 'octocat/hello-world', state: 'all' },
      ];
      const list = await callFirst(client, ['list_issues', 'issues_list'], issueVariants, T);
      const issues = listFrom(list.data, ['issues', 'items']);
      assert(issues.some((issue) => issue.number === 1), `issues missing #1: ${textOf(list.data).slice(0, 300)}`);
      const detail = await callFirst(
        client,
        ['get_issue', 'issues_get'],
        [
          { owner: 'octocat', repo: 'hello-world', number: 1 },
          { repo_full_name: 'octocat/hello-world', number: 1 },
          { repository: 'octocat/hello-world', number: 1 },
        ],
        T,
      );
      assert(textOf(detail.data).includes('Greeting helper should handle empty names'), `issue detail mismatch: ${textOf(detail.data).slice(0, 300)}`);
      const created = await callFirst(
        client,
        ['create_issue', 'issues_create'],
        [
          { owner: 'octocat', repo: 'hello-world', title: 'Verification issue', body: 'Created by scripts/verify-backend.mjs' },
          { repo_full_name: 'octocat/hello-world', title: 'Verification issue', body: 'Created by scripts/verify-backend.mjs' },
        ],
        T,
      );
      const createdIssue = created.data?.issue ?? created.data;
      issueNumber = createdIssue?.number ?? null;
      assert(typeof issueNumber === 'number', `create_issue returned no number: ${textOf(created.data).slice(0, 200)}`);
      const comment = await callFirst(
        client,
        ['create_issue_comment', 'issues_comment_create'],
        [
          { owner: 'octocat', repo: 'hello-world', number: issueNumber, body: 'Comment from verification' },
          { repo_full_name: 'octocat/hello-world', number: issueNumber, body: 'Comment from verification' },
        ],
        T,
      );
      assert(comment.ok, 'create_issue_comment failed');
      return `issues=${issues.length}, created #${issueNumber}, comment ok`;
    });

    await check('github', 'notifications_list reads /notifications', async () => {
      if (!signedIn) throw new PrerequisiteError('blocked: account_sign_in failed');
      const res = await callFirst(client, ['notifications_list', 'list_notifications'], [{ limit: 20 }, {}], T);
      const items = listFrom(res.data, ['notifications', 'items']);
      assert(items.length >= 2, `expected >=2 notifications, got ${items.length}: ${textOf(res.data).slice(0, 200)}`);
      return `notifications=${items.length} unread=${res.data?.unreadCount ?? res.data?.unread_count ?? '?'}`;
    });

    // ---- providers ----
    const openaiId = 'fake-openai';
    let providerReady = false;
    await check('providers', 'upsert_model_provider (OpenAI-compatible -> fake LLM)', async () => {
      const res = await callFirst(
        client,
        ['upsert_model_provider'],
        [
          { id: openaiId, name: 'Fake OpenAI', kind: 'openai', baseUrl: fakes.llmUrl, apiKey: FAKE_LLM_API_KEY, models: ['fake-gpt', 'fake-gpt-mini'], enabled: true },
          { provider: { id: openaiId, name: 'Fake OpenAI', kind: 'openai', baseUrl: fakes.llmUrl, apiKey: FAKE_LLM_API_KEY, models: ['fake-gpt', 'fake-gpt-mini'], enabled: true } },
        ],
        T,
      );
      const provider = res.data?.provider ?? res.data;
      assert(provider?.id === openaiId, `unexpected provider id: ${textOf(res.data).slice(0, 300)}`);
      assert(!textOf(res.data).includes(FAKE_LLM_API_KEY), 'raw apiKey leaked in upsert_model_provider response');
      providerReady = true;
      return `provider=${provider.id} baseUrl=${provider.baseUrl ?? provider.base_url ?? '?'}`;
    });

    await check('providers', 'list_model_providers hides apiKey', async () => {
      if (!providerReady) throw new PrerequisiteError('blocked: upsert_model_provider failed');
      const res = await callFirst(client, ['list_model_providers'], [{}], T);
      const providers = listFrom(res.data, ['providers', 'items']);
      assert(providers.some((item) => item.id === openaiId), `provider ${openaiId} missing: ${textOf(res.data).slice(0, 300)}`);
      assert(!textOf(res.data).includes(FAKE_LLM_API_KEY), 'raw apiKey leaked in list_model_providers');
      return `providers=${providers.length}`;
    });

    await check('providers', 'test_model_provider connects to fake LLM /v1/models', async () => {
      if (!providerReady) throw new PrerequisiteError('blocked: upsert_model_provider failed');
      const res = await callFirst(client, ['test_model_provider'], [{ id: openaiId, provider_id: openaiId }], T);
      assert(res.data?.ok === true, `test_model_provider not ok: ${textOf(res.data).slice(0, 300)}`);
      return `ok=true models=${(res.data.models ?? []).join(',')}`;
    });

    await check('providers', 'list_provider_models returns remote fake models', async () => {
      if (!providerReady) throw new PrerequisiteError('blocked: upsert_model_provider failed');
      const res = await callFirst(client, ['list_provider_models'], [{ id: openaiId, provider_id: openaiId }], T);
      const models = (Array.isArray(res.data?.models) ? res.data.models : []).map((entry) => (typeof entry === 'string' ? entry : entry.id ?? entry.name));
      assert(models.includes('fake-gpt'), `models missing fake-gpt: ${textOf(res.data).slice(0, 300)}`);
      return `models=${models.join(',')} source=${res.data?.source ?? '?'}`;
    });

    const openaiModelId = `${openaiId}::fake-gpt`;
    await check('providers', 'list_models / set_active_model / get_active_model', async () => {
      if (!providerReady) throw new PrerequisiteError('blocked: upsert_model_provider failed');
      const list = await callFirst(client, ['list_models'], [{}], T);
      const models = listFrom(list.data, ['models', 'items']);
      assert(models.some((entry) => entry.id === openaiModelId || (entry.model === 'fake-gpt' && entry.providerId === openaiId)), `list_models missing ${openaiModelId}: ${textOf(list.data).slice(0, 400)}`);
      const set = await callFirst(client, ['set_active_model'], [{ modelId: openaiModelId, model_id: openaiModelId }], T);
      assert(textOf(set.data).includes(openaiModelId), `set_active_model unexpected: ${textOf(set.data).slice(0, 200)}`);
      const get = await callFirst(client, ['get_active_model'], [{}], T);
      assert(textOf(get.data).includes(openaiModelId), `get_active_model unexpected: ${textOf(get.data).slice(0, 200)}`);
      return `models=${models.length}, active=${openaiModelId}`;
    });

    // ---- chat (OpenAI-compatible) ----
    let chatSessionId = null;
    await check('chat-openai', 'create_session', async () => {
      const res = await callFirst(client, ['create_session'], [{ title: 'Verification chat' }, {}], T);
      chatSessionId = res.data?.session_id ?? res.data?.session?.id ?? res.data?.id ?? null;
      assert(typeof chatSessionId === 'string' && chatSessionId.length > 0, `no session id: ${textOf(res.data).slice(0, 200)}`);
      return `session=${chatSessionId}`;
    });

    await check('chat-openai', 'send_message streams deltas + tool_call/tool_result + message_completed', async () => {
      if (!chatSessionId) throw new PrerequisiteError('blocked: create_session failed');
      if (!providerReady) throw new PrerequisiteError('blocked: provider not configured');
      const before = fakes.llm.state.requests.filter((entry) => entry.path === '/v1/chat/completions').length;
      const { events, finished } = await runAndCollect(client, { session_id: chatSessionId, text: 'List the workspace files', model: openaiModelId }, Math.max(T, 30000));
      const summary = summarizeRun(events);
      assert(finished, `run did not finish; events=${summary.types.join(',')}`);
      assert(summary.errors.length === 0, `error event: ${textOf(summary.errors[0]).slice(0, 300)}`);
      assert(summary.types.includes('message_delta'), `missing message_delta; types=${summary.types.join(',')}`);
      assert(summary.types.includes('tool_call'), `missing tool_call; types=${summary.types.join(',')}`);
      assert(summary.types.includes('tool_result'), `missing tool_result; types=${summary.types.join(',')}`);
      const noWorkspace = summary.toolResults[0];
      assert(
        summary.toolResults.length > 0 && (noWorkspace?.success === true || typeof noWorkspace?.error === 'string' || typeof noWorkspace?.result?.error === 'string'),
        `tool_result carried neither success nor error: ${textOf(noWorkspace).slice(0, 200)}`,
      );
      assert(summary.types.includes('message_completed'), `missing message_completed; types=${summary.types.join(',')}`);
      assert(summary.deltas.includes(FAKE_STREAM_MARKER), `streamed text missing ${FAKE_STREAM_MARKER}: ${summary.deltas.slice(0, 200)}`);
      const requests = fakes.llm.state.requests.filter((entry) => entry.path === '/v1/chat/completions').slice(before);
      assert(requests.length >= 2, `expected >=2 LLM requests (tool round + final round), got ${requests.length}`);
      assert(requests[0].toolName, `first LLM request did not carry a tool call: ${textOf(requests[0])}`);
      assert(requests[requests.length - 1].usedTool === true, 'final LLM request did not include the tool result');
      const toolOutcome = noWorkspace?.success === true ? 'ok' : 'rejected-without-workspace';
      return `tool=${summary.toolCalls[0].toolName ?? '?'} result=${toolOutcome} deltas=${summary.types.filter((t) => t === 'message_delta').length} llmRequests=${requests.length}`;
    });

    await check('chat-openai', 'list_session_messages persists user, tool and assistant messages', async () => {
      if (!chatSessionId) throw new PrerequisiteError('blocked: create_session failed');
      const res = await callFirst(client, ['list_session_messages', 'get_session_messages'], [{ session_id: chatSessionId }], T);
      const messages = listFrom(res.data, ['messages', 'items']);
      assert(messages.some((m) => m.role === 'user' && String(m.content).includes('List the workspace files')), 'user message not persisted');
      assert(messages.some((m) => m.role === 'tool'), 'tool message not persisted');
      assert(messages.some((m) => m.role === 'assistant' && String(m.content).includes(FAKE_STREAM_MARKER)), 'assistant reply not persisted');
      return `messages=${messages.length}`;
    });

    await check('chat-openai', 'send_message with unknown model returns an explicit error', async () => {
      if (!chatSessionId) throw new PrerequisiteError('blocked: create_session failed');
      const res = await client.call('send_message', { session_id: chatSessionId, text: 'hello', model: 'missing-provider::no-such-model' }, T);
      if (isUnknownCommand(res)) throw new UnimplementedError('未实现: send_message');
      assert(!res.ok, 'expected unknown model to fail, but send_message succeeded');
      assert(/model|provider/i.test(res.error ?? ''), `error should mention model/provider: ${res.error}`);
      return `rejected: ${res.error} [${res.error_code}]`;
    });

    // ---- chat (Anthropic-compatible) ----
    const anthropicId = 'fake-anthropic';
    const anthropicModelId = `${anthropicId}::fake-claude`;
    await check('chat-anthropic', 'upsert_model_provider (Anthropic) + send_message streams tool_use round', async () => {
      const upsert = await callFirst(
        client,
        ['upsert_model_provider'],
        [
          { id: anthropicId, name: 'Fake Anthropic', kind: 'anthropic', baseUrl: fakes.llmRootUrl, apiKey: FAKE_LLM_API_KEY, models: ['fake-claude'], enabled: true },
          { provider: { id: anthropicId, name: 'Fake Anthropic', kind: 'anthropic', baseUrl: fakes.llmRootUrl, apiKey: FAKE_LLM_API_KEY, models: ['fake-claude'], enabled: true } },
        ],
        T,
      );
      assert(upsert.data?.provider?.id === anthropicId || upsert.data?.id === anthropicId, `anthropic provider upsert unexpected: ${textOf(upsert.data).slice(0, 200)}`);
      const session = await callFirst(client, ['create_session'], [{ title: 'Anthropic verification chat' }], T);
      const sessionId = session.data?.session_id ?? session.data?.session?.id ?? session.data?.id;
      assert(sessionId, `no session id: ${textOf(session.data).slice(0, 200)}`);
      const before = fakes.llm.state.requests.filter((entry) => entry.path === '/v1/messages').length;
      const { events, finished } = await runAndCollect(client, { session_id: sessionId, text: 'List the workspace files', model: anthropicModelId }, Math.max(T, 30000));
      const summary = summarizeRun(events);
      assert(finished, `run did not finish; events=${summary.types.join(',')}`);
      assert(summary.errors.length === 0, `error event: ${textOf(summary.errors[0]).slice(0, 300)}`);
      assert(summary.types.includes('tool_call') && summary.types.includes('tool_result'), `missing tool events; types=${summary.types.join(',')}`);
      const anthTool = summary.toolResults[0];
      assert(
        summary.toolResults.length > 0 && (anthTool?.success === true || typeof anthTool?.error === 'string' || typeof anthTool?.result?.error === 'string'),
        `tool_result carried neither success nor error: ${textOf(anthTool).slice(0, 200)}`,
      );
      assert(summary.types.includes('message_delta') && summary.deltas.includes(FAKE_STREAM_MARKER), `missing streamed marker: ${summary.deltas.slice(0, 200)}`);
      const requests = fakes.llm.state.requests.filter((entry) => entry.path === '/v1/messages').slice(before);
      assert(requests.length >= 2, `expected >=2 Anthropic requests, got ${requests.length}`);
      return `tool=${summary.toolCalls[0].toolName ?? '?'} anthropicRequests=${requests.length}`;
    });

    // ---- workspace ----
    let workspaceId = null;
    await check('workspace', 'workspaces.open opens a local directory', async () => {
      const res = await callFirst(
        client,
        ['workspaces.open', 'open_workspace', 'create_workspace'],
        [{ path: workspace.dir }, { path: workspace.dir, open: true }],
        T,
      );
      const data = res.data?.workspace ?? res.data;
      workspaceId = data?.id ?? res.data?.workspace_id ?? null;
      assert(typeof workspaceId === 'string' && workspaceId.length > 0, `no workspace id: ${textOf(res.data).slice(0, 300)}`);
      assert(textOf(res.data).includes(workspace.dir.replace(/\\/g, '\\\\')) || textOf(res.data).includes(workspace.dir), `response does not include workspace path: ${textOf(res.data).slice(0, 300)}`);
      return `workspace=${workspaceId} (${res.command})`;
    });

    await check('workspace', 'workspaces.list includes the opened workspace', async () => {
      if (!workspaceId) throw new PrerequisiteError('blocked: workspaces.open failed');
      const res = await callFirst(client, ['workspaces.list', 'list_workspaces'], [{}], T);
      const list = listFrom(res.data, ['workspaces', 'items']);
      assert(list.some((item) => item.id === workspaceId), `workspace ${workspaceId} missing: ${textOf(res.data).slice(0, 300)}`);
      return `workspaces=${list.length}`;
    });

    await check('workspace', 'workspaces.list_files / read_file return real file content', async () => {
      if (!workspaceId) throw new PrerequisiteError('blocked: workspaces.open failed');
      const list = await callFirst(
        client,
        ['workspaces.list_files', 'list_workspace_files', 'workspaces.list_workspace_directory', 'list_workspace_directory'],
        [
          { workspace_id: workspaceId, workspaceId, path: '' },
          { workspaceId, path: '' },
        ],
        T,
      );
      const entries = listFrom(list.data, ['entries', 'files', 'items']);
      assert(entries.some((entry) => (entry.name ?? entry.path) === 'hello.txt'), `entries missing hello.txt: ${textOf(list.data).slice(0, 300)}`);
      const read = await callFirst(
        client,
        ['workspaces.read_file', 'read_workspace_file', 'workspaces.read_workspace_text_file', 'read_workspace_text_file'],
        [
          { workspace_id: workspaceId, workspaceId, path: 'hello.txt' },
          { workspaceId, path: 'hello.txt' },
        ],
        T,
      );
      const content = read.data?.content ?? read.data?.text ?? '';
      assert(String(content).includes('hello from workspace'), `unexpected file content: ${textOf(read.data).slice(0, 300)}`);
      return `entries=${entries.length}, content=${String(content).trim().slice(0, 40)}`;
    });

    await check('workspace', 'workspaces.write_file writes to disk', async () => {
      if (!workspaceId) throw new PrerequisiteError('blocked: workspaces.open failed');
      const target = path.join(workspace.dir, 'verify-write.txt');
      createdFiles.push(target);
      const res = await callFirst(
        client,
        ['workspaces.write_file', 'write_workspace_file', 'workspaces.write_workspace_text_file', 'write_workspace_text_file'],
        [
          { workspace_id: workspaceId, workspaceId, path: 'verify-write.txt', content: 'written by verify-backend' },
          { workspaceId, path: 'verify-write.txt', content: 'written by verify-backend' },
        ],
        T,
      );
      assert(res.ok, 'write_file failed');
      await sleep(50);
      assert(fs.existsSync(target), 'written file missing on disk');
      assert(fs.readFileSync(target, 'utf8') === 'written by verify-backend', 'written content mismatch');
      return 'file written to disk';
    });

    await check('workspace', 'path traversal is rejected', async () => {
      if (!workspaceId) throw new PrerequisiteError('blocked: workspaces.open failed');
      const res = await client.call(
        'workspaces.read_file',
        { workspace_id: workspaceId, workspaceId, path: '../outside.txt' },
        T,
      );
      if (isUnknownCommand(res)) {
        const alt = await client.call('read_workspace_text_file', { workspace_id: workspaceId, path: '../outside.txt' }, T);
        if (isUnknownCommand(alt)) throw new UnimplementedError('未实现: workspace read file');
        assert(!alt.ok, 'path traversal was not rejected');
        return `rejected: ${alt.error} [${alt.error_code}]`;
      }
      assert(!res.ok, 'path traversal was not rejected');
      return `rejected: ${res.error} [${res.error_code}]`;
    });

    await check('workspace', 'get_workspace_changes reports modified/untracked files', async () => {
      if (!workspaceId) throw new PrerequisiteError('blocked: workspaces.open failed');
      if (!workspace.isGit) throw new PrerequisiteError('git is not available; temp workspace is not a git repository');
      fs.appendFileSync(path.join(workspace.dir, 'README.md'), '\nChanged by verify-backend.mjs\n', 'utf8');
      const res = await callFirst(
        client,
        ['workspaces.get_changes', 'get_workspace_changes'],
        [{ workspace_id: workspaceId, workspaceId }, { workspaceId }],
        T,
      );
      const flat = textOf(res.data);
      assert(flat.includes('README.md'), `changes missing README.md: ${flat.slice(0, 300)}`);
      return `changes reported (${res.command})`;
    });

    await check('workspace', 'terminal_create -> input -> terminal_output -> terminal_close', async () => {
      if (!workspaceId) throw new PrerequisiteError('blocked: workspaces.open failed');
      const created = await callFirst(
        client,
        ['terminal_create', 'create_terminal'],
        [
          { workspace_id: workspaceId, workspaceId, cwd: workspace.dir, cols: 80, rows: 24 },
          { workspaceId, cwd: workspace.dir },
        ],
        T,
      );
      const data = created.data ?? {};
      const terminalId = data.terminal_id ?? data.terminalId ?? data.ptyId ?? data.pty_id ?? data.id;
      assert(terminalId, `no terminal id: ${textOf(data).slice(0, 200)}`);
      const mark = client.frames.length;
      const send = await client.call(
        'terminal_input',
        { terminal_id: terminalId, terminalId, pty_id: terminalId, data: 'echo hello-term\r', input: 'echo hello-term\r' },
        T,
      );
      if (!send.ok) throw new Error(`terminal_input failed: ${send.error} [${send.error_code}]`);
      const outputFrame = await client.waitFor(
        (frame) =>
          (frame.type === 'terminal_output' || (frame.type === 'terminal_event' && frame.event?.type === 'output')) &&
          (frame.terminal_id === terminalId || frame.terminalId === terminalId || frame.ptyId === terminalId || frame.pty_id === terminalId || !frame.terminal_id) &&
          textOf(frame).includes('hello-term'),
        12000,
        mark,
      ).catch(async () => {
        const slice = client.frames.slice(mark);
        throw new Error(`no terminal_output with hello-term; frames=${slice.map((f) => f.type).join(',')}`);
      });
      await client.call('terminal_close', { terminal_id: terminalId, terminalId, pty_id: terminalId }, 5000);
      return `terminal=${terminalId} output=${textOf(outputFrame).slice(0, 80)}`;
    });

    await check('workspace', 'send_message with workspaceId runs list_dir tool against the workspace', async () => {
      if (!workspaceId) throw new PrerequisiteError('blocked: workspaces.open failed');
      if (!providerReady) throw new PrerequisiteError('blocked: provider not configured');
      const session = await callFirst(client, ['create_session'], [{ title: 'Workspace verification chat', workspace_id: workspaceId, workspaceId }], T);
      const sessionId = session.data?.session_id ?? session.data?.session?.id ?? session.data?.id;
      assert(sessionId, `no session id: ${textOf(session.data).slice(0, 200)}`);
      const { events, finished } = await runAndCollect(client, { session_id: sessionId, text: 'List files in the workspace', model: openaiModelId, workspace_id: workspaceId, workspaceId }, Math.max(T, 30000));
      const summary = summarizeRun(events);
      assert(finished, `run did not finish; events=${summary.types.join(',')}`);
      assert(summary.errors.length === 0, `error event: ${textOf(summary.errors[0]).slice(0, 300)}`);
      const resultText = textOf(summary.toolResults);
      assert(summary.toolResults.length > 0 && summary.toolResults[0].success === true, `tool_result not successful: ${resultText.slice(0, 300)}`);
      assert(resultText.includes('hello.txt') || resultText.includes('README.md'), `tool_result does not list workspace files: ${resultText.slice(0, 300)}`);
      return `tool=${summary.toolCalls[0]?.toolName ?? '?'} result=${resultText.slice(0, 120)}`;
    });

    exitCode = results.some((item) => item.status === 'fail') ? 1 : 0;
  } catch (err) {
    record('runner', 'verification run completed', 'fail', err instanceof Error ? err.message : String(err));
    exitCode = 1;
  } finally {
    try {
      socket?.close();
    } catch {
      // ignore
    }
    if (child) {
      try {
        child.kill();
      } catch {
        // ignore
      }
      await sleep(300);
    }
    if (fakes) await fakes.close().catch(() => {});
    if (!options.keepTemp) {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
      try {
        fs.rmSync(workspace.dir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    } else {
      console.log(`[verify] kept temp dir=${tempDir} workspace=${workspace.dir}`);
    }
  }

  const counts = results.reduce(
    (acc, item) => {
      acc[item.status] = (acc[item.status] ?? 0) + 1;
      return acc;
    },
    { pass: 0, fail: 0, unimplemented: 0, skipped: 0 },
  );
  console.log('');
  console.log(`Summary: ${counts.pass} passed, ${counts.fail} failed, ${counts.unimplemented} unimplemented, ${counts.skipped} skipped`);
  if (options.json) console.log(JSON.stringify({ result: exitCode === 0 ? 'pass' : 'fail', counts, results }, null, 2));
  console.log(exitCode === 0 ? 'RESULT: PASS' : 'RESULT: FAIL');
  process.exit(exitCode);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

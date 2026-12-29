import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  FAKE_GITHUB_TOKEN,
  FAKE_REJECTED_TOKENS,
  FAKE_STREAM_MARKER,
  createFakeGithubServer,
  createFakeLlmServer,
} from '../scripts/dev-fakes.mjs';

interface FakeServerHandle {
  port: number;
  url: string;
  close: () => Promise<void>;
}

interface FakeLlmHandle extends FakeServerHandle {
  v1Url: string;
  state: { requests: Array<Record<string, unknown>> };
}

interface SseBlock {
  event: string | null;
  data: string;
}

function parseSse(text: string): SseBlock[] {
  const blocks: SseBlock[] = [];
  for (const raw of text.split(/\r?\n\r?\n/)) {
    if (!raw.trim()) continue;
    let event: string | null = null;
    const dataLines: string[] = [];
    for (const line of raw.split(/\r?\n/)) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
    }
    if (dataLines.length > 0) blocks.push({ event, data: dataLines.join('\n') });
  }
  return blocks;
}

const authHeaders = { authorization: `Bearer ${FAKE_GITHUB_TOKEN}` };

describe('dev-fakes: fake GitHub REST/OAuth server', () => {
  let github: FakeServerHandle;

  beforeAll(async () => {
    github = (await createFakeGithubServer({ port: 0 })) as FakeServerHandle;
  });

  afterAll(async () => {
    await github.close();
  });

  const api = (path: string, init?: RequestInit, base = github.url) => fetch(`${base}${path}`, init);

  it('rejects requests without Authorization and with rejected tokens', async () => {
    const missing = await api('/user');
    expect(missing.status).toBe(401);
    for (const bad of FAKE_REJECTED_TOKENS) {
      const res = await api('/user', { headers: { authorization: `Bearer ${bad}` } });
      expect(res.status).toBe(401);
    }
  });

  it('serves /user, /user/emails, /user/orgs and the /api/v3 prefix', async () => {
    const user = await (await api('/user', { headers: authHeaders })).json();
    expect(user.login).toBe('octocat');
    expect(user.name).toBe('The Octocat');
    const emails = await (await api('/user/emails', { headers: authHeaders })).json();
    expect(emails.some((entry: { primary: boolean }) => entry.primary)).toBe(true);
    const orgs = await (await api('/user/orgs', { headers: authHeaders })).json();
    expect(orgs.map((org: { login: string }) => org.login)).toContain('acme');
    const prefixed = await api('/api/v3/user', { headers: authHeaders });
    expect(prefixed.status).toBe(200);
    expect((await prefixed.json()).login).toBe('octocat');
  });

  it('lists repositories and repository metadata', async () => {
    const repos = await (await api('/user/repos?sort=updated&per_page=100', { headers: authHeaders })).json();
    const names = repos.map((repo: { full_name: string }) => repo.full_name);
    expect(names).toContain('octocat/hello-world');
    expect(names).toContain('acme/widgets');
    const repo = await (await api('/repos/octocat/hello-world', { headers: authHeaders })).json();
    expect(repo.default_branch).toBe('main');
    const missing = await api('/repos/octocat/does-not-exist', { headers: authHeaders });
    expect(missing.status).toBe(404);
  });

  it('serves branches, commits (by sha and branch name), trees and contents', async () => {
    const branches = await (await api('/repos/octocat/hello-world/branches', { headers: authHeaders })).json();
    expect(branches.map((branch: { name: string }) => branch.name)).toEqual(['main', 'feature/greeting']);
    const commits = await (await api('/repos/octocat/hello-world/commits', { headers: authHeaders })).json();
    expect(commits.length).toBeGreaterThan(0);
    const byBranch = await api('/repos/octocat/hello-world/commits/main', { headers: authHeaders });
    expect(byBranch.status).toBe(200);
    const commit = await byBranch.json();
    expect(commit.sha).toHaveLength(40);
    const tree = await (await api('/repos/octocat/hello-world/git/trees/main?recursive=1', { headers: authHeaders })).json();
    expect(tree.tree.some((entry: { path: string }) => entry.path === 'README.md')).toBe(true);
    const readme = await (await api('/repos/octocat/hello-world/contents/README.md', { headers: authHeaders })).json();
    expect(readme.encoding).toBe('base64');
    expect(Buffer.from(readme.content, 'base64').toString('utf8')).toContain('hello-world');
    const dir = await (await api('/repos/octocat/hello-world/contents/src', { headers: authHeaders })).json();
    expect(dir.map((entry: { name: string }) => entry.name)).toEqual(['greeting.ts', 'index.ts']);
  });

  it('serves pulls with files, reviews and comments, and creates/merges pulls', async () => {
    const open = await (await api('/repos/octocat/hello-world/pulls', { headers: authHeaders })).json();
    expect(open.map((pull: { number: number }) => pull.number)).toEqual([1]);
    const all = await (await api('/repos/octocat/hello-world/pulls?state=all', { headers: authHeaders })).json();
    expect(all.map((pull: { number: number }) => pull.number)).toEqual([1, 2]);
    const detail = await (await api('/repos/octocat/hello-world/pulls/1', { headers: authHeaders })).json();
    expect(detail.title).toBe('Add greeting helper');
    const files = await (await api('/repos/octocat/hello-world/pulls/1/files', { headers: authHeaders })).json();
    expect(files[0].filename).toBe('src/greeting.ts');
    const reviews = await (await api('/repos/octocat/hello-world/pulls/1/reviews', { headers: authHeaders })).json();
    expect(reviews[0].state).toBe('COMMENTED');
    const reviewComments = await (await api('/repos/octocat/hello-world/pulls/1/comments', { headers: authHeaders })).json();
    expect(reviewComments[0].path).toBe('src/greeting.ts');
    const issueComments = await (await api('/repos/octocat/hello-world/issues/1/comments', { headers: authHeaders })).json();
    expect(issueComments[0].body).toContain('take this one');

    const created = await api('/repos/octocat/hello-world/pulls', {
      method: 'POST',
      headers: { ...authHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Fake PR', head: 'feature/fake', base: 'main', body: 'Body' }),
    });
    expect(created.status).toBe(201);
    const pull = await created.json();
    expect(pull.number).toBe(3);
    const merged = await (
      await api(`/repos/octocat/hello-world/pulls/${pull.number}/merge`, {
        method: 'PUT',
        headers: { ...authHeaders, 'content-type': 'application/json' },
        body: JSON.stringify({ merge_method: 'squash' }),
      })
    ).json();
    expect(merged.merged).toBe(true);
  });

  it('serves issues and handles create/patch/comment/label/assignee mutations', async () => {
    const open = await (await api('/repos/octocat/hello-world/issues', { headers: authHeaders })).json();
    expect(open.map((issue: { number: number }) => issue.number)).toEqual([1, 2]);
    const all = await (await api('/repos/octocat/hello-world/issues?state=all', { headers: authHeaders })).json();
    expect(all.map((issue: { number: number }) => issue.number)).toEqual([1, 2, 3]);
    const detail = await (await api('/repos/octocat/hello-world/issues/1', { headers: authHeaders })).json();
    expect(detail.title).toBe('Greeting helper should handle empty names');

    const createdRes = await api('/repos/octocat/hello-world/issues', {
      method: 'POST',
      headers: { ...authHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'New issue', body: 'Body', labels: ['bug', 'triage'] }),
    });
    expect(createdRes.status).toBe(201);
    const created = await createdRes.json();
    expect(created.number).toBe(4);
    expect(created.labels.map((entry: { name: string }) => entry.name)).toEqual(['bug', 'triage']);

    const patched = await (
      await api('/repos/octocat/hello-world/issues/4', {
        method: 'PATCH',
        headers: { ...authHeaders, 'content-type': 'application/json' },
        body: JSON.stringify({ title: 'Updated title', state: 'closed', assignees: ['hubot'] }),
      })
    ).json();
    expect(patched.title).toBe('Updated title');
    expect(patched.state).toBe('closed');
    expect(patched.assignees[0].login).toBe('hubot');

    const commentRes = await api('/repos/octocat/hello-world/issues/4/comments', {
      method: 'POST',
      headers: { ...authHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({ body: 'A comment' }),
    });
    expect(commentRes.status).toBe(201);
    const comment = await commentRes.json();
    expect(comment.body).toBe('A comment');
    const comments = await (await api('/repos/octocat/hello-world/issues/4/comments', { headers: authHeaders })).json();
    expect(comments).toHaveLength(1);

    const labels = await (
      await api('/repos/octocat/hello-world/issues/4/labels', {
        method: 'PUT',
        headers: { ...authHeaders, 'content-type': 'application/json' },
        body: JSON.stringify({ labels: ['enhancement'] }),
      })
    ).json();
    expect(labels.map((entry: { name: string }) => entry.name)).toEqual(['enhancement']);
  });

  it('serves notifications, search and mutation endpoints', async () => {
    const notifications = await (await api('/notifications?all=true', { headers: authHeaders })).json();
    expect(notifications).toHaveLength(3);
    const unreadOnly = await (await api('/notifications', { headers: authHeaders })).json();
    expect(unreadOnly).toHaveLength(2);
    await api('/notifications/threads/notif-1', { method: 'PATCH', headers: authHeaders });
    const afterPatch = await (await api('/notifications', { headers: authHeaders })).json();
    expect(afterPatch).toHaveLength(1);
    await api('/notifications', { method: 'PUT', headers: authHeaders });
    expect(await (await api('/notifications', { headers: authHeaders })).json()).toHaveLength(0);

    const issues = await (await api('/search/issues?q=greeting', { headers: authHeaders })).json();
    expect(issues.items.some((item: { title: string }) => item.title === 'Add greeting helper')).toBe(true);
    const prsOnly = await (await api('/search/issues?q=greeting+is:pr', { headers: authHeaders })).json();
    expect(prsOnly.items.every((item: { pull_request?: unknown }) => Boolean(item.pull_request))).toBe(true);
    const repos = await (await api('/search/repositories?q=widget', { headers: authHeaders })).json();
    expect(repos.items.map((repo: { full_name: string }) => repo.full_name)).toEqual(['acme/widgets']);

    const createRepo = await api('/user/repos', {
      method: 'POST',
      headers: { ...authHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'brand-new', description: 'Created in test' }),
    });
    expect(createRepo.status).toBe(201);
    const createdRepo = await createRepo.json();
    expect(createdRepo.full_name).toBe('octocat/brand-new');

    const missing = await api('/no/such/route', { headers: authHeaders });
    expect(missing.status).toBe(404);
  });

  it('implements the OAuth device flow (pending then authorized)', async () => {
    const start = await api('/login/device/code', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'client_id=fake-client&scope=repo',
    });
    const grant = await start.json();
    expect(grant.device_code).toBeTruthy();
    expect(grant.user_code).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}$/);
    expect(grant.verification_uri).toContain('/login/device');

    const pollBody = `client_id=fake-client&device_code=${grant.device_code}&grant_type=urn:ietf:params:oauth:grant-type:device_code`;
    const first = await (
      await api('/login/oauth/access_token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: pollBody })
    ).json();
    expect(first.error).toBe('authorization_pending');
    const second = await (
      await api('/login/oauth/access_token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: pollBody })
    ).json();
    expect(second.access_token).toBeTruthy();
    expect(second.token_type).toBe('bearer');

    const unknown = await (
      await api('/login/oauth/access_token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: 'client_id=fake-client&device_code=missing',
      })
    ).json();
    expect(unknown.error).toBe('expired_token');
  });
});

describe('dev-fakes: fake LLM server (OpenAI + Anthropic compatible)', () => {
  let llm: FakeLlmHandle;

  beforeAll(async () => {
    llm = (await createFakeLlmServer({ port: 0 })) as FakeLlmHandle;
  });

  afterAll(async () => {
    await llm.close();
  });

  const postJson = (path: string, body: unknown) =>
    fetch(`${llm.v1Url}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer sk-test' },
      body: JSON.stringify(body),
    });

  it('lists models on GET /v1/models', async () => {
    const body = await (await fetch(`${llm.v1Url}/models`)).json();
    expect(body.data.map((entry: { id: string }) => entry.id)).toEqual(['fake-gpt', 'fake-gpt-mini', 'fake-claude']);
  });

  it('OpenAI chat completions stream text with SSE chunks and [DONE]', async () => {
    const res = await postJson('/chat/completions', {
      model: 'fake-gpt',
      stream: true,
      messages: [{ role: 'user', content: 'hello there' }],
    });
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    const blocks = parseSse(await res.text());
    expect(blocks[blocks.length - 1].data).toBe('[DONE]');
    const chunks = blocks
      .filter((block) => block.data !== '[DONE]')
      .map((block) => JSON.parse(block.data));
    const text = chunks.map((chunk) => chunk.choices[0].delta.content ?? '').join('');
    expect(text).toContain(FAKE_STREAM_MARKER);
    expect(text).toContain('hello there');
    expect(chunks.length).toBeGreaterThan(1);
  });

  it('OpenAI returns one tool_call when tools are provided, then text after the tool result', async () => {
    const tools = [{ type: 'function', function: { name: 'list_dir', description: 'List', parameters: { type: 'object', properties: {} } } }];
    const first = await postJson('/chat/completions', {
      model: 'fake-gpt',
      stream: true,
      messages: [{ role: 'user', content: 'list files' }],
      tools,
    });
    const firstBlocks = parseSse(await first.text()).filter((block) => block.data !== '[DONE]');
    const firstChunks = firstBlocks.map((block) => JSON.parse(block.data));
    const callDelta = firstChunks.flatMap((chunk) => chunk.choices[0].delta.tool_calls ?? []);
    expect(callDelta[0].function.name).toBe('list_dir');
    const args = callDelta.map((entry) => entry.function?.arguments ?? '').join('');
    expect(JSON.parse(args)).toEqual({ path: '.' });
    expect(firstChunks[firstChunks.length - 1].choices[0].finish_reason).toBe('tool_calls');

    const second = await postJson('/chat/completions', {
      model: 'fake-gpt',
      stream: true,
      messages: [
        { role: 'user', content: 'list files' },
        { role: 'assistant', content: null, tool_calls: [{ id: 'call_fake_1', type: 'function', function: { name: 'list_dir', arguments: args } }] },
        { role: 'tool', tool_call_id: 'call_fake_1', content: 'README.md' },
      ],
      tools,
    });
    const secondChunks = parseSse(await second.text())
      .filter((block) => block.data !== '[DONE]')
      .map((block) => JSON.parse(block.data));
    expect(secondChunks.flatMap((chunk) => chunk.choices[0].delta.tool_calls ?? [])).toHaveLength(0);
    const text = secondChunks.map((chunk) => chunk.choices[0].delta.content ?? '').join('');
    expect(text).toContain('Tool result received');
    expect(text).toContain(FAKE_STREAM_MARKER);
  });

  it('OpenAI non-stream returns a JSON completion and honours tool_choice none', async () => {
    const json = await (
      await postJson('/chat/completions', { model: 'fake-gpt', stream: false, messages: [{ role: 'user', content: 'hi' }] })
    ).json();
    expect(json.object).toBe('chat.completion');
    expect(json.choices[0].message.content).toContain(FAKE_STREAM_MARKER);

    const noTool = await (
      await postJson('/chat/completions', {
        model: 'fake-gpt',
        stream: true,
        messages: [{ role: 'user', content: 'hi' }],
        tools: [{ type: 'function', function: { name: 'list_dir' } }],
        tool_choice: 'none',
      })
    ).text();
    const chunks = parseSse(noTool)
      .filter((block) => block.data !== '[DONE]')
      .map((block) => JSON.parse(block.data));
    expect(chunks.flatMap((chunk) => chunk.choices[0].delta.tool_calls ?? [])).toHaveLength(0);
    expect(chunks.map((chunk) => chunk.choices[0].delta.content ?? '').join('')).toContain(FAKE_STREAM_MARKER);
  });

  it('Anthropic messages stream text events', async () => {
    const res = await postJson('/messages', {
      model: 'fake-claude',
      max_tokens: 256,
      stream: true,
      messages: [{ role: 'user', content: [{ type: 'text', text: 'hello claude' }] }],
    });
    const blocks = parseSse(await res.text());
    const events = blocks.map((block) => ({ event: block.event, payload: JSON.parse(block.data) }));
    expect(events[0].event).toBe('message_start');
    expect(events[events.length - 1].event).toBe('message_stop');
    const text = events
      .filter((entry) => entry.payload.type === 'content_block_delta')
      .map((entry) => entry.payload.delta.text ?? '')
      .join('');
    expect(text).toContain(FAKE_STREAM_MARKER);
    expect(text).toContain('hello claude');
    const stop = events.find((entry) => entry.payload.type === 'message_delta');
    expect(stop?.payload.delta.stop_reason).toBe('end_turn');
  });

  it('Anthropic returns one tool_use with partial JSON, then text after tool_result', async () => {
    const tools = [{ name: 'write_file', description: 'Write', input_schema: { type: 'object', properties: {} } }];
    const first = await postJson('/messages', {
      model: 'fake-claude',
      max_tokens: 256,
      stream: true,
      messages: [{ role: 'user', content: [{ type: 'text', text: 'write a file' }] }],
      tools,
    });
    const events = parseSse(await first.text()).map((block) => ({ event: block.event, payload: JSON.parse(block.data) }));
    const start = events.find((entry) => entry.payload.type === 'content_block_start');
    expect(start?.payload.content_block.type).toBe('tool_use');
    expect(start?.payload.content_block.name).toBe('write_file');
    const partials = events
      .filter((entry) => entry.payload.type === 'content_block_delta' && entry.payload.delta.type === 'input_json_delta')
      .map((entry) => entry.payload.delta.partial_json);
    expect(partials.length).toBeGreaterThan(1);
    expect(JSON.parse(partials.join(''))).toEqual({ path: 'fake-llm-output.txt', content: 'written by the fake LLM tool call\n' });
    const stop = events.find((entry) => entry.payload.type === 'message_delta');
    expect(stop?.payload.delta.stop_reason).toBe('tool_use');

    const second = await postJson('/messages', {
      model: 'fake-claude',
      max_tokens: 256,
      stream: true,
      tools,
      messages: [
        { role: 'user', content: [{ type: 'text', text: 'write a file' }] },
        { role: 'assistant', content: [{ type: 'tool_use', id: 'toolu_fake_1', name: 'write_file', input: {} }] },
        { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_fake_1', content: 'ok' }] },
      ],
    });
    const secondEvents = parseSse(await second.text()).map((block) => ({ event: block.event, payload: JSON.parse(block.data) }));
    const text = secondEvents
      .filter((entry) => entry.payload.type === 'content_block_delta')
      .map((entry) => entry.payload.delta.text ?? '')
      .join('');
    expect(text).toContain('Tool result received');
    expect(text).toContain(FAKE_STREAM_MARKER);
  });

  it('Anthropic non-stream returns a JSON message', async () => {
    const json = await (
      await postJson('/messages', { model: 'fake-claude', stream: false, messages: [{ role: 'user', content: 'hi' }] })
    ).json();
    expect(json.type).toBe('message');
    expect(json.content[0].type).toBe('text');
    expect(json.content[0].text).toContain(FAKE_STREAM_MARKER);
    expect(json.stop_reason).toBe('end_turn');

    const withTool = await (
      await postJson('/messages', {
        model: 'fake-claude',
        stream: false,
        messages: [{ role: 'user', content: 'hi' }],
        tools: [{ name: 'list_dir', input_schema: { type: 'object' } }],
      })
    ).json();
    expect(withTool.stop_reason).toBe('tool_use');
    expect(withTool.content[0].type).toBe('tool_use');
    expect(withTool.content[0].name).toBe('list_dir');
  });
});

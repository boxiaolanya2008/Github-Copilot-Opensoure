#!/usr/bin/env node
// Round-8 visual QA CDP capture (Node 24 global WebSocket, no extra deps).
// Usage: node docs/qa/round8/capture-round8.mjs <baseUrl> <outDir> [backendPort]
// Expects the seeded QA database from docs/qa/round8/seed-round8.mjs and a backend serving it.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const positional = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const baseUrl = positional[0] || 'http://localhost:5458';
const outDir = path.resolve(positional[1] || import.meta.dirname);
const backendPort = Number(positional[2] || process.env.BACKEND_PORT || 7926);

fs.mkdirSync(outDir, { recursive: true });
const report = { baseUrl, backendPort, startedAt: new Date().toISOString(), checks: {}, consoleErrors: {} };

const edgeCandidates = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/microsoft-edge',
  '/usr/bin/google-chrome',
];
const edge = edgeCandidates.find((p) => fs.existsSync(p));
if (!edge) {
  console.error('No Edge/Chrome executable found');
  process.exit(1);
}

const port = 9560 + Math.floor(Math.random() * 200);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'copilot-r8-cdp-'));
const child = spawn(
  edge,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    '--window-size=1600,1000',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getTarget() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(200);
  }
  throw new Error('CDP target not available');
}

const wsUrl = await getTarget();
const socket = new WebSocket(wsUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve);
  socket.addEventListener('error', reject);
});
let seq = 0;
const pending = new Map();
let logs = [];
const sseRequests = [];
socket.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  } else if (msg.method === 'Network.requestWillBeSent') {
    const url = msg.params?.request?.url ?? '';
    if (/\/events(\?|$)|\/sse(\?|$)/.test(url)) sseRequests.push(`${msg.params.request.method} ${url}`);
  } else if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    logs.push(`exception: ${d.text} ${d.exception?.description ?? ''}`.trim());
  } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    logs.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
  }
});
function send(method, params = {}) {
  seq += 1;
  const id = seq;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      resolve({ timeout: true, method });
    }, 30000);
    pending.set(id, (msg) => {
      clearTimeout(timer);
      resolve(msg);
    });
  });
}
async function evaluate(expression) {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (res.timeout) throw new Error('CDP evaluate timeout');
  if (res.result?.exceptionDetails) throw new Error(res.result.exceptionDetails.text);
  return res.result?.result?.value;
}
async function navigate(url, waitMs = 2500) {
  logs = [];
  await send('Page.navigate', { url });
  await sleep(waitMs);
}
async function shot(name) {
  let res = await send('Page.captureScreenshot', { format: 'png' });
  for (let attempt = 0; attempt < 2 && !res.result?.data; attempt += 1) {
    await sleep(800);
    res = await send('Page.captureScreenshot', { format: 'png' });
  }
  if (!res.result?.data) {
    console.log(`shot ${name} FAILED`, JSON.stringify(res).slice(0, 200));
    return;
  }
  const file = path.join(outDir, name);
  fs.writeFileSync(file, Buffer.from(res.result.data, 'base64'));
  console.log(`shot ${name} ${fs.statSync(file).size} bytes`);
}
async function waitFor(expression, timeoutMs = 10000, intervalMs = 200) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if (await evaluate(expression)) return true;
    } catch {}
    await sleep(intervalMs);
  }
  return false;
}
function flushLogs(tag) {
  report.consoleErrors[tag] = logs.slice();
  if (logs.length > 0) console.log(`logs[${tag}]`, JSON.stringify(logs));
}

const MEASURE_CHAT = `(() => {
  const squash = (value) => (value || '').replace(/\\s+/g, ' ').trim();
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
  };
  const body = document.querySelector('[data-testid="conversation-body"]');
  const all = [...document.querySelectorAll('*')];
  const byClass = (pattern) => [...new Set(all.filter((el) => typeof el.className === 'string' && pattern.test(el.className)).map((el) => el.className))].slice(0, 12);
  const groups = [...document.querySelectorAll('[data-testid="tool-call-group"]')].map((group) => {
    const trigger = group.querySelector('[data-testid="tool-call-group-header"], button[aria-expanded], [data-disclosure-row-button], [role="button"]') || group.firstElementChild;
    const panel = group.querySelector('[data-testid="tool-call-group-panel"]');
    return {
      testid: group.getAttribute('data-testid'),
      text: squash(group.innerText).slice(0, 400),
      triggerText: squash(trigger?.innerText).slice(0, 300),
      triggerTag: trigger?.tagName ?? null,
      expanded: trigger?.getAttribute('aria-expanded') ?? null,
      hasPanel: Boolean(panel),
      panelClass: panel ? panel.className : null,
      panelBorderLeft: panel ? getComputedStyle(panel).borderLeft : null,
      rect: rect(group),
      memberCount: group.querySelectorAll('[data-disclosure-row-button], [data-testid$="-tool-call"], [data-testid="tool-call-row"]').length,
    };
  });
  const rows = [...document.querySelectorAll('[data-disclosure-row-button]')].map((button) => {
    const card = button.closest('[data-testid$="-tool-call"], [data-testid="tool-call-row"], li, div');
    const label = squash(button.innerText);
    const scope = button.parentElement ? button.parentElement.parentElement || button.parentElement : document.body;
    const text = squash(scope.innerText);
    const classes = [...scope.querySelectorAll('div, span, code, pre, td')]
      .map((el) => (typeof el.className === 'string' ? el.className : ''))
      .filter((c) => /diffBlob|diff-|line-num|lineNum|highlight|hl-|border-l|border-muted/.test(c));
    return {
      label: label.slice(0, 160),
      expanded: button.getAttribute('aria-expanded'),
      testid: card ? card.getAttribute('data-testid') : null,
      hasMeta: Boolean(scope.querySelector('[data-testid="tool-call-meta"], [data-testid="tool-card-meta"], [data-testid="tool-call-footer"]')),
      hasMetaText: /Started|Duration|Output/.test(text),
      metaText: (text.match(/(Started[^·]*(?:·[^ ]+)?|Duration\\s+\\S+|Output\\s+[\\d.]+\\s*[A-Za-z]*)/g) || []).slice(0, 6),
      hasCopyButton: Boolean(scope.querySelector('[data-testid="tool-card-copy"], [data-testid="tool-code-view-copy"], [aria-label*="Copy" i], button[title*="Copy" i]')),
      hasLineNumbers: Boolean(scope.querySelector('[class*="lineNum"], [class*="line-num"], [data-line-number], .diff-cell-old, .diff-cell-new')),
      hasCodeView: Boolean(scope.querySelector('[data-testid="tool-code-view"]')),
      hasStreamingBadge: Boolean(scope.querySelector('[data-testid="tool-card-streaming"]')),
      textSample: text.slice(0, 300),
      hasHighlightTokens: Boolean(scope.querySelector('[class*="tok-"]')),
      diffRowCount: scope.querySelectorAll('[class*="bg-diffBlob-addLine"], [class*="bg-diffBlob-delLine"]').length,
      classes: [...new Set(classes)].slice(0, 10),
    };
  });
  const thoughtRows = all
    .filter((el) => el.children.length === 0 && /^(Thought for \\d+s|Thinking)$/.test(squash(el.innerText)))
    .map((el) => ({ text: squash(el.innerText), className: typeof el.className === 'string' ? el.className : '' }));
  const connectors = all
    .filter((el) => typeof el.className === 'string' && /border-l/.test(el.className))
    .map((el) => {
      const cs = getComputedStyle(el);
      return {
        className: el.className,
        borderLeftWidth: cs.borderLeftWidth,
        borderLeftStyle: cs.borderLeftStyle,
        borderLeftColor: cs.borderLeftColor,
        paddingLeft: cs.paddingLeft,
        rect: rect(el),
      };
    });
  const footers = all
    .filter((el) => /^(Started|Duration|Output)\\b/.test(squash(el.innerText)) && el.children.length <= 6 && squash(el.innerText).length < 220)
    .map((el) => ({ testid: el.getAttribute('data-testid'), text: squash(el.innerText).slice(0, 200), rect: rect(el) }));
  return {
    url: location.pathname + location.search,
    bodyText: squash(body?.innerText).slice(0, 1500),
    groupCount: groups.length,
    groups,
    rowCount: rows.length,
    rows,
    thoughtRows,
    connectors,
    footers,
    connectorClasses: byClass(/border-l/),
    diffClasses: byClass(/diffBlob|diff-/),
    highlightClasses: byClass(/highlight|color-fg-syntax|text-code/),
    toolGroupTestIds: [...new Set(all.map((el) => el.getAttribute('data-testid')).filter((id) => id && /group|meta|footer|connector|line-diff|stream/i.test(id)))],
  };
})()`;

async function runGroups() {
  const checks = {};
  await navigate(`${baseUrl}/chats/sess_r8_groups`, 5000);
  const groupsReady = `document.querySelectorAll('[data-testid="tool-call-group"], [data-disclosure-row-button]').length >= 2`;
  let loaded = await waitFor(groupsReady, 20000);
  if (!loaded) {
    await navigate(`${baseUrl}/chats/sess_r8_groups`, 6000);
    loaded = await waitFor(groupsReady, 20000);
  }
  checks.loaded = loaded;
  await sleep(1000);
  checks.collapsed = await evaluate(MEASURE_CHAT);
  await shot('groups-collapsed.png');

  const expandGroup = await evaluate(`(() => {
    const group = document.querySelector('[data-testid="tool-call-group"]');
    if (!group) return false;
    const trigger = group.querySelector('button[aria-expanded], [data-disclosure-row-button], [role="button"]') || group.firstElementChild;
    if (trigger && trigger.getAttribute('aria-expanded') !== 'true') trigger.click();
    group.scrollIntoView({ block: 'start' });
    return true;
  })()`);
  checks.expandGroup = expandGroup;
  await sleep(600);
  checks.groupExpanded = await evaluate(MEASURE_CHAT);
  await shot('group-expanded.png');

  const expandCard = (label) => evaluate(`(() => {
    const buttons = [...document.querySelectorAll('[data-disclosure-row-button]')];
    const button = buttons.find((el) => (el.innerText || '').replace(/\\s+/g, ' ').includes(${JSON.stringify(label)}));
    if (!button) return false;
    if (button.getAttribute('aria-expanded') !== 'true') button.click();
    button.scrollIntoView({ block: 'center' });
    return true;
  })()`);
  const collapseAll = () => evaluate(`(() => {
    for (const button of document.querySelectorAll('[data-disclosure-row-button]')) {
      if (button.getAttribute('aria-expanded') === 'true') button.click();
    }
  })()`);

  for (const [label, file] of [
    ['npm test', 'tool-bash-expanded.png'],
    ['Get-ChildItem', 'tool-powershell-expanded.png'],
    ['View app.ts', 'tool-view-expanded.png'],
    ['Create index.html', 'tool-create-expanded.png'],
  ]) {
    await collapseAll();
    await sleep(300);
    const clicked = await expandCard(label);
    await sleep(700);
    checks[`expanded:${label}`] = { clicked, ...(await evaluate(MEASURE_CHAT)) };
    await shot(file);
  }
  flushLogs('groups');
  report.checks.groups = checks;
}

async function runStreaming() {
  const checks = {};
  await navigate('about:blank', 200);
  await navigate(`${baseUrl}/chats/sess_r8_streaming`, 5000);
  const loaded = await waitFor(`document.querySelectorAll('[data-testid="tool-call-group"], [data-disclosure-row-button]').length >= 1`, 20000);
  checks.loaded = loaded;
  await sleep(1200);
  checks.frame0 = await evaluate(MEASURE_CHAT);
  await shot('streaming-frame-0.png');

  checks.expandStreamingGroup = await evaluate(`(() => {
    const header = document.querySelector('[data-testid="tool-call-group-header"]');
    if (!header) return false;
    if (header.getAttribute('aria-expanded') !== 'true') header.click();
    return header.getAttribute('aria-expanded') === 'true';
  })()`);
  await sleep(600);
  checks.frameExpanded = await evaluate(MEASURE_CHAT);
  await shot('streaming-frame-0-expanded.png');

  // Simulate subsequent streaming frames through the same store entry point the session event
  // dispatcher uses (sessionActions.applyChatEventToSession). Records whether each frame changed the DOM.
  const frames = await evaluate(`(async () => {
    const results = [];
    const measure = () => {
      const body = document.querySelector('[data-testid="conversation-body"]');
      return {
        text: (body?.innerText || '').replace(/\\s+/g, ' ').slice(0, 900),
        diffAddLines: document.querySelectorAll('[class*="bg-diffBlob-addLine"]').length,
        diffDelLines: document.querySelectorAll('[class*="bg-diffBlob-delLine"]').length,
        disclosure: document.querySelectorAll('[data-disclosure-row-button]').length,
      };
    };
    const raf = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
    try {
      const moduleEntry = performance
        .getEntriesByType('resource')
        .map((entry) => entry.name)
        .find((name) => /\\/src\\/stores\\/sessionStore\\.ts(\\?|$)/.test(name));
      const moduleUrl = moduleEntry ? new URL(moduleEntry).pathname + new URL(moduleEntry).search : '/src/stores/sessionStore.ts';
      const store = await import(moduleUrl);
      const apply = store.sessionActions.applyChatEventToSession;
      const storePeek = () => {
        const list = store.sessionStore.getState().messagesBySession.get('sess_r8_streaming') ?? [];
        const write = list.find((m) => m.toolCallId === 'call_stream_write');
        const text = list.find((m) => m.id === 's05');
        return {
          writeStatus: write?.status ?? null,
          writeArgs: typeof write?.arguments === 'string' ? write.arguments.length : write?.arguments ? JSON.stringify(write.arguments).length : 0,
          writeLines: write ? String(messageContent(write)).split('\\n').length : 0,
          textTail: (text?.content ?? '').slice(-40),
        };
      };
      const messageContent = (m) => (typeof m.arguments === 'string' ? m.arguments : m.content ?? '');
      if (apply) {
        const fullContent = ${JSON.stringify(`<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n    <title>Landing</title>\n  </head>\n  <body>\n    <main>\n      <h1>Hello</h1>\n    </main>\n  </body>\n</html>\n`)};
        const partials = [
          fullContent.split('\\n').slice(0, 8).join('\\n'),
          fullContent.split('\\n').slice(0, 11).join('\\n'),
          fullContent,
        ];
        for (const partial of partials) {
          apply('sess_r8_streaming', {
            type: 'tool.arguments_delta',
            timestamp: new Date().toISOString(),
            data: {
              toolCallId: 'call_stream_write',
              toolName: 'write',
              arguments: { file_path: 'index.html', content: partial },
            },
          });
          await raf();
          await raf();
          results.push({ ...measure(), store: storePeek() });
        }
        apply('sess_r8_streaming', {
          type: 'tool.execution_partial_result',
          timestamp: new Date().toISOString(),
          data: { toolCallId: 'call_stream_bash', output: '\\nadded 24 packages in 4s\\n' },
        });
        await raf();
        await raf();
        results.push({ ...measure(), store: storePeek() });
        apply('sess_r8_streaming', {
          type: 'assistant.message_delta',
          timestamp: new Date().toISOString(),
          data: { messageId: 's05', delta: ' — streaming smoothly.' },
        });
        await raf();
        await raf();
        results.push({ ...measure(), store: storePeek() });
        return { ok: true, results };
      }
      return { ok: false, error: 'sessionActions.applyChatEventToSession missing' };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  })()`);
  checks.frames = frames;
  await sleep(500);
  checks.frameAfterSimulatedUpdates = await evaluate(MEASURE_CHAT);
  await shot('streaming-frame-1.png');

  // Try a real SSE/WS event round-trip through the backend is only possible when an LLM provider is
  // configured; record the raw SSE endpoint behavior instead.
  flushLogs('streaming');
  report.checks.streaming = checks;
}

async function probeSse() {
  const result = { backendPort, frontend: baseUrl };
  for (const [label, base] of [
    ['backend', `http://127.0.0.1:${backendPort}`],
    ['frontend', baseUrl],
  ]) {
    for (const p of ['/events', '/sse']) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2000);
      try {
        const response = await fetch(`${base}${p}?token=dev-token`, { signal: controller.signal });
        const contentType = response.headers.get('content-type');
        const headers = {
          cacheControl: response.headers.get('cache-control'),
          connection: response.headers.get('connection'),
          xAccelBuffering: response.headers.get('x-accel-buffering'),
          contentType,
        };
        let body = '';
        if (contentType && contentType.includes('text/event-stream') && response.body) {
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          while (body.length < 200) {
            const chunk = await Promise.race([reader.read(), sleep(1200).then(() => ({ done: true, value: undefined }))]);
            if (chunk.done) break;
            body += decoder.decode(chunk.value, { stream: true });
          }
          void reader.cancel().catch(() => {});
        } else {
          body = (await response.text()).slice(0, 120);
        }
        result[`${label}${p}`] = { status: response.status, headers, body: body.slice(0, 160) };
      } catch (error) {
        result[`${label}${p}`] = { error: error instanceof Error ? `${error.name}: ${error.message}` : String(error) };
      } finally {
        clearTimeout(timer);
      }
    }
  }
  report.sse = result;
}

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  await runGroups();
  await runStreaming();
  await probeSse();
  report.networkSse = [...new Set(sseRequests)];
} finally {
  report.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  socket.close();
  child.kill();
}
console.log('report written', path.join(outDir, 'report.json'));

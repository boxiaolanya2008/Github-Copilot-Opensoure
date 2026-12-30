#!/usr/bin/env node
// Round-4 conversation visual QA CDP capture (Node 24 global WebSocket, no extra deps).
// Usage: node docs/qa/round4/capture-round4.mjs <baseUrl> <outDir>
// Expects the seeded QA database from docs/qa/round4/seed-round4.mjs and a backend serving it.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const positional = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const baseUrl = positional[0] || 'http://localhost:5182';
const outDir = path.resolve(positional[1] || import.meta.dirname);

fs.mkdirSync(outDir, { recursive: true });
const report = { baseUrl, startedAt: new Date().toISOString(), checks: {}, consoleErrors: {} };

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

const port = 9340 + Math.floor(Math.random() * 200);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'copilot-r4-cdp-'));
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
socket.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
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
  return new Promise((resolve) => pending.set(id, resolve));
}
async function evaluate(expression) {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (res.result?.exceptionDetails) throw new Error(res.result.exceptionDetails.text);
  return res.result?.result?.value;
}
async function navigate(url, waitMs = 2500) {
  logs = [];
  await send('Page.navigate', { url });
  await sleep(waitMs);
}
async function shot(name) {
  const res = await send('Page.captureScreenshot', { format: 'png' });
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

// Only active when the URL carries ?qaDelay: holds the message-history RPC so the loading row is observable.
const DELAY_INTERCEPTOR = `(() => {
  if (!new URLSearchParams(location.search).has('qaDelay')) return;
  const origSend = WebSocket.prototype.send;
  WebSocket.prototype.send = function (data) {
    try {
      const frame = JSON.parse(typeof data === 'string' ? data : '');
      if (frame && frame.type === 'list_session_messages') {
        setTimeout(() => origSend.call(this, data), 4500);
        return undefined;
      }
    } catch {}
    return origSend.call(this, data);
  };
})();`;

async function scrollConversationTo(selectorExpr) {
  await evaluate(`(() => {
    const body = document.querySelector('[data-testid="conversation-body"]');
    if (!body) return false;
    const target = ${selectorExpr};
    if (target && target !== 'top' && target !== 'bottom') {
      target.scrollIntoView({ block: 'center' });
      return true;
    }
    body.scrollTop = target === 'top' ? 0 : body.scrollHeight;
    return true;
  })()`);
  await sleep(400);
}

async function clickReasoningToggle() {
  await evaluate(`(() => { document.querySelector('[data-testid="assistant-reasoning-toggle"]')?.click(); })()`);
  await sleep(400);
}

const findDisclosure = (testId, text) => `(() => {
  const rows = [...document.querySelectorAll('[data-testid="${testId}"]')];
  const row = rows.find((el) => (el.textContent || '').includes(${JSON.stringify(text)}));
  if (!row) return null;
  return row;
})()`;

async function runConversation() {
  const checks = {};
  await navigate(`${baseUrl}/chats/sess_r4_demo`, 4500);
  const loaded = await waitFor(`document.querySelectorAll('[data-testid="tool-call-list-item"]').length >= 10`, 10000);
  checks.loaded = loaded;
  await sleep(500);

  checks.messages = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('[data-testid="conversation-message-row"]')];
    return rows.map((row) => ({
      role: row.getAttribute('data-role'),
      status: row.getAttribute('data-status'),
      testId: row.querySelector('[data-testid]')?.getAttribute('data-testid') ?? null,
      text: (row.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 140),
    }));
  })()`);

  checks.toolCalls = await evaluate(`(() => {
    return [...document.querySelectorAll('[data-testid="tool-call-list-item"]')].map((item) => {
      const variant = item.querySelector('[data-testid$="-tool-call"]');
      const button = item.querySelector('[data-disclosure-row-button]');
      return {
        toolName: item.getAttribute('data-tool-name'),
        status: item.getAttribute('data-tool-status'),
        variant: variant ? variant.getAttribute('data-testid') : null,
        announcement: variant ? variant.getAttribute('data-a11y-chat-announcement') : null,
        label: button ? (button.innerText || '').replace(/\\s+/g, ' ').trim() : null,
        expanded: button ? button.getAttribute('aria-expanded') : null,
      };
    });
  })()`);

  await scrollConversationTo('"top"');
  await shot('model-change-and-user-bubble.png');
  checks.top = await evaluate(`(() => {
    const body = document.querySelector('[data-testid="conversation-body"]');
    const notice = document.querySelector('[data-testid="model-change-notice"]');
    const bubble = document.querySelector('[data-user-message-bubble]');
    const toggle = document.querySelector('[data-testid="assistant-reasoning-toggle"]');
    return {
      scrollTop: body ? body.scrollTop : null,
      modelChangeText: notice ? notice.innerText.trim() : null,
      modelChangeA11y: notice ? notice.getAttribute('data-a11y-chat-announcement') : null,
      userBubbleText: bubble ? bubble.innerText.trim() : null,
      userBubbleRect: bubble ? (() => { const r = bubble.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom) }; })() : null,
      thoughtToggleText: toggle ? (toggle.innerText || '').replace(/\\s+/g, ' ').trim() : null,
      thoughtExpanded: toggle ? toggle.getAttribute('aria-expanded') : null,
      reasoningBodyPresent: Boolean(document.querySelector('[data-testid="assistant-reasoning-body"]')),
    };
  })()`);
  await shot('thought-collapsed.png');

  await clickReasoningToggle();
  checks.thoughtExpanded = await evaluate(`(() => {
    const toggle = document.querySelector('[data-testid="assistant-reasoning-toggle"]');
    const body = document.querySelector('[data-testid="assistant-reasoning-body"]');
    return {
      expanded: toggle ? toggle.getAttribute('aria-expanded') : null,
      bodyText: body ? body.innerText.trim().slice(0, 400) : null,
      bodyHasBorder: body ? Boolean(body.querySelector('.border-l')) : false,
    };
  })()`);
  await shot('thought-expanded.png');
  await clickReasoningToggle();

  await evaluate(`${findDisclosure('bash-tool-call', 'Run unit tests')}?.querySelector('[data-disclosure-row-button]')?.click()`);
  await sleep(300);
  await scrollConversationTo(findDisclosure('bash-tool-call', 'Run unit tests'));
  checks.bashExpanded = await evaluate(`(() => {
    const row = ${findDisclosure('bash-tool-call', 'Run unit tests')};
    const output = row ? row.querySelector('[data-testid="tool-call-output"]') : null;
    return {
      found: Boolean(row),
      expanded: row ? row.querySelector('[data-disclosure-row-button]')?.getAttribute('aria-expanded') : null,
      outputText: output ? output.innerText.trim().slice(0, 400) : null,
      commandPrefixed: output ? (output.innerText || '').includes('$ npm test') : false,
    };
  })()`);
  await shot('tool-bash-expanded.png');

  await evaluate(`${findDisclosure('view-tool-call', 'View index.ts')}?.querySelector('[data-disclosure-row-button]')?.click()`);
  await sleep(300);
  await scrollConversationTo(findDisclosure('view-tool-call', 'View index.ts'));
  checks.readExpanded = await evaluate(`(() => {
    const row = ${findDisclosure('view-tool-call', 'View index.ts')};
    const output = row ? row.querySelector('[data-testid="tool-call-output"]') : null;
    return {
      found: Boolean(row),
      label: row ? row.querySelector('[data-disclosure-row-button]')?.innerText.replace(/\\s+/g, ' ').trim() : null,
      outputText: output ? output.innerText.trim().slice(0, 400) : null,
    };
  })()`);
  await shot('tool-read-expanded.png');

  await evaluate(`${findDisclosure('generic-tool-call', 'Mcp github search issues')}?.querySelector('[data-disclosure-row-button]')?.click()`);
  await sleep(300);
  await scrollConversationTo(findDisclosure('generic-tool-call', 'Mcp github search issues'));
  checks.mcpExpanded = await evaluate(`(() => {
    const row = ${findDisclosure('generic-tool-call', 'Mcp github search issues')};
    const output = row ? row.querySelector('[data-testid="tool-call-output"]') : null;
    return {
      found: Boolean(row),
      label: row ? row.querySelector('[data-disclosure-row-button]')?.innerText.replace(/\\s+/g, ' ').trim() : null,
      outputText: output ? output.innerText.trim().slice(0, 300) : null,
    };
  })()`);
  await shot('tool-generic-mcp-expanded.png');

  await scrollConversationTo(findDisclosure('bash-tool-call', 'Build frontend'));
  checks.failedTool = await evaluate(`(() => {
    const row = ${findDisclosure('bash-tool-call', 'Build frontend')};
    const item = row ? row.closest('[data-testid="tool-call-list-item"]') : null;
    return {
      found: Boolean(row),
      autoExpanded: row ? row.querySelector('[data-disclosure-row-button]')?.getAttribute('aria-expanded') : null,
      status: item ? item.getAttribute('data-tool-status') : null,
      errorText: row ? row.querySelector('[data-testid="tool-call-error"]')?.innerText.trim() : null,
    };
  })()`);
  await shot('tool-failed-expanded.png');

  await scrollConversationTo(`document.querySelector('[data-component="code-block"]')`);
  checks.markdown = await evaluate(`(() => {
    const block = document.querySelector('[data-component="code-block"]');
    const assistant = [...document.querySelectorAll('[data-testid="conversation-message-row"][data-role="assistant"]')].find((el) => (el.innerText || '').includes('Summary'));
    return {
      codeBlockPresent: Boolean(block),
      codeBlockText: block ? block.innerText.slice(0, 160) : null,
      codeBlockButtons: block ? block.querySelectorAll('button').length : 0,
      codeBlockCopyAffordance: block ? [...block.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') || b.textContent) : [],
      assistantMarkdown: assistant ? {
        headings: [...assistant.querySelectorAll('h1,h2,h3,h4')].map((h) => h.textContent),
        strong: assistant.querySelectorAll('strong').length,
        inlineCode: assistant.querySelectorAll('code').length,
        links: [...assistant.querySelectorAll('a')].map((a) => ({ text: a.textContent, href: a.getAttribute('href'), target: a.getAttribute('target') })),
        lists: assistant.querySelectorAll('li').length,
      } : null,
    };
  })()`);
  await shot('markdown-code-block.png');

  await scrollConversationTo(`document.querySelector('[data-testid="system-error-row"]')`);
  checks.systemError = await evaluate(`(() => {
    const row = document.querySelector('[data-testid="system-error-row"]');
    return {
      present: Boolean(row),
      text: row ? row.innerText.replace(/\\s+/g, ' ').trim() : null,
      colorClass: row ? [...row.classList].filter((c) => c.startsWith('text-')) : [],
    };
  })()`);
  await shot('system-error-row.png');

  checks.attachments = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('[data-testid="conversation-message-row"][data-role="user"]')];
    const row = rows.find((el) => (el.innerText || '').includes('Thanks. Also check the composer.'));
    return {
      userRowFound: Boolean(row),
      rowText: row ? row.innerText.replace(/\\s+/g, ' ').trim() : null,
      attachmentNamesRendered: row ? ['review-notes.pdf', 'screenshot.png'].filter((name) => (row.innerText || '').includes(name) || row.querySelector('[title*="' + name + '"]')) : [],
      attachmentElements: row ? row.querySelectorAll('[data-attachment], [data-testid*="attachment"]').length : 0,
      databaseAttachments: ['review-notes.pdf', 'screenshot.png'],
    };
  })()`);
  await shot('attachments-not-rendered.png');

  await scrollConversationTo(`document.querySelector('[data-testid="assistant-message-interrupted"]')`);
  checks.incomplete = await evaluate(`(() => {
    const el = document.querySelector('[data-testid="assistant-message-interrupted"]');
    return { present: Boolean(el), text: el ? el.innerText.trim() : null };
  })()`);
  await shot('incomplete-response.png');

  await scrollConversationTo('"bottom"');
  checks.statusBar = await evaluate(`(() => {
    const area = document.querySelector('[data-testid="conversation-composer-area"]');
    const text = area ? area.innerText.replace(/\\s+/g, ' ').trim() : '';
    const statusRow = area ? [...area.querySelectorAll('div')].find((d) => /Interactive/.test(d.textContent || '') && d.children.length <= 4) : null;
    const body = document.querySelector('[data-testid="conversation-body"]');
    return {
      statusText: statusRow ? statusRow.innerText.replace(/\\s+/g, ' ').trim() : null,
      composerAreaText: text.slice(-260),
      usageMatches: (document.body.innerText.match(/usage|tokens used|token usage|input tokens|output tokens/gi) || []),
      viewportAtBottom: body ? body.getAttribute('data-viewport-at-bottom') : null,
      scrollToBottomButton: Boolean(document.querySelector('button[aria-label="Scroll to bottom"]')),
    };
  })()`);
  await shot('status-bar-and-composer.png');
  flushLogs('sess_r4_demo');
  report.checks.conversation = checks;
}

async function runEmpty() {
  const checks = {};
  await navigate(`${baseUrl}/chats/sess_r4_empty`, 3500);
  const ready = await waitFor(`Boolean(document.querySelector('[data-testid="conversation-empty-state"]'))`, 8000);
  await sleep(2500);
  checks.hint1 = await evaluate(`(() => {
    const hint = document.querySelector('[data-testid="session-hint-text"]');
    const empty = document.querySelector('[data-testid="conversation-empty-state"]');
    const svg = empty ? empty.querySelector('svg') : null;
    return {
      ready: ${ready},
      hint: hint ? hint.innerText.trim() : null,
      hintOpacity: hint ? getComputedStyle(hint).opacity : null,
      copilotMarkPresent: Boolean(svg),
      markWrapperOpacity: svg && svg.parentElement ? getComputedStyle(svg.parentElement).opacity : null,
      rows: document.querySelectorAll('[data-testid="conversation-message-row"]').length,
    };
  })()`);
  await shot('empty-state-hint-1.png');

  await sleep(6500);
  checks.hint2 = await evaluate(`(() => {
    const hint = document.querySelector('[data-testid="session-hint-text"]');
    return { hint: hint ? hint.innerText.trim() : null, hintCount: hint ? hint.querySelectorAll('code').length : 0 };
  })()`);
  await shot('empty-state-hint-2.png');
  flushLogs('sess_r4_empty');
  report.checks.empty = checks;
}

async function runLoading() {
  const checks = {};
  await navigate(`${baseUrl}/chats/sess_r4_empty?qaDelay=1`, 1200);
  checks.loadingRow = await evaluate(`(() => {
    const row = document.querySelector('[data-testid="conversation-loading-row"]');
    const surface = document.querySelector('[data-conversation-loading-surface]');
    const spinner = surface ? surface.querySelector('svg.animate-spin') : null;
    return {
      present: Boolean(row),
      text: row ? row.innerText.trim() : null,
      spinnerPresent: Boolean(spinner),
      emptyStatePresent: Boolean(document.querySelector('[data-testid="conversation-empty-state"]')),
    };
  })()`);
  await shot('loading-row.png');
  const settled = await waitFor(`Boolean(document.querySelector('[data-testid="conversation-empty-state"]'))`, 12000);
  checks.settledToEmptyState = settled;
  flushLogs('sess_r4_loading');
  report.checks.loading = checks;
}

async function runStreaming() {
  const checks = {};
  await navigate(`${baseUrl}/chats/sess_r4_stream`, 4500);
  const ready = await waitFor(`Boolean(document.querySelector('[data-testid="conversation-message-row"]'))`, 8000);
  await sleep(800);
  checks.streaming = await evaluate(`(() => {
    const toggle = document.querySelector('[data-testid="assistant-reasoning-toggle"]');
    const progress = document.querySelector('[data-testid="assistant-reasoning-progress"]');
    const pending = document.querySelector('[data-testid="assistant-message-pending"]');
    const runningTool = document.querySelector('[data-tool-status="running"]');
    const recent = document.querySelector('[data-testid="conversation-recent-activity"]');
    return {
      ready: ${ready},
      thoughtLabel: toggle ? toggle.innerText.replace(/\\s+/g, ' ').trim() : null,
      thoughtStreamingAttr: progress ? progress.hasAttribute('data-streaming') : false,
      pendingText: pending ? pending.innerText.trim() : null,
      runningTool: runningTool ? {
        name: runningTool.getAttribute('data-tool-name'),
        statusChip: runningTool.querySelector('[data-testid="tool-call-status"]')?.innerText.trim() ?? null,
        ellipsis: (runningTool.innerText || '').includes('…'),
      } : null,
      streamingRecent: recent ? recent.hasAttribute('data-streaming-recent') : false,
      stopButton: Boolean(document.querySelector('button[aria-label="Stop"]')),
    };
  })()`);
  await shot('streaming-thinking-working.png');
  flushLogs('sess_r4_stream');
  report.checks.streaming = checks;
}

async function runFilePreview() {
  const checks = {};
  await navigate(`${baseUrl}/chats/sess_r4_demo`, 4500);
  await waitFor(`document.querySelectorAll('[data-testid="tool-call-list-item"]').length >= 10`, 10000);
  await evaluate(`document.querySelector('[data-testid="conversation-panel-toggle"]')?.click()`);
  await sleep(1200);
  checks.panelOpened = await evaluate(`(() => {
    const panel = document.querySelector('[data-testid="right-panel"]');
    return panel ? { tab: panel.getAttribute('data-panel-tab'), tabs: [...panel.querySelectorAll('[role="tab"]')].map((t) => t.innerText.trim()) } : null;
  })()`);
  await evaluate(`(() => {
    const tab = [...document.querySelectorAll('[data-testid="right-panel"] [role="tab"]')].find((t) => t.innerText.trim() === 'Files');
    tab?.click();
  })()`);
  await sleep(2500);
  checks.filesTab = await evaluate(`(() => {
    const tree = document.querySelector('[data-testid="right-panel-files"]');
    return {
      present: Boolean(tree),
      treeItems: tree ? [...tree.querySelectorAll('[role="treeitem"]')].map((item) => item.innerText.trim()) : [],
      empty: Boolean(tree?.querySelector('[data-testid="file-tree-empty"]')),
      error: Boolean(tree?.querySelector('[data-testid="file-tree-error"]')),
    };
  })()`);

  await evaluate(`(() => {
    const item = [...document.querySelectorAll('[role="treeitem"]')].find((el) => el.innerText.trim() === 'README.md' || el.innerText.includes('README.md'));
    item?.click();
  })()`);
  await sleep(2000);
  checks.markdownPreview = await evaluate(`(() => {
    const section = document.querySelector('section[aria-label="File preview"]');
    return {
      present: Boolean(section),
      text: section ? section.innerText.replace(/\\s+/g, ' ').trim().slice(0, 300) : null,
    };
  })()`);
  await shot('file-preview-markdown.png');

  await evaluate(`(() => {
    const item = [...document.querySelectorAll('[role="treeitem"]')].find((el) => el.innerText.trim() === 'src');
    item?.click();
  })()`);
  await sleep(1200);
  await evaluate(`(() => {
    const item = [...document.querySelectorAll('[role="treeitem"]')].find((el) => el.innerText.includes('app.ts'));
    item?.click();
  })()`);
  await sleep(2000);
  checks.codePreview = await evaluate(`(() => {
    const viewer = document.querySelector('[data-testid="code-file-viewer"]');
    const section = document.querySelector('section[aria-label="File preview"]');
    return {
      viewerPresent: Boolean(viewer),
      previewHeader: section ? section.querySelector('span[title]')?.getAttribute('title') : null,
      text: section ? section.innerText.replace(/\\s+/g, ' ').trim().slice(0, 240) : null,
      loading: Boolean(document.querySelector('[data-testid="code-file-viewer-loading"]')),
    };
  })()`);
  await shot('file-preview-code.png');

  await evaluate(`(() => {
    const tab = [...document.querySelectorAll('[data-testid="right-panel"] [role="tab"]')].find((t) => t.innerText.trim() === 'Context');
    tab?.click();
  })()`);
  await sleep(1800);
  checks.contextTab = await evaluate(`(() => {
    const panel = document.querySelector('[data-testid="right-panel"]');
    const text = panel ? panel.innerText : '';
    return {
      tab: panel ? panel.getAttribute('data-panel-tab') : null,
      textSample: text.replace(/\\s+/g, ' ').trim().slice(0, 500),
      usageMatches: text.match(/usage|tokens|context window|cost/gi) || [],
    };
  })()`);
  await shot('right-panel-context.png');
  flushLogs('file-preview');
  report.checks.filePreview = checks;
}

async function runNewPage() {
  const checks = {};
  await navigate(`${baseUrl}/new`, 3500);
  await waitFor(`Boolean(document.querySelector('textarea, [contenteditable="true"], [data-testid="composer-workspace-button"]'))`, 8000);
  await sleep(1200);
  checks.newPage = await evaluate(`(() => ({
    path: location.pathname,
    hasEmptyState: Boolean(document.querySelector('[data-testid="conversation-empty-state"]')),
    hasConversationBody: Boolean(document.querySelector('[data-testid="conversation-body"]')),
    textSample: document.body.innerText.replace(/\\s+/g, ' ').trim().slice(0, 260),
  }))()`);
  await shot('new-page.png');
  flushLogs('new-page');
  report.checks.newPage = checks;
}

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: DELAY_INTERCEPTOR });
  await runConversation();
  await runEmpty();
  await runLoading();
  await runStreaming();
  await runFilePreview();
  await runNewPage();
} finally {
  report.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  socket.close();
  child.kill();
}
console.log('report written', path.join(outDir, 'report.json'));

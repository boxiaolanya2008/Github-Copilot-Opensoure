#!/usr/bin/env node
// Round-6 visual QA CDP capture (Node 24 global WebSocket, no extra deps).
// Usage: node docs/qa/round6/capture-round6.mjs <baseUrl> <outDir> [backendPort]
// Expects the seeded QA database from docs/qa/round6/seed-round6.mjs and a backend serving it.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const positional = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const baseUrl = positional[0] || 'http://localhost:5300';
const outDir = path.resolve(positional[1] || import.meta.dirname);
const backendPort = Number(positional[2] || process.env.BACKEND_PORT || 7840);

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

const port = 9360 + Math.floor(Math.random() * 200);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'copilot-r6-cdp-'));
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

const MEASURE_CARDS = `(() => {
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
  };
  const body = document.querySelector('[data-testid="conversation-body"]');
  return [...document.querySelectorAll('[data-disclosure-row-button]')].map((button) => {
    const card = button.parentElement;
    const panel = card ? card.querySelector('[data-testid="tool-call-output"], [data-testid="tool-call-result"], [data-testid="tool-call-input"]') : null;
    const text = (card ? card.innerText : '').replace(/\\s+/g, ' ').trim();
    return {
      label: (button.innerText || '').replace(/\\s+/g, ' ').trim(),
      expanded: button.getAttribute('aria-expanded'),
      testid: card ? card.getAttribute('data-testid') : null,
      announcement: card ? card.getAttribute('data-a11y-chat-announcement') : null,
      hasDiffInput: Boolean(card && card.querySelector('[data-testid="tool-call-input"]')),
      hasMeta: Boolean(card && card.querySelector('[data-testid="tool-call-meta"]')),
      hasRawArguments: Boolean(card && card.querySelector('[data-testid="tool-call-arguments"]')),
      hasOutput: Boolean(card && card.querySelector('[data-testid="tool-call-output"]')),
      hasResult: Boolean(card && card.querySelector('[data-testid="tool-call-result"]')),
      hasShowInputSummary: Boolean(card && [...card.querySelectorAll('summary')].some((s) => /show input/i.test(s.textContent || ''))),
      hasJsonBlock: Boolean(card && [...card.querySelectorAll('pre, code')].some((el) => /"file_path"|"old_string"|"new_string"|"command"|"path"\\s*:/.test(el.textContent || ''))),
      text: text.slice(0, 260),
      rect: rect(card),
    };
  });
})()`;

const MEASURE_SIDEBAR = `(() => {
  const root = document.querySelector('[data-sidebar-session-list]');
  if (!root) return { present: false };
  const groups = [...root.querySelectorAll('[data-testid="repository-group-row"]')].map((row) => {
    const item = row.closest('[role="treeitem"]');
    const children = item ? item.querySelector('[role="group"]') : null;
    return {
      name: (row.innerText || '').replace(/\\s+/g, ' ').trim(),
      iconVariant: row.querySelector('[data-testid="repository-group-icon"]')?.getAttribute('data-icon-variant') ?? null,
      expanded: item ? item.getAttribute('aria-expanded') : null,
      hasNewSessionButton: Boolean(row.querySelector('[data-testid="repository-group-new-workspace-action"]')),
      newSessionLabel: row.querySelector('[data-testid="repository-group-new-workspace-action"]')?.getAttribute('aria-label') ?? null,
      sessionRows: children ? [...children.querySelectorAll('button, [role="treeitem"]')].map((el) => (el.innerText || '').replace(/\\s+/g, ' ').trim()).filter(Boolean).slice(0, 8) : [],
      sessionRowCount: children ? children.children.length : 0,
    };
  });
  const sidebarText = (document.querySelector('[data-sidebar-root], [data-testid="sidebar-floating-surface"]')?.innerText || '');
  return {
    present: true,
    groups,
    hasContextInSidebar: /\\bcontext\\b|tokens used|usage/i.test(sidebarText),
    sidebarTextSample: sidebarText.replace(/\\s+/g, ' ').trim().slice(0, 500),
  };
})()`;

const MEASURE_CHAT_COMPOSER = `(() => {
  const area = document.querySelector('[data-testid="conversation-composer-area"]');
  const text = (area?.innerText || '').replace(/Add context & more/gi, '').replace(/\\s+/g, ' ').trim();
  const buttons = [...(area?.querySelectorAll('button') ?? [])].map((b) => ({
    testid: b.getAttribute('data-testid'),
    ariaLabel: b.getAttribute('aria-label'),
    text: (b.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 60),
  }));
  const contextButtons = buttons.filter((b) => !/add context/i.test(b.ariaLabel || '') && /(^|\\s)(context|usage|compact|tokens?)(\\s|:|$)/i.test(b.ariaLabel || ''));
  return {
    present: Boolean(area),
    textSample: text.slice(0, 300),
    workspaceButton: Boolean(area?.querySelector('[data-testid="composer-workspace-button"]')),
    modelButton: Boolean(area?.querySelector('[data-testid="composer-model-button"]')),
    modeButton: buttons.find((b) => (b.ariaLabel || '').startsWith('Mode:')) ?? null,
    workspaceSwitcher: buttons.find((b) => (b.ariaLabel || '').startsWith('Workspace:')) ?? null,
    hasContextIndicator: /used \\d+% of|context usage|compact conversation|context window/i.test(text) || contextButtons.length > 0,
    buttons,
  };
})()`;

const MEASURE_NEW_FOOTER = `(() => {
  const buttons = [...document.querySelectorAll('button')].map((b) => ({
    testid: b.getAttribute('data-testid'),
    ariaLabel: b.getAttribute('aria-label'),
    ariaHaspopup: b.getAttribute('aria-haspopup'),
    text: (b.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 80),
  }));
  const main = document.querySelector('[data-home-prompt-container]') || document.querySelector('[data-home-view]') || document.body;
  const mainText = (main.innerText || '').replace(/Add context & more/gi, '');
  const contextButtons = buttons.filter((b) => !/add context/i.test(b.ariaLabel || '') && /(^|\\s)(context|usage|compact|tokens?)(\\s|:|$)/i.test(b.ariaLabel || '') || /used \\d+% of|context usage|compact conversation/i.test(b.text || ''));
  return {
    workspaceTrigger: buttons.find((b) => (b.ariaLabel || '').startsWith('Workspace:')) ?? null,
    modelButton: buttons.find((b) => (b.ariaLabel || '').startsWith('Model:')) ?? null,
    modeButton: buttons.find((b) => (b.ariaLabel || '').startsWith('Mode:')) ?? null,
    hasContextIndicator:
      /used \\d+% of|context usage|compact conversation|context window/i.test(mainText) ||
      contextButtons.length > 0,
    contextButtons,
    footerButtons: buttons.filter((b) => /^(Mode:|Model:|Workspace:)/.test(b.ariaLabel || '') || b.testid === 'composer-model-button'),
  };
})()`;

async function runChatCards() {
  const checks = {};
  await navigate(`${baseUrl}/chats/sess_r6_cards`, 5000);
  let loaded = await waitFor(`document.querySelectorAll('[data-disclosure-row-button]').length >= 5`, 20000);
  if (!loaded) {
    await navigate(`${baseUrl}/chats/sess_r6_cards`, 6000);
    loaded = await waitFor(`document.querySelectorAll('[data-disclosure-row-button]').length >= 5`, 20000);
  }
  checks.loaded = loaded;
  await sleep(1000);
  checks.cardsCollapsed = await evaluate(MEASURE_CARDS);
  checks.sidebar = await evaluate(MEASURE_SIDEBAR);
  checks.chatComposer = await evaluate(MEASURE_CHAT_COMPOSER);
  checks.contextRpc = await evaluate(`(async () => {
    try {
      const mod = await import('/src/protocol/client.ts');
      const result = await mod.wsInvoke('get_session_usage', { session_id: 'sess_r6_cards' });
      return { ok: true, sample: JSON.stringify(result).slice(0, 500) };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  })()`);
  await shot('chat-cards-collapsed.png');

  // Expand the second workspace group in the sidebar if collapsed, then measure all session rows.
  await evaluate(`(() => {
    const rows = [...document.querySelectorAll('[data-testid="repository-group-row"]')];
    const row = rows.find((el) => /chinese-ghapp/i.test(el.innerText || ''));
    const item = row ? row.closest('[role="treeitem"]') : null;
    if (row && item && item.getAttribute('aria-expanded') !== 'true') row.querySelector('[id^="sidebar-group-"]')?.click();
  })()`);
  await sleep(500);
  checks.sidebarExpanded = await evaluate(MEASURE_SIDEBAR);
  checks.sseResources = await evaluate(`performance.getEntriesByType('resource').map((entry) => entry.name).filter((name) => /\\/events|\\/sse/.test(name)).slice(0, 5)`);
  await shot('sidebar-workspaces.png');

  // Trigger "New session in chinese-ghapp" from the sidebar and check whether /new preselects the workspace.
  const clickedWorkspaceNewSession = await evaluate(`(() => {
    const button = [...document.querySelectorAll('[data-testid="repository-group-new-workspace-action"]')].find((el) => /chinese-ghapp/i.test(el.getAttribute('aria-label') || ''));
    if (!button) return false;
    button.click();
    return true;
  })()`);
  await sleep(1800);
  checks.sidebarNewSession = {
    clicked: clickedWorkspaceNewSession,
    ...(await evaluate(`(() => {
      const trigger = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || '').startsWith('Workspace:'));
      const ta = document.querySelector('textarea');
      return {
        url: location.pathname + location.search,
        hasTextarea: Boolean(ta),
        workspaceTriggerLabel: trigger ? trigger.getAttribute('aria-label') : null,
        workspaceTriggerText: trigger ? (trigger.innerText || '').replace(/\\s+/g, ' ').trim() : null,
      };
    })()`)),
  };
  await shot('new-from-sidebar-workspace.png');
  await navigate(`${baseUrl}/chats/sess_r6_cards`, 4000);
  await waitFor(`document.querySelectorAll('[data-disclosure-row-button]').length >= 5`, 15000);
  await sleep(800);

  const expandCard = (label) => evaluate(`(() => {
    const buttons = [...document.querySelectorAll('[data-disclosure-row-button]')];
    const button = buttons.find((el) => (el.innerText || '').replace(/\\s+/g, ' ').includes(${JSON.stringify(label)}));
    if (!button) return false;
    if (button.getAttribute('aria-expanded') !== 'true') button.click();
    button.scrollIntoView({ block: 'center' });
    return true;
  })()`);

  async function measureExpanded(label) {
    await sleep(500);
    return evaluate(`(() => {
      const buttons = [...document.querySelectorAll('[data-disclosure-row-button]')];
      const button = buttons.find((el) => (el.innerText || '').replace(/\\s+/g, ' ').includes(${JSON.stringify(label)}));
      const card = button ? button.parentElement : null;
      const text = card ? (card.innerText || '').replace(/\\s+/g, ' ').trim() : '';
      const classes = card ? [...card.querySelectorAll('div')].map((el) => el.className).filter((c) => typeof c === 'string' && /diffBlob/.test(c)).slice(0, 8) : [];
      return {
        found: Boolean(card),
        expanded: button ? button.getAttribute('aria-expanded') : null,
        testid: card ? card.getAttribute('data-testid') : null,
        hasDiffInput: Boolean(card && card.querySelector('[data-testid="tool-call-input"]')),
        hasMeta: Boolean(card && card.querySelector('[data-testid="tool-call-meta"]')),
        hasRawArguments: Boolean(card && card.querySelector('[data-testid="tool-call-arguments"]')),
        hasShowInputSummary: Boolean(card && [...card.querySelectorAll('summary')].some((s) => /show input/i.test(s.textContent || ''))),
        hasJsonBlock: Boolean(card && [...card.querySelectorAll('pre, code')].some((el) => /"file_path"|"old_string"|"new_string"|"command"|"path"\\s*:/.test(el.textContent || ''))),
        diffLineClasses: classes,
        text: text.slice(0, 500),
      };
    })()`);
  }

  const labels = ['Create index.html', 'Edit app.ts', 'Delete old.ts', 'Bash', 'List dir'];
  checks.expanded = {};
  for (const label of labels) {
    const clicked = await expandCard(label);
    checks.expanded[label] = { clicked, ...(await measureExpanded(label)) };
  }
  // Collapse all but the create card so the screenshots isolate one card at a time.
  await evaluate(`(() => {
    for (const button of document.querySelectorAll('[data-disclosure-row-button]')) {
      if (button.getAttribute('aria-expanded') === 'true') button.click();
    }
  })()`);
  await sleep(400);

  await expandCard('Create index.html');
  await sleep(500);
  checks.createExpanded = await measureExpanded('Create index.html');
  await shot('tool-create-expanded.png');

  await evaluate(`(() => {
    const buttons = [...document.querySelectorAll('[data-disclosure-row-button]')];
    const button = buttons.find((el) => (el.innerText || '').replace(/\\s+/g, ' ').includes('Create index.html'));
    if (button && button.getAttribute('aria-expanded') === 'true') button.click();
    const edit = buttons.find((el) => (el.innerText || '').replace(/\\s+/g, ' ').includes('Edit app.ts'));
    if (edit && edit.getAttribute('aria-expanded') !== 'true') edit.click();
    edit?.scrollIntoView({ block: 'center' });
  })()`);
  await sleep(600);
  checks.editExpanded = await measureExpanded('Edit app.ts');
  await shot('tool-edit-expanded.png');

  await evaluate(`(() => {
    const buttons = [...document.querySelectorAll('[data-disclosure-row-button]')];
    const edit = buttons.find((el) => (el.innerText || '').replace(/\\s+/g, ' ').includes('Edit app.ts'));
    if (edit && edit.getAttribute('aria-expanded') === 'true') edit.click();
    const bash = buttons.find((el) => (el.innerText || '').replace(/\\s+/g, ' ').includes('Bash'));
    if (bash && bash.getAttribute('aria-expanded') !== 'true') bash.click();
    bash?.scrollIntoView({ block: 'center' });
  })()`);
  await sleep(600);
  checks.bashExpanded = await measureExpanded('Bash');
  await shot('tool-bash-expanded.png');

  await evaluate(`(() => {
    const buttons = [...document.querySelectorAll('[data-disclosure-row-button]')];
    const bash = buttons.find((el) => (el.innerText || '').replace(/\\s+/g, ' ').includes('Bash'));
    if (bash && bash.getAttribute('aria-expanded') === 'true') bash.click();
    const listDir = buttons.find((el) => (el.innerText || '').replace(/\\s+/g, ' ').includes('List dir'));
    if (listDir && listDir.getAttribute('aria-expanded') !== 'true') listDir.click();
    listDir?.scrollIntoView({ block: 'center' });
  })()`);
  await sleep(600);
  checks.listDirExpanded = await measureExpanded('List dir');
  await shot('tool-list-dir-expanded.png');

  flushLogs('chat-cards');
  report.checks.chat = checks;
}

async function runNewComposer() {
  const checks = {};
  await navigate('about:blank', 300);
  await navigate(`${baseUrl}/new`, 5000);
  let ready = await waitFor(`Boolean(document.querySelector('textarea'))`, 12000);
  if (!ready) {
    await send('Page.reload', { ignoreCache: true });
    await sleep(6000);
    ready = await waitFor(`Boolean(document.querySelector('textarea'))`, 20000);
  }
  checks.ready = ready;
  await sleep(1500);
  checks.footer = await evaluate(MEASURE_NEW_FOOTER);
  await shot('new-composer-footer.png');

  // Open the workspace picker in the composer footer.
  const openedWorkspace = await evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || '').startsWith('Workspace:'));
    if (!button) return false;
    button.click();
    return true;
  })()`);
  await sleep(700);
  checks.workspaceOpened = openedWorkspace;
  checks.workspaceMenu = await evaluate(`(() => {
    const menu = document.querySelector('[role="menu"][aria-label="Workspace"]');
    if (!menu) return { present: false };
    const text = (menu.innerText || '').replace(/\\s+/g, ' ').trim();
    const options = [...menu.querySelectorAll('button,[role="option"],[role="menuitemradio"],[role="menuitem"]')].map((el) => ({
      role: el.getAttribute('role'),
      text: (el.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 100),
    }));
    return {
      present: true,
      textSample: text.slice(0, 400),
      optionCount: options.length,
      options: options.slice(0, 20),
      hasNewSessionInWorkspace: /new session in/i.test(text),
      hasWorkwhere: /where to work/i.test(text),
      hasWorkspaceFolders: /workspace folders/i.test(text),
      hasOpenFolder: /open folder/i.test(text),
      workspaceEntries: options.filter((o) => /chinese-ghapp|1t-code/i.test(o.text)).map((o) => o.text),
    };
  })()`);
  await shot('new-workspace-menu.png');

  // Close the workspace menu (pointerdown listener) and open the mode menu.
  await evaluate(`(() => {
    document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  })()`);
  await sleep(500);
  const openedMode = await evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || '').startsWith('Mode:'));
    if (!button) return false;
    button.click();
    return true;
  })()`);
  await sleep(700);
  checks.modeOpened = openedMode;
  checks.modeMenu = await evaluate(`(() => {
    const menu = document.querySelector('[role="menu"][aria-label="Mode"]');
    if (!menu) return { present: false };
    const options = [...menu.querySelectorAll('[role="menuitemradio"]')].map((el) => ({
      text: (el.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 120),
      checked: el.getAttribute('aria-checked'),
    }));
    return { present: true, textSample: (menu.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 400), options };
  })()`);
  await shot('new-mode-menu.png');

  // Select Autopilot and record the resulting trigger/placeholder.
  const picked = await evaluate(`(() => {
    const menu = document.querySelector('[role="menu"][aria-label="Mode"]');
    const option = menu ? [...menu.querySelectorAll('[role="menuitemradio"]')].find((el) => /autopilot/i.test(el.innerText || '')) : null;
    if (!option) return false;
    option.click();
    return true;
  })()`);
  await sleep(700);
  checks.modePicked = picked;
  checks.afterModePick = await evaluate(`(() => {
    const modeButton = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || '').startsWith('Mode:'));
    const ta = document.querySelector('textarea');
    return {
      modeTriggerLabel: modeButton ? modeButton.getAttribute('aria-label') : null,
      modeTriggerText: modeButton ? (modeButton.innerText || '').replace(/\\s+/g, ' ').trim() : null,
      inputAriaLabel: ta ? ta.getAttribute('aria-label') : null,
    };
  })()`);
  await shot('new-mode-autopilot.png');

  // Select a workspace and check the trigger label afterwards.
  await evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || '').startsWith('Workspace:'));
    button?.click();
  })()`);
  await sleep(700);
  checks.workspaceReopened = await evaluate(`Boolean(document.querySelector('[role="menu"][aria-label="Workspace"]'))`);
  const workspacePicked = await evaluate(`(() => {
    const menu = document.querySelector('[role="menu"][aria-label="Workspace"]');
    if (!menu) return false;
    const option = [...menu.querySelectorAll('[role="menuitemradio"], [role="option"], button')].find((el) => /1t-code/i.test(el.innerText || ''));
    if (!option) return false;
    option.click();
    return true;
  })()`);
  await sleep(700);
  checks.workspacePicked = workspacePicked;
  checks.afterWorkspacePick = await evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || '').startsWith('Workspace:'));
    const ta = document.querySelector('textarea');
    return {
      triggerLabel: button ? button.getAttribute('aria-label') : null,
      triggerText: button ? (button.innerText || '').replace(/\\s+/g, ' ').trim() : null,
      url: location.pathname + location.search,
      inputAriaLabel: ta ? ta.getAttribute('aria-label') : null,
    };
  })()`);
  await shot('new-workspace-selected.png');

  // Test the per-workspace "New session" trailing action inside the picker.
  await evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || '').startsWith('Workspace:'));
    button?.click();
  })()`);
  await sleep(700);
  checks.pickerNewSessionAction = await evaluate(`(() => {
    const menu = document.querySelector('[role="menu"][aria-label="Workspace"]');
    if (!menu) return { present: false };
    const rows = [...menu.querySelectorAll('[role="option"]')];
    const row = rows.find((el) => /chinese-ghapp/i.test(el.innerText || ''));
    const container = row ? row.parentElement : null;
    const action = container ? [...container.querySelectorAll('button')].find((b) => /new session/i.test(b.innerText || '')) : null;
    if (!action) return { present: true, found: false };
    action.click();
    return { present: true, found: true, actionText: (action.innerText || '').trim() };
  })()`);
  await sleep(800);
  checks.afterPickerNewSession = await evaluate(`(() => {
    const trigger = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || '').startsWith('Workspace:'));
    return {
      triggerLabel: trigger ? trigger.getAttribute('aria-label') : null,
      triggerText: trigger ? (trigger.innerText || '').replace(/\\s+/g, ' ').trim() : null,
      url: location.pathname + location.search,
    };
  })()`);
  await shot('new-workspace-new-session-action.png');

  flushLogs('new-composer');
  report.checks.newComposer = checks;
}

async function probeSse() {
  const result = { backendPort };
  for (const path of ['/events', '/sse']) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    try {
      const response = await fetch(`http://127.0.0.1:${backendPort}${path}?token=dev-token`, { signal: controller.signal });
      const contentType = response.headers.get('content-type');
      let body = '';
      if (contentType && contentType.includes('text/event-stream') && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        while (body.length < 200) {
          const chunk = await Promise.race([
            reader.read(),
            sleep(1200).then(() => ({ done: true, value: undefined })),
          ]);
          if (chunk.done) break;
          body += decoder.decode(chunk.value, { stream: true });
        }
        void reader.cancel().catch(() => {});
      } else {
        body = (await response.text()).slice(0, 200);
      }
      result[path] = { status: response.status, contentType, body: body.slice(0, 200) };
    } catch (error) {
      result[path] = { error: error instanceof Error ? `${error.name}: ${error.message}` : String(error) };
    } finally {
      clearTimeout(timer);
    }
  }
  const unauthController = new AbortController();
  try {
    const response = await fetch(`http://127.0.0.1:${backendPort}/events`, { signal: unauthController.signal });
    result.unauth = { status: response.status, contentType: response.headers.get('content-type'), body: (await response.text()).slice(0, 120) };
  } catch (error) {
    result.unauth = { error: error instanceof Error ? `${error.name}: ${error.message}` : String(error) };
  }
  report.sse = result;
}

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  await runChatCards();
  await runNewComposer();
  await probeSse();
  report.networkSse = [...new Set(sseRequests)];
} finally {
  report.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  socket.close();
  child.kill();
}
console.log('report written', path.join(outDir, 'report.json'));

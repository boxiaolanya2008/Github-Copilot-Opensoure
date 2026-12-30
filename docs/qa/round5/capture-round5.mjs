#!/usr/bin/env node
// Round-5 visual QA CDP capture (Node 24 global WebSocket, no extra deps).
// Usage: node docs/qa/round5/capture-round5.mjs <baseUrl> <outDir>
// Expects the seeded QA database from docs/qa/round5/seed-round5.mjs and a backend serving it.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const positional = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const baseUrl = positional[0] || 'http://localhost:5183';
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
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'copilot-r5-cdp-'));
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

const SET_TEXTAREA_VALUE = `(() => {
  const ta = document.querySelector('textarea');
  if (!ta) return false;
  ta.focus();
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
  setter.call(ta, __VALUE__);
  ta.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`;

async function setComposerValue(value) {
  const expression = SET_TEXTAREA_VALUE.replace('__VALUE__', JSON.stringify(value));
  const ok = await evaluate(expression);
  await sleep(500);
  return ok;
}

const MEASURE_MENU = `(() => {
  const menu = document.querySelector('[data-composer-menu]');
  if (!menu) return { present: false };
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
  };
  const composer = document.querySelector('[data-prompt-composer-v2]');
  const items = [...menu.querySelectorAll('[role="option"]')].map((item) => {
    const content = item.querySelector('span.flex.min-w-0.flex-1');
    const title = content ? content.querySelector(':scope > span:first-child') : null;
    const desc = item.querySelector('[data-menu-description]');
    const titleRect = rect(title);
    const descRect = rect(desc);
    const itemRect = rect(item);
    const titleStyle = title ? getComputedStyle(title) : null;
    const descStyle = desc ? getComputedStyle(desc) : null;
    return {
      text: (title ? title.textContent : '').trim(),
      description: desc ? desc.textContent.trim() : null,
      itemRect,
      titleRect,
      descRect,
      titleFont: titleStyle ? titleStyle.fontSize + '/' + titleStyle.lineHeight : null,
      descFont: descStyle ? descStyle.fontSize + '/' + descStyle.lineHeight : null,
      overlapPx: titleRect && descRect ? Math.max(0, titleRect.bottom - descRect.top) : null,
      titleBelowItemTopPx: titleRect && itemRect ? Math.max(0, itemRect.top - titleRect.top) : null,
      descBelowItemBottomPx: descRect && itemRect ? Math.max(0, descRect.bottom - itemRect.bottom) : null,
      contentHeight: titleRect && descRect ? Math.round(descRect.bottom - titleRect.top) : null,
      descInsideItem: descRect && itemRect ? descRect.bottom <= itemRect.bottom + 1 && descRect.top >= itemRect.top - 1 : null,
    };
  });
  const overlaps = items.filter((item) => item.overlapPx !== null && item.overlapPx > 0.5);
  const overflowing = items.filter((item) => !item.descInsideItem);
  let adjacentRowOverlaps = 0;
  for (let i = 1; i < items.length; i += 1) {
    if (items[i].titleRect && items[i - 1].descRect && items[i - 1].descRect.bottom > items[i].titleRect.top + 0.5) adjacentRowOverlaps += 1;
  }
  return {
    present: true,
    role: menu.getAttribute('role'),
    ariaLabel: menu.getAttribute('aria-label'),
    className: menu.className,
    rect: rect(menu),
    composerRect: rect(composer),
    viewport: { width: window.innerWidth, height: window.innerHeight },
    zIndex: getComputedStyle(menu).zIndex,
    position: getComputedStyle(menu).position,
    scrollHeight: menu.scrollHeight,
    clientHeight: menu.clientHeight,
    itemCount: items.length,
    overlappingItemCount: overlaps.length,
    overflowingItemCount: overflowing.length,
    adjacentRowOverlaps,
    overlapSamples: overflowing.slice(0, 5).map((item) => ({ text: item.text, itemRect: item.itemRect, titleRect: item.titleRect, descRect: item.descRect, contentHeight: item.contentHeight, descBelowItemBottomPx: item.descBelowItemBottomPx })),
    items: items.slice(0, 6),
    menuOverlapsComposer: composer ? rect(menu).bottom > rect(composer).top + 1 && rect(menu).top < rect(composer).bottom - 1 : null,
    menuAboveViewport: rect(menu).top < 0,
  };
})()`;

async function runNewSlashMenu() {
  const checks = {};
  await navigate(`${baseUrl}/new`, 4000);
  const ready = await waitFor(`Boolean(document.querySelector('textarea'))`, 10000);
  checks.ready = ready;
  await setComposerValue('/');
  await waitFor(`Boolean(document.querySelector('[data-composer-menu]'))`, 4000);
  await sleep(300);
  checks.unfiltered = await evaluate(MEASURE_MENU);
  await shot('slash-menu-new.png');

  await setComposerValue('/mo');
  await waitFor(`document.querySelectorAll('[data-composer-menu] [role="option"]').length > 0`, 3000);
  await sleep(300);
  checks.filterMo = await evaluate(MEASURE_MENU);
  await shot('slash-menu-filter-mo.png');

  await setComposerValue('/rev');
  await sleep(400);
  await evaluate(`(() => {
    const ta = document.querySelector('textarea');
    if (!ta) return false;
    ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
    return true;
  })()`);
  await sleep(400);
  checks.keyboardSelect = await evaluate(`(() => {
    const ta = document.querySelector('textarea');
    return { value: ta ? ta.value : null, menuStillOpen: Boolean(document.querySelector('[data-composer-menu]')) };
  })()`);

  await setComposerValue('');
  flushLogs('new-slash');
  report.checks.newSlash = checks;
}

async function runChatSlashAndTools() {
  const checks = {};
  await navigate(`${baseUrl}/chats/sess_r5_tools`, 5000);
  let loaded = await waitFor(`document.querySelectorAll('[data-disclosure-row-button]').length >= 3`, 20000);
  if (!loaded) {
    await navigate(`${baseUrl}/chats/sess_r5_tools`, 6000);
    loaded = await waitFor(`document.querySelectorAll('[data-disclosure-row-button]').length >= 3`, 20000);
  }
  checks.loaded = loaded;
  await sleep(800);

  checks.toolCalls = await evaluate(`(() => {
    return [...document.querySelectorAll('[data-disclosure-row-button]')].map((button) => {
      const card = button.parentElement;
      const item = button.closest('[data-testid="tool-call-list-item"]');
      return {
        toolName: item ? item.getAttribute('data-tool-name') : null,
        status: card ? card.getAttribute('data-status') || card.getAttribute('data-tool-status') : null,
        variant: card ? card.getAttribute('data-testid') : null,
        announcement: card ? card.getAttribute('data-a11y-chat-announcement') : null,
        label: (button.innerText || '').replace(/\s+/g, ' ').trim(),
        expanded: button.getAttribute('aria-expanded'),
      };
    });
  })()`);

  const measureCards = `(() => {
    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
    };
    const body = document.querySelector('[data-testid="conversation-body"]');
    const area = document.querySelector('[data-testid="conversation-composer-area"]');
    const composer = document.querySelector('[data-testid="conversation-composer-area"] [data-prompt-composer-v2]');
    const spacer = document.querySelector('[data-testid="conversation-bottom-spacer"]');
    const buttons = [...document.querySelectorAll('[data-disclosure-row-button]')];
    const lastButton = buttons[buttons.length - 1];
    const lastCard = lastButton ? lastButton.parentElement : null;
    const cards = buttons.map((button) => button.parentElement);
    return {
      bodyScrollTop: body ? Math.round(body.scrollTop) : null,
      bodyScrollHeight: body ? body.scrollHeight : null,
      bodyClientHeight: body ? body.clientHeight : null,
      spacerRect: rect(spacer),
      composerAreaRect: rect(area),
      composerBoxRect: rect(composer),
      lastCardRect: rect(lastCard),
      lastCardLabel: lastButton ? (lastButton.innerText || '').replace(/\s+/g, ' ').trim() : null,
      lastCardBottomVsAreaTopPx: lastCard && area ? Math.round(rect(lastCard).bottom - rect(area).top) : null,
      cardsOverlappingArea: cards.filter((card) => area && rect(card).bottom > rect(area).top + 1).map((card) => ({ testid: card.getAttribute('data-testid'), rect: rect(card), label: (card.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60) })),
    };
  })()`;

  await evaluate(`(() => {
    const body = document.querySelector('[data-testid="conversation-body"]');
    if (body) body.scrollTop = body.scrollHeight;
  })()`);
  await sleep(600);
  checks.bottomCollapsed = await evaluate(measureCards);
  await shot('tools-collapsed-bottom.png');

  const expand = (label) => evaluate(`(() => {
    const buttons = [...document.querySelectorAll('[data-disclosure-row-button]')];
    const button = buttons.find((el) => (el.innerText || '').replace(/\s+/g, ' ').includes(${JSON.stringify(label)}));
    if (!button) return false;
    if (button.getAttribute('aria-expanded') !== 'true') button.click();
    return true;
  })()`);

  const measureExpanded = (label) => evaluate(`(() => {
    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
    };
    const buttons = [...document.querySelectorAll('[data-disclosure-row-button]')];
    const button = buttons.find((el) => (el.innerText || '').replace(/\s+/g, ' ').includes(${JSON.stringify(label)}));
    const card = button ? button.parentElement : null;
    const body = document.querySelector('[data-testid="conversation-body"]');
    const area = document.querySelector('[data-testid="conversation-composer-area"]');
    const composer = document.querySelector('[data-testid="conversation-composer-area"] [data-prompt-composer-v2]');
    const cardRect = rect(card);
    const areaRect = rect(area);
    return {
      found: Boolean(card),
      expanded: button ? button.getAttribute('aria-expanded') : null,
      cardVariant: card ? card.getAttribute('data-testid') : null,
      cardRect,
      composerAreaRect: areaRect,
      composerBoxRect: rect(composer),
      overlapWithComposerAreaPx: cardRect && areaRect ? Math.max(0, Math.min(cardRect.bottom, areaRect.bottom) - Math.max(cardRect.top, areaRect.top)) : 0,
      hiddenBelowAreaTopPx: cardRect && areaRect ? Math.max(0, cardRect.bottom - areaRect.top) : 0,
      bodyScrollTop: body ? Math.round(body.scrollTop) : null,
      bodyScrollHeight: body ? body.scrollHeight : null,
      contentText: card ? (card.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 300) : null,
    };
  })()`);

  await expand('View .');
  await sleep(500);
  checks.viewDot = await measureExpanded('View .');
  await shot('tool-view-dot-expanded.png');

  await expand('Create index.html');
  await sleep(500);
  checks.createAtCard = await measureExpanded('Create index.html');
  await shot('tool-create-expanded.png');

  await evaluate(`(() => {
    const body = document.querySelector('[data-testid="conversation-body"]');
    if (body) body.scrollTop = body.scrollHeight;
  })()`);
  await sleep(700);
  checks.createAtBottom = await measureExpanded('Create index.html');
  await shot('tool-create-expanded-bottom.png');

  await evaluate(`(() => {
    const buttons = [...document.querySelectorAll('[data-disclosure-row-button]')];
    const button = buttons[1] || null;
    if (button && button.getAttribute('aria-expanded') !== 'true') button.click();
  })()`);
  await sleep(400);
  await evaluate(`(() => {
    const buttons = [...document.querySelectorAll('[data-disclosure-row-button]')];
    const button = buttons[1] || null;
    button?.scrollIntoView({ block: 'center' });
  })()`);
  await sleep(500);
  checks.listDir = await evaluate(`(() => {
    const cards = [...document.querySelectorAll('[data-testid="view-tool-call"], [data-testid="edit-tool-call"], [data-testid="generic-tool-call"]')];
    const buttons = [...document.querySelectorAll('[data-disclosure-row-button]')];
    const second = buttons[1] || null;
    const card = second ? second.parentElement : null;
    return {
      found: Boolean(card),
      variant: card ? card.getAttribute('data-testid') : null,
      label: second ? (second.innerText || '').replace(/\s+/g, ' ').trim() : null,
      expanded: second ? second.getAttribute('aria-expanded') : null,
      text: card ? (card.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 240) : null,
      cardCount: cards.length,
    };
  })()`);
  await shot('tool-list-dir-expanded.png');

  await setComposerValue('/');
  await waitFor(`Boolean(document.querySelector('[data-composer-menu]'))`, 4000);
  await sleep(500);
  checks.chatSlash = await evaluate(MEASURE_MENU);
  await shot('slash-menu-chat.png');
  await setComposerValue('');
  await sleep(300);

  flushLogs('chat-tools');
  report.checks.chat = checks;
}

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  await runNewSlashMenu();
  await runChatSlashAndTools();
} finally {
  report.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  socket.close();
  child.kill();
}
console.log('report written', path.join(outDir, 'report.json'));

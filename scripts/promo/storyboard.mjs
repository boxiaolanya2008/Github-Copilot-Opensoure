// Promo storyboard: declarative steps + pure timeline/resample helpers.
// Runtime actions receive a context built by createActionContext() (see record.mjs).

import fs from 'node:fs';

export const PROMO_PROMPT = '请帮我重构 src/app.ts 的 API 层，并说明改动要点';
export const DEMO_WORKSPACE_NAME = 'promo-workspace';

const SEL = {
  sidebarHeader: '[data-testid="sidebar-header-bar"]',
  sidebarTree: '[data-testid="session-workspace-tree"]',
  sidebarList: '[data-sidebar-session-list]',
  newSession: '[data-testid="sidebar-new-session"]',
  settingsOpen: '[data-sidebar-footer] button[data-command="app.settings.open"]',
  settingsFooter: '[data-sidebar-footer] button[aria-label*="settings" i]',
  settingsNav: 'nav[aria-label="Settings"]',
  settingsOption: 'nav[aria-label="Settings"] button[role="option"]',
  providerForm: '[data-testid="model-provider-form"]',
  providersSettings: '[data-testid="model-providers-settings"]',
  providersPanel: '[data-testid="model-providers-panel"]',
  conversationBody: '[data-testid="conversation-body"]',
  messageRow: '[data-testid="conversation-message-row"]',
  streaming: '[data-testid="streaming-indicator"]',
  toolCard: [
    '[data-testid="tool-call-group"]',
    '[data-testid="view-tool-call"]',
    '[data-testid="edit-tool-call"]',
    '[data-testid="web-tool-call"]',
    '[data-testid="tool-call-row"]',
    '[data-testid$="-tool-call"]',
    '[data-disclosure-row-button]',
  ],
  toolDetail: [
    '[data-testid="tool-call-output"]',
    '[data-testid="tool-code-view"]',
    '[data-testid="edit-tool-call"]',
    '[data-testid="view-tool-call"]',
  ],
  sessionRow: [
    '[data-testid="quick-chat-session-row"] button[data-sidebar-row]',
    '[data-testid="quick-chat-session-row"]',
    '[data-sidebar-session-list] button[data-sidebar-row]',
  ],
};

function toSelectorList(selectors) {
  if (Array.isArray(selectors)) return selectors.filter((s) => typeof s === 'string' && s.length > 0);
  return typeof selectors === 'string' && selectors.length > 0 ? [selectors] : [];
}

function sleepRaw(ms) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

function raceTimeout(factory, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms)}ms`)), Math.max(1, ms));
  });
  return Promise.race([Promise.resolve().then(factory), timeout]).finally(() => clearTimeout(timer));
}

export function createActionContext({ cdp, env, timeline, log, t0 = Date.now() } = {}) {
  const emit = typeof log === 'function' ? log : () => {};
  const ctx = {
    cdp,
    env: env ?? {},
    timeline,
    t0,
    deadline: Infinity,
    aborted: false,
    stepWarnings: [],
    log(message) {
      emit(String(message));
    },
    warn(message) {
      this.stepWarnings.push(String(message));
      emit(String(message));
    },
    now() {
      return (Date.now() - this.t0) / 1000;
    },
    elapsedMs() {
      return Date.now() - this.t0;
    },
    remainingMs() {
      if (this.deadline === Infinity) return Number.MAX_SAFE_INTEGER;
      return Math.max(0, this.deadline - Date.now());
    },
    timeoutFor(defaultMs) {
      return Math.max(1, Math.min(defaultMs, this.remainingMs()));
    },
    async sleep(ms) {
      const wait = Math.min(Math.max(0, ms), this.remainingMs());
      if (wait <= 0 || this.aborted) return;
      await sleepRaw(wait);
    },
    async sleepToStepEnd() {
      const wait = this.remainingMs();
      if (wait > 0 && wait < Number.MAX_SAFE_INTEGER && !this.aborted) await sleepRaw(wait);
    },
    async evaluate(expr) {
      return cdp.evaluate(expr);
    },
    async findSelector(selectors) {
      const list = toSelectorList(selectors);
      if (list.length === 0) return null;
      const expr = `(() => {
        const sels = ${JSON.stringify(list)};
        for (const sel of sels) {
          try { if (document.querySelector(sel)) return sel; } catch {}
        }
        return '';
      })()`;
      try {
        const found = await cdp.evaluate(expr);
        return typeof found === 'string' && found ? found : null;
      } catch {
        return null;
      }
    },
    async waitForSelector(selectors, timeoutMs = 3000) {
      const end = Date.now() + Math.max(1, Math.min(timeoutMs, this.remainingMs()));
      for (;;) {
        if (this.aborted) return null;
        const found = await this.findSelector(selectors);
        if (found) return found;
        if (Date.now() >= end) return null;
        await sleepRaw(Math.min(80, Math.max(0, end - Date.now())));
      }
    },
    async waitFor(expr, timeoutMs = 3000) {
      const end = Date.now() + Math.max(1, Math.min(timeoutMs, this.remainingMs()));
      for (;;) {
        if (this.aborted) return false;
        try {
          const value = await cdp.evaluate(expr);
          if (value) return true;
        } catch {}
        if (Date.now() >= end) return false;
        await sleepRaw(Math.min(80, Math.max(0, end - Date.now())));
      }
    },
    async elementCenter(selectors, text = '') {
      const list = toSelectorList(selectors);
      if (list.length === 0) return null;
      const expr = `(() => {
        const sels = ${JSON.stringify(list)};
        const text = ${JSON.stringify(String(text || ''))};
        const visible = (el) => {
          const r = el.getBoundingClientRect();
          const s = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
        };
        for (const sel of sels) {
          let els = [];
          try { els = Array.from(document.querySelectorAll(sel)); } catch { continue; }
          let el = els.find(visible) ?? null;
          if (el && text) {
            el = els.find((e) => visible(e) && ((e.textContent || '').includes(text) || (e.getAttribute('aria-label') || '').includes(text))) ?? null;
          }
          if (!el) continue;
          el.scrollIntoView({ block: 'center', inline: 'center' });
          const r = el.getBoundingClientRect();
          return JSON.stringify({ x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) });
        }
        return '';
      })()`;
      try {
        const raw = await cdp.evaluate(expr);
        if (typeof raw !== 'string' || !raw) return null;
        const point = JSON.parse(raw);
        if (Number.isFinite(point?.x) && Number.isFinite(point?.y)) return point;
        return null;
      } catch {
        return null;
      }
    },
    async moveCursorTo(selectors, { text = '', silent = false } = {}) {
      const point = await this.elementCenter(selectors, text);
      if (!point) {
        if (!silent) this.warn(`cursor target not found: ${toSelectorList(selectors).join(', ')}${text ? ` text=${text}` : ''}`);
        return false;
      }
      try {
        await cdp.moveCursor(point.x, point.y);
        return true;
      } catch (error) {
        if (!silent) this.warn(`moveCursor failed: ${error?.message ?? error}`);
        return false;
      }
    },
    async click(selectors, { text, timeoutMs = 2000, silent = false, required = false, moveFirst = true } = {}) {
      const list = toSelectorList(selectors);
      const label = `${list.join(', ')}${text ? ` text=${text}` : ''}`;
      if (list.length === 0) {
        if (required) throw new Error('click: empty selector list');
        return false;
      }
      if (this.aborted) return false;
      await this.waitForSelector(list, timeoutMs);
      if (moveFirst) await this.moveCursorTo(list, { text, silent: true });
      try {
        const result = await raceTimeout(
          () => cdp.clickElement(list, text ? { text } : undefined),
          this.timeoutFor(1500),
          'clickElement',
        );
        if (result === false) throw new Error('element not found');
        return true;
      } catch (error) {
        const message = `click failed (${label}): ${error?.message ?? error}`;
        if (required) throw new Error(message);
        if (!silent) this.warn(message);
        return false;
      }
    },
    async typeText(text, opts = {}) {
      await cdp.typeText(text, { delayMs: 35, ...opts });
    },
    async pressKey(key) {
      await cdp.pressKey(key);
    },
    async highlight(selectors) {
      const list = toSelectorList(selectors);
      if (list.length === 0) return;
      try {
        await cdp.highlight(list);
      } catch (error) {
        this.warn(`highlight failed: ${error?.message ?? error}`);
      }
    },
    async clearHighlight() {
      try {
        await cdp.clearHighlight();
      } catch {}
    },
    async scrollConversationBottom() {
      try {
        return await cdp.evaluate(`(() => {
          const el = document.querySelector('[data-testid="conversation-body"]');
          if (!el) return false;
          el.scrollTop = el.scrollHeight;
          return true;
        })()`);
      } catch {
        return false;
      }
    },
    async scrollSelectorIntoView(selectors) {
      const list = toSelectorList(selectors);
      if (list.length === 0) return false;
      try {
        return await cdp.evaluate(`(() => {
          const sels = ${JSON.stringify(list)};
          for (const sel of sels) {
            let els = [];
            try { els = Array.from(document.querySelectorAll(sel)); } catch { continue; }
            const el = els[els.length - 1];
            if (el) { el.scrollIntoView({ block: 'center', inline: 'nearest' }); return true; }
          }
          return false;
        })()`);
      } catch {
        return false;
      }
    },
    async selectDemoWorkspace() {
      const workspaceDir = this.env?.workspaceDir ? String(this.env.workspaceDir) : '';
      const dirBase = workspaceDir.split(/[\\/]/).filter(Boolean).pop() || '';
      let label = '';
      try {
        const raw = await cdp.evaluate(
          `(() => { const b = document.querySelector('button[aria-haspopup="menu"][aria-label^="Workspace"]'); return b ? b.getAttribute('aria-label') || '' : ''; })()`,
        );
        label = typeof raw === 'string' ? raw : '';
      } catch {}
      if (label.includes(DEMO_WORKSPACE_NAME)) {
        this.log(`workspace already selected: ${label}`);
        return true;
      }
      const trigger = ['button[aria-label^="Workspace"]', '[data-testid="composer-workspace-button"]'];
      const opened = await this.click(trigger, { timeoutMs: 1200, silent: true });
      if (!opened) {
        this.warn('workspace picker trigger not found; continuing without workspace selection');
        return false;
      }
      const options = ['[role="listbox"] [role="option"]', '[role="menu"] [role="option"]', '[role="option"]'];
      const labels = [...new Set([DEMO_WORKSPACE_NAME, dirBase].filter(Boolean))];
      for (const text of labels) {
        const chosen = await this.click(options, { text, timeoutMs: 1000, silent: true });
        if (chosen) {
          this.log(`workspace selected: ${text}`);
          await this.sleep(250);
          return true;
        }
      }
      try {
        await cdp.pressKey('Escape');
      } catch {}
      this.warn(`demo workspace "${DEMO_WORKSPACE_NAME}" not found in workspace picker; continuing`);
      return false;
    },
  };
  return ctx;
}

async function introAction(ctx) {
  const ready = await ctx.waitForSelector([SEL.sidebarHeader, SEL.sidebarTree], 2000);
  if (!ready) ctx.warn('intro: sidebar not detected yet');
}

async function homeAction(ctx) {
  await ctx.highlight([SEL.sidebarTree, SEL.sidebarList]);
  await ctx.moveCursorTo([SEL.sidebarTree], { silent: true });
  await ctx.sleep(900);
  await ctx.moveCursorTo(['textarea', '[data-testid="composer-placeholder"]'], { silent: true });
  await ctx.sleep(500);
}

async function newSessionAction(ctx) {
  await ctx.click([SEL.newSession, 'button[aria-label="New session"]'], { timeoutMs: 1500, required: true });
  await ctx.waitForSelector(['textarea', '[data-testid="composer-placeholder"]'], 2500);
  await ctx.selectDemoWorkspace();
  const focused = await ctx.click(['textarea'], { timeoutMs: 1200, silent: true });
  if (!focused) ctx.warn('new-session: composer textarea not found');
}

async function promptAction(ctx) {
  const textareaReady = await ctx.waitForSelector(['textarea'], 1200);
  if (!textareaReady) ctx.warn('prompt: textarea not visible before typing');
  const clicked = await ctx.click(['textarea'], { timeoutMs: 1200, silent: true });
  if (!clicked) ctx.warn('prompt: could not click textarea, trying to type anyway');
  await ctx.typeText(PROMO_PROMPT, { delayMs: 35 });
  // Hold the prompt on screen briefly so the text is readable before sending.
  const hold = ctx.remainingMs() - 900;
  if (hold > 0) await ctx.sleep(hold);
  await ctx.pressKey('Enter');
  const navigated = await ctx.waitFor(
    `location.pathname.startsWith('/chats/') || !!document.querySelector('[data-testid="conversation-body"]')`,
    900,
  );
  if (!navigated) ctx.warn('prompt: conversation view did not appear after Enter');
}

async function streamAction(ctx) {
  const body = await ctx.waitForSelector([SEL.conversationBody], 2500);
  if (!body) ctx.warn('stream: conversation body not found');

  let toolSel = await ctx.findSelector(SEL.toolCard);
  const toolDeadline = Date.now() + Math.min(5000, ctx.remainingMs());
  while (!toolSel && Date.now() < toolDeadline && !ctx.aborted) {
    await ctx.scrollConversationBottom();
    await ctx.sleep(600);
    toolSel = await ctx.findSelector(SEL.toolCard);
  }
  if (!toolSel) throw new Error('stream: no tool call card selector matched within 5s');
  ctx.log(`stream: tool card matched ${toolSel}`);

  await ctx.scrollSelectorIntoView([toolSel]);
  await ctx.moveCursorTo([toolSel], { silent: true });
  await ctx.highlight([toolSel]);
  await ctx.sleep(1400);

  let showDetail = false;
  while (ctx.remainingMs() > 500 && !ctx.aborted) {
    await ctx.scrollConversationBottom();
    if (showDetail) {
      const detail = await ctx.findSelector(SEL.toolDetail);
      if (detail) {
        await ctx.moveCursorTo([detail], { silent: true });
        await ctx.highlight([detail]);
      } else {
        await ctx.highlight([toolSel]);
      }
    } else {
      await ctx.highlight([toolSel, ...SEL.toolDetail.slice(0, 1)]);
    }
    showDetail = !showDetail;
    await ctx.sleep(1000);
  }
  await ctx.scrollConversationBottom();
}

async function sidebarAction(ctx) {
  let clicked = await ctx.click(SEL.sessionRow, { text: '重构 API 层', timeoutMs: 1500, silent: true });
  if (!clicked) clicked = await ctx.click(SEL.sessionRow, { text: '重构', timeoutMs: 800, silent: true });
  if (!clicked) clicked = await ctx.click(SEL.sessionRow, { timeoutMs: 800 });
  if (!clicked) {
    ctx.warn('sidebar: no session row found');
    return;
  }
  await ctx.waitForSelector([SEL.conversationBody], 2000);
  await ctx.highlight([SEL.sidebarTree, SEL.sidebarList]);
  await ctx.moveCursorTo([SEL.sidebarTree], { silent: true });
  await ctx.sleepToStepEnd();
}

async function settingsAction(ctx) {
  await ctx.clearHighlight();
  const opened = await ctx.click(
    [
      SEL.settingsOpen,
      SEL.settingsFooter,
      'button[data-command="app.settings.open"]',
      '[aria-label*="Settings, " i]',
    ],
    { timeoutMs: 1500 },
  );
  if (!opened) throw new Error('settings: entry button not found');

  const nav = await ctx.waitForSelector([SEL.settingsNav], 2500);
  if (!nav) throw new Error('settings: settings sidebar did not appear');

  const tab = await ctx.click([SEL.settingsOption, 'button[role="option"]'], {
    text: 'Model providers',
    timeoutMs: 1200,
    silent: true,
  });
  if (!tab) {
    await ctx.evaluate(`(window.dispatchEvent(new CustomEvent('copilot:open-settings-tab', { detail: 'model-providers' })), true)`);
    ctx.warn('settings: Model providers option not clickable; dispatched copilot:open-settings-tab');
  }
  const panel = await ctx.waitForSelector([SEL.providerForm, SEL.providersSettings, SEL.providersPanel], 2500);
  if (!panel) throw new Error('settings: model providers panel did not appear');
  await ctx.highlight([SEL.providerForm, SEL.providersSettings, SEL.providersPanel]);
  await ctx.moveCursorTo([SEL.providerForm, SEL.providersSettings, SEL.providersPanel], { silent: true });
  await ctx.sleepToStepEnd();
}

async function outroAction(ctx) {
  await ctx.clearHighlight();
  try {
    await ctx.cdp.moveCursor(640, 420);
  } catch {}
}

export const DEFAULT_STORYBOARD = [
  {
    id: 'intro',
    at: 0,
    duration: 2.5,
    caption: '',
    voice: 'GitHub Copilot Desktop 重建版，本地优先的 AI 编程工作台。',
    action: introAction,
  },
  {
    id: 'home',
    at: 2.5,
    duration: 4,
    caption: '工作区 · 会话 · 仓库，一屏掌握',
    voice: '工作区、会话、仓库，一屏掌握。',
    action: homeAction,
  },
  {
    id: 'new-session',
    at: 6.5,
    duration: 4,
    caption: '新建会话，即刻开始',
    voice: '新建会话，即刻开始。',
    action: newSessionAction,
  },
  {
    id: 'prompt',
    at: 10.5,
    duration: 4.5,
    caption: '用一句话描述需求，AI 直接动手改代码',
    voice: '用一句话描述需求，AI 直接动手改代码。',
    action: promptAction,
  },
  {
    id: 'stream',
    at: 15,
    duration: 10,
    caption: '流式输出 · 工具调用 · 实时 diff',
    voice: '流式输出，工具调用，实时修改预览。',
    action: streamAction,
  },
  {
    id: 'sidebar',
    at: 25,
    duration: 4,
    caption: '会话与工作区，随时切换',
    voice: '会话与工作区，随时切换。',
    action: sidebarAction,
  },
  {
    id: 'settings',
    at: 29,
    duration: 5,
    caption: '任意 OpenAI / Anthropic 兼容模型',
    voice: '任意 OpenAI 或 Anthropic 兼容模型，自由接入。',
    action: settingsAction,
  },
  {
    id: 'outro',
    at: 34,
    duration: 4,
    caption: '',
    voice: 'npm start，即刻体验。',
    action: outroAction,
  },
];

export function buildStoryboardTimeline(storyboard = DEFAULT_STORYBOARD) {
  if (!Array.isArray(storyboard) || storyboard.length === 0) {
    throw new TypeError('storyboard must be a non-empty array');
  }
  const seen = new Set();
  const steps = [];
  let prevAt = -Infinity;
  let prevEnd = -Infinity;
  for (let i = 0; i < storyboard.length; i += 1) {
    const entry = storyboard[i] ?? {};
    const id = typeof entry.id === 'string' && entry.id ? entry.id : `step-${i + 1}`;
    if (seen.has(id)) throw new Error(`duplicate storyboard step id: ${id}`);
    seen.add(id);
    const at = Number(entry.at);
    const duration = Number(entry.duration);
    if (!Number.isFinite(at) || at < 0) throw new RangeError(`storyboard step "${id}" has invalid at: ${entry.at}`);
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new RangeError(`storyboard step "${id}" has invalid duration: ${entry.duration}`);
    }
    if (at <= prevAt) throw new Error(`storyboard step "${id}" at=${at} is not in ascending order`);
    if (at < prevEnd - 1e-9) {
      throw new Error(`storyboard step "${id}" overlaps previous step (at=${at}, previous end=${prevEnd})`);
    }
    const end = at + duration;
    steps.push({
      id,
      at,
      duration,
      end,
      caption: entry.caption ?? '',
      voice: entry.voice ?? entry.caption ?? '',
    });
    prevAt = at;
    prevEnd = end;
  }
  const totalDuration = steps.reduce((max, step) => Math.max(max, step.end), 0);
  return { steps, totalDuration };
}

export function resampleFrames(frames, { fps, durationSec } = {}) {
  const rate = Number(fps);
  const dur = Number(durationSec);
  if (!Number.isFinite(rate) || rate <= 0) throw new RangeError('fps must be a positive number');
  if (!Number.isFinite(dur) || dur <= 0) throw new RangeError('durationSec must be a positive number');
  const list = Array.isArray(frames)
    ? frames
        .filter((frame) => frame && typeof frame.file === 'string' && Number.isFinite(Number(frame.t)))
        .map((frame) => ({ t: Number(frame.t), file: frame.file }))
        .sort((a, b) => a.t - b.t)
    : [];
  if (list.length === 0) return [];
  const count = Math.ceil(dur * rate - 1e-9);
  const result = new Array(count);
  let cursor = 0;
  for (let i = 0; i < count; i += 1) {
    const limit = (i + 0.5) / rate;
    while (cursor + 1 < list.length && list[cursor + 1].t <= limit + 1e-9) cursor += 1;
    if (list[cursor].t > limit + 1e-9) {
      result[i] = i === 0 ? list[0].file : result[i - 1];
    } else {
      result[i] = list[cursor].file;
    }
  }
  return result;
}

export function escapeDrawtext(text) {
  return String(text ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/%/g, '\\%')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

const CAPTION_FONT_CANDIDATES = [
  'C:/Windows/Fonts/msyh.ttc',
  'C:/Windows/Fonts/msyhbd.ttc',
  'C:/Windows/Fonts/simhei.ttf',
  'C:/Windows/Fonts/segoeui.ttf',
  'C:/Windows/Fonts/arial.ttf',
];

export function getCaptionFont() {
  for (const candidate of CAPTION_FONT_CANDIDATES) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {}
  }
  return '';
}

// Minimal CDP client over the Node 24 global WebSocket: input, evaluation, screencast and overlay helpers.

const CURSOR_ID = '__promo_cursor__';
const HIGHLIGHT_STYLE_ID = '__promo_highlight_style__';

const KEY_DEFINITIONS = {
  Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
  Escape: { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 },
  Tab: { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 },
  Backspace: { key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 },
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

function noop() {}

export async function connectCdp(wsUrl, { connectTimeoutMs = 15000 } = {}) {
  if (typeof WebSocket !== 'function') throw new Error('全局 WebSocket 不可用（需要 Node 24+）');
  const socket = new WebSocket(wsUrl);
  const pending = new Map();
  const eventHandlers = new Map();
  let seq = 0;
  let closed = false;
  let lastError = null;

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`CDP WebSocket connect timeout (${connectTimeoutMs}ms)`)), connectTimeoutMs);
    socket.addEventListener('open', () => {
      clearTimeout(timer);
      resolve();
    });
    socket.addEventListener('error', (event) => {
      clearTimeout(timer);
      lastError = event?.error ?? event?.message ?? 'websocket error';
      reject(new Error(`CDP WebSocket connect failed: ${String(lastError)}`));
    });
  });

  const rejectAll = (reason) => {
    for (const [id, entry] of pending) {
      clearTimeout(entry.timer);
      entry.reject(new Error(reason));
      pending.delete(id);
    }
  };

  socket.addEventListener('close', () => {
    closed = true;
    rejectAll('CDP connection closed');
  });
  socket.addEventListener('message', (event) => {
    let message;
    try {
      message = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data));
    } catch {
      return;
    }
    if (typeof message.id === 'number') {
      const entry = pending.get(message.id);
      if (!entry) return;
      pending.delete(message.id);
      clearTimeout(entry.timer);
      if (message.error) {
        entry.reject(new Error(message.error.message || `CDP error ${message.error.code ?? ''}`));
      } else {
        entry.resolve(message.result ?? {});
      }
      return;
    }
    if (typeof message.method === 'string') {
      const handlers = eventHandlers.get(message.method);
      if (handlers) {
        for (const handler of handlers) {
          try {
            handler(message.params ?? {});
          } catch {
            // Event consumers must not break the dispatcher.
          }
        }
      }
    }
  });

  const send = (method, params = {}, timeoutMs = 30000) => {
    if (closed) return Promise.reject(new Error(`CDP connection closed before ${method}`));
    seq += 1;
    const id = seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP timeout: ${method} (${timeoutMs}ms)`));
      }, timeoutMs);
      pending.set(id, { resolve, reject, timer });
      try {
        socket.send(JSON.stringify({ id, method, params }));
      } catch (error) {
        clearTimeout(timer);
        pending.delete(id);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  };

  const on = (method, handler) => {
    const list = eventHandlers.get(method) ?? [];
    list.push(handler);
    eventHandlers.set(method, list);
    return () => {
      const current = eventHandlers.get(method) ?? [];
      const next = current.filter((entry) => entry !== handler);
      if (next.length > 0) eventHandlers.set(method, next);
      else eventHandlers.delete(method);
    };
  };

  const evaluate = async (expression, { awaitPromise = true, returnByValue = true, timeoutMs = 15000 } = {}) => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue, userGesture: true }, timeoutMs);
    if (result.exceptionDetails) {
      const detail = result.exceptionDetails.exception?.description ?? result.exceptionDetails.text ?? 'evaluation failed';
      throw new Error(`CDP evaluate failed: ${detail}`);
    }
    return result.result?.value;
  };

  const clickAt = async (x, y, { button = 'left', clickCount = 1, moveDelayMs = 40 } = {}) => {
    const px = Math.round(x);
    const py = Math.round(y);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py, button: 'none' });
    await sleep(moveDelayMs);
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button, clickCount, buttons: 1 });
    await sleep(20);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px, y: py, button, clickCount, buttons: 0 });
  };

  const findElementPoint = async (candidates, { text = '' } = {}) => {
    const expr = `(() => {
      const candidates = ${JSON.stringify(Array.isArray(candidates) ? candidates : [candidates].filter(Boolean))};
      const wanted = ${JSON.stringify(typeof text === 'string' ? text : '')};
      const visible = (el) => {
        if (!el || !(el instanceof Element)) return false;
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity || '1') > 0.05;
      };
      const norm = (value) => String(value || '').replace(/\\s+/g, ' ').trim();
      const matchesText = (el) => !wanted || norm(el.textContent).includes(wanted) || norm(el.getAttribute('aria-label')).includes(wanted);
      const center = (el) => {
        el.scrollIntoView({ block: 'center', inline: 'center' });
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
      };
      for (const selector of candidates) {
        let list = [];
        try { list = Array.from(document.querySelectorAll(selector)); } catch { continue; }
        const visibleOnes = list.filter(visible);
        const hit = wanted ? visibleOnes.find(matchesText) : visibleOnes[0];
        if (hit) return { point: center(hit), selector };
      }
      if (wanted) {
        const clickable = 'button, a, [role="button"], [role="option"], [role="menuitem"], [role="menuitemradio"], [role="treeitem"], [role="tab"], [data-sidebar-row], label, li, [tabindex]';
        const all = Array.from(document.querySelectorAll(clickable)).filter((el) => visible(el) && norm(el.textContent).includes(wanted));
        if (all.length > 0) {
          all.sort((a, b) => {
            const ra = a.getBoundingClientRect();
            const rb = b.getBoundingClientRect();
            return ra.width * ra.height - rb.width * rb.height;
          });
          return { point: center(all[0]), selector: 'text' };
        }
        const any = Array.from(document.querySelectorAll('body *')).filter((el) => {
          if (!visible(el) || el.children.length > 6) return false;
          return norm(el.textContent).includes(wanted);
        });
        if (any.length > 0) {
          any.sort((a, b) => {
            const ra = a.getBoundingClientRect();
            const rb = b.getBoundingClientRect();
            return ra.width * ra.height - rb.width * rb.height;
          });
          return { point: center(any[0]), selector: 'text-node' };
        }
      }
      return null;
    })()`;
    const result = await evaluate(expr);
    if (!result || !result.point || !Number.isFinite(result.point.x) || !Number.isFinite(result.point.y)) return null;
    return { x: result.point.x, y: result.point.y, via: result.selector };
  };

  const clickElement = async (candidates, { text = '' } = {}) => {
    const list = Array.isArray(candidates) ? candidates : candidates ? [candidates] : [];
    if (list.length === 0) return false;
    const found = await findElementPoint(list, { text });
    if (!found) return false;
    await moveCursor(found.x, found.y);
    await sleep(60);
    await clickAt(found.x, found.y);
    return true;
  };

  const typeText = async (text, { delayMs = 35 } = {}) => {
    const chars = Array.from(String(text ?? ''));
    for (const ch of chars) {
      await send('Input.insertText', { text: ch });
      if (delayMs > 0) await sleep(delayMs);
    }
  };

  const pressKey = async (key) => {
    const def = KEY_DEFINITIONS[key] ?? { key, code: key, windowsVirtualKeyCode: 0 };
    const base = {
      key: def.key,
      code: def.code,
      windowsVirtualKeyCode: def.windowsVirtualKeyCode,
      nativeVirtualKeyCode: def.windowsVirtualKeyCode,
    };
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base });
    if (def.text) await send('Input.dispatchKeyEvent', { type: 'char', ...base, text: def.text });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
  };

  const screenshot = async ({ format = 'jpeg', quality = 80 } = {}) => {
    const params = { format };
    if (format === 'jpeg') params.quality = quality;
    const result = await send('Page.captureScreenshot', params, 15000);
    return { data: result.data ?? '', format };
  };

  let screencastListeners = [];
  let screencastActive = false;
  const startScreencast = async ({ onFrame = noop, quality = 80, maxWidth = 1280, maxHeight = 800 } = {}) => {
    if (screencastActive) await stopScreencast();
    const listener = (params) => {
      const sessionId = params.sessionId;
      // Ack first: Chromium stops pushing frames until each frame is acknowledged.
      send('Page.screencastFrameAck', { sessionId }).catch(() => {});
      const timestampSec = typeof params.metadata?.timestamp === 'number' ? params.metadata.timestamp : Date.now() / 1000;
      try {
        onFrame(params.data, timestampSec);
      } catch {
        // Frame consumers are isolated from the ack path.
      }
    };
    screencastListeners.push(on('Page.screencastFrame', listener));
    screencastActive = true;
    await send('Page.startScreencast', {
      format: 'jpeg',
      quality,
      maxWidth: Math.round(maxWidth),
      maxHeight: Math.round(maxHeight),
      everyNthFrame: 1,
    });
  };

  const stopScreencast = async () => {
    if (!screencastActive) return;
    screencastActive = false;
    for (const off of screencastListeners) off();
    screencastListeners = [];
    try {
      await send('Page.stopScreencast');
    } catch {
      // Stopping a closed or already-stopped screencast is harmless.
    }
  };

  const injectCursor = async () => {
    await evaluate(`(() => {
      const id = ${JSON.stringify(CURSOR_ID)};
      let dot = document.getElementById(id);
      if (!dot) {
        dot = document.createElement('div');
        dot.id = id;
        dot.style.cssText = 'position:fixed;left:-100px;top:-100px;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:rgba(9,105,218,.85);border:2px solid #fff;box-shadow:0 0 0 4px rgba(9,105,218,.25),0 2px 6px rgba(0,0,0,.35);z-index:2147483647;pointer-events:none;transition:left 80ms linear,top 80ms linear;';
        document.documentElement.appendChild(dot);
      }
      dot.style.display = 'block';
      return true;
    })()`);
  };

  const moveCursor = async (x, y) => {
    await evaluate(`(() => {
      const dot = document.getElementById(${JSON.stringify(CURSOR_ID)});
      if (!dot) return false;
      dot.style.left = ${JSON.stringify(String(Math.round(x)))} + 'px';
      dot.style.top = ${JSON.stringify(String(Math.round(y)))} + 'px';
      return true;
    })()`);
  };

  const removeCursor = async () => {
    await evaluate(`(() => { document.getElementById(${JSON.stringify(CURSOR_ID)})?.remove(); return true; })()`);
  };

  const highlight = async (selectors) => {
    const list = Array.isArray(selectors) ? selectors : selectors ? [selectors] : [];
    const css = list.length
      ? `${list.join(',')} { outline: 3px solid #0969da !important; outline-offset: 4px !important; border-radius: 8px !important; box-shadow: 0 0 0 6px rgba(9,105,218,.18) !important; }`
      : '';
    await evaluate(`(() => {
      const styleId = ${JSON.stringify(HIGHLIGHT_STYLE_ID)};
      let style = document.getElementById(styleId);
      if (!style) {
        style = document.createElement('style');
        style.id = styleId;
        document.head.appendChild(style);
      }
      style.textContent = ${JSON.stringify(css)};
      return true;
    })()`);
  };

  const clearHighlight = async () => {
    await evaluate(`(() => {
      const style = document.getElementById(${JSON.stringify(HIGHLIGHT_STYLE_ID)});
      if (style) style.remove();
      return true;
    })()`);
  };

  const waitFor = async (expr, timeoutMs = 15000, intervalMs = 120) => {
    const deadline = Date.now() + timeoutMs;
    let lastValue = undefined;
    while (Date.now() < deadline) {
      try {
        lastValue = await evaluate(expr, { timeoutMs: Math.min(5000, Math.max(500, deadline - Date.now())) });
        if (lastValue) return lastValue;
      } catch {
        // Keep polling until the deadline.
      }
      await sleep(intervalMs);
    }
    return false;
  };

  const close = () => {
    if (closed) return;
    closed = true;
    try {
      for (const off of screencastListeners) off();
      screencastListeners = [];
      socket.close();
    } catch {
      // Closing an already-closed socket is fine.
    }
    rejectAll('CDP client closed');
  };

  try {
    await send('Page.enable');
    await send('Runtime.enable');
  } catch (error) {
    close();
    throw error;
  }

  return {
    send,
    on,
    evaluate,
    clickAt,
    clickElement,
    typeText,
    pressKey,
    screenshot,
    startScreencast,
    stopScreencast,
    injectCursor,
    moveCursor,
    removeCursor,
    highlight,
    clearHighlight,
    waitFor,
    close,
    get closed() {
      return closed;
    },
  };
}

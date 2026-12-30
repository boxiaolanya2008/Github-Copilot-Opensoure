// Local OpenAI-compatible mock LLM: streams Chinese markdown and one list_dir tool call round.

import fs from 'node:fs';
import http from 'node:http';

const MODEL_ID = 'promo-model';
const DEFAULT_TOOL_NAME = 'list_dir';
const DEFAULT_FINAL_MARKDOWN = [
  '### 重构完成',
  '',
  '已将 `src/app.ts` 里的 API 层拆分为独立模块，逻辑更清晰、类型更完整：',
  '',
  '- 抽出 `request()` 统一拼接 `API_BASE` 并处理非 2xx 响应',
  '- 移除 `any`，为 `fetchUser` 补充返回类型 `Promise<User>`',
  '- 错误统一抛出带状态码的 `ApiError`，方便调用方区分网络失败',
  '- 保持 `greet()` 等纯函数行为不变，避免回归',
  '',
  '```ts',
  'export async function request<T>(path: string): Promise<T> {',
  '  const res = await fetch(`${API_BASE}${path}`);',
  '  if (!res.ok) throw new ApiError(res.status, await res.text());',
  '  return (await res.json()) as T;',
  '}',
  '```',
  '',
  '需要我把这些改动整理成一次提交吗？',
].join('\n');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function splitText(text, targetSize) {
  const chars = Array.from(text);
  const pieces = [];
  let index = 0;
  while (index < chars.length) {
    const step = targetSize + (index % 3);
    pieces.push(chars.slice(index, index + step).join(''));
    index += step;
  }
  return pieces;
}

function splitArguments(json, piecesCount) {
  const count = Math.max(1, Math.min(piecesCount, json.length));
  const size = Math.ceil(json.length / count);
  const parts = [];
  for (let offset = 0; offset < json.length; offset += size) parts.push(json.slice(offset, offset + size));
  return parts;
}

function chunkEnvelope(delta, finishReason = null) {
  return {
    id: 'chatcmpl-promo',
    object: 'chat.completion.chunk',
    created: Math.floor(Date.now() / 1000),
    model: MODEL_ID,
    choices: [{ index: 0, delta, finish_reason: finishReason }],
  };
}

function usageChunk() {
  return {
    choices: [{ index: 0, delta: {}, finish_reason: null }],
    usage: { prompt_tokens: 12, completion_tokens: 90, total_tokens: 102 },
  };
}

function writeSse(res, payload) {
  const data = typeof payload === 'string' ? payload : JSON.stringify(payload);
  res.write(`data: ${data}\n\n`);
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function describeRequest(body) {
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const tools = Array.isArray(body.tools) ? body.tools : [];
  return {
    at: new Date().toISOString(),
    model: body.model ?? null,
    stream: body.stream !== false,
    roles: messages.map((message) => (message && typeof message.role === 'string' ? message.role : '?')),
    tools: tools
      .map((tool) => (tool && tool.function && typeof tool.function.name === 'string' ? tool.function.name : null))
      .filter(Boolean),
  };
}

function wantsToolTurn(body) {
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const tools = Array.isArray(body.tools) ? body.tools : [];
  if (tools.length === 0) return false;
  if (messages.some((message) => message && message.role === 'tool')) return false;
  return messages.some((message) => message && message.role === 'user');
}

function toolCallArgs(body, workspacePath, script) {
  const tools = Array.isArray(body.tools) ? body.tools : [];
  const available = new Set(
    tools.map((tool) => (tool && tool.function && typeof tool.function.name === 'string' ? tool.function.name : '')).filter(Boolean),
  );
  const configured = script && script.toolCall ? script.toolCall : {};
  const name = available.has(configured.name) ? configured.name : available.has(DEFAULT_TOOL_NAME) ? DEFAULT_TOOL_NAME : [...available][0];
  const args = configured.arguments ? configured.arguments : { path: workspacePath || '.' };
  return { name, args };
}

export async function startMockLlm(options = {}) {
  const { script = {}, logFile = null, workspacePath = '', chunkDelayMs = null } = options;
  const delayFor = (index) => (typeof chunkDelayMs === 'number' ? chunkDelayMs : 25 + ((index * 7) % 16));
  const finalMarkdown = typeof script.finalMarkdown === 'string' && script.finalMarkdown.length > 0 ? script.finalMarkdown : DEFAULT_FINAL_MARKDOWN;
  const listeners = new Set();

  const logLine = (entry) => {
    if (!logFile) return;
    try {
      fs.mkdirSync(logFile.replace(/[\\/][^\\/]+$/, ''), { recursive: true });
      fs.appendFileSync(logFile, `${JSON.stringify(entry)}\n`);
    } catch {
      // Request logging is diagnostic only.
    }
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const json = (status, payload) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      res.end(JSON.stringify(payload));
    };
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' });
      res.end();
      return;
    }
    if (req.method === 'GET' && /\/models\/?$/.test(url.pathname)) {
      json(200, { object: 'list', data: [{ id: MODEL_ID, object: 'model', owned_by: 'promo' }] });
      return;
    }
    if (req.method === 'POST' && /\/chat\/completions\/?$/.test(url.pathname)) {
      const body = await readJsonBody(req);
      logLine(describeRequest(body));
      const stream = body.stream !== false;
      const hasTool = wantsToolTurn(body);
      const tool = hasTool ? toolCallArgs(body, workspacePath, script) : null;

      if (!stream) {
        const message = hasTool
          ? {
              role: 'assistant',
              content: null,
              tool_calls: [
                { id: 'call_promo_1', type: 'function', function: { name: tool.name, arguments: JSON.stringify(tool.args) } },
              ],
            }
          : { role: 'assistant', content: finalMarkdown };
        json(200, {
          id: 'chatcmpl-promo',
          object: 'chat.completion',
          created: Math.floor(Date.now() / 1000),
          model: MODEL_ID,
          choices: [{ index: 0, message, finish_reason: hasTool ? 'tool_calls' : 'stop' }],
          usage: { prompt_tokens: 12, completion_tokens: 90, total_tokens: 102 },
        });
        return;
      }

      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': '*',
      });
      listeners.add(res);
      const cleanup = () => listeners.delete(res);
      res.on('close', cleanup);
      req.on('close', cleanup);

      let index = 0;
      const send = async (payload) => {
        if (res.writableEnded) return false;
        writeSse(res, payload);
        await sleep(delayFor(index));
        index += 1;
        return !res.writableEnded;
      };

      if (hasTool) {
        const rawArgs = JSON.stringify(tool.args);
        const argPieces = splitArguments(rawArgs, 4);
        const first = argPieces[0] ?? '';
        if (!(await send(chunkEnvelope({ role: 'assistant', content: '', tool_calls: [{ index: 0, id: 'call_promo_1', type: 'function', function: { name: tool.name, arguments: '' } }] })))) return;
        for (let pieceIndex = 0; pieceIndex < argPieces.length; pieceIndex += 1) {
          const piece = argPieces[pieceIndex];
          if (pieceIndex === 0) {
            const ok = await send(chunkEnvelope({ tool_calls: [{ index: 0, function: { arguments: first } }] }));
            if (!ok) return;
          } else {
            const ok = await send(chunkEnvelope({ tool_calls: [{ index: 0, function: { arguments: piece } }] }));
            if (!ok) return;
          }
        }
        if (!(await send(chunkEnvelope({}, 'tool_calls')))) return;
        writeSse(res, usageChunk());
        writeSse(res, '[DONE]');
        res.end();
        return;
      }

      const pieces = splitText(finalMarkdown, 12);
      if (!(await send(chunkEnvelope({ role: 'assistant', content: '' })))) return;
      for (const piece of pieces) {
        if (!(await send(chunkEnvelope({ content: piece })))) return;
      }
      if (!(await send(chunkEnvelope({}, 'stop')))) return;
      writeSse(res, usageChunk());
      writeSse(res, '[DONE]');
      res.end();
      return;
    }
    json(404, { error: { message: `Unknown mock LLM route: ${req.method} ${url.pathname}` } });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const baseUrl = `http://127.0.0.1:${port}/v1`;

  const close = () =>
    new Promise((resolve) => {
      for (const res of listeners) {
        try {
          res.end();
        } catch {}
      }
      listeners.clear();
      server.close(() => resolve());
      server.closeAllConnections?.();
    });

  return { port, baseUrl, close };
}

export { DEFAULT_FINAL_MARKDOWN, MODEL_ID };

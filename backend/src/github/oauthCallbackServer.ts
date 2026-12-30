import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { DEFAULT_OAUTH_CALLBACK_PATH } from './oauthConfig';

export interface OAuthCallbackServerOptions {
  host?: string;
  port?: number;
  path?: string;
}

export interface OAuthCallbackResult {
  code: string | null;
  state: string | null;
  error: string | null;
  errorDescription: string | null;
}

export interface OAuthCallbackServer {
  redirectUri: string;
  port: number;
  path: string;
  waitForCallback(timeoutMs: number): Promise<OAuthCallbackResult>;
  close(): Promise<void>;
}

export function normalizeOAuthCallbackPath(raw: string | undefined): string {
  const value = (raw ?? DEFAULT_OAUTH_CALLBACK_PATH).trim();
  if (!value) return DEFAULT_OAUTH_CALLBACK_PATH;
  return value.startsWith('/') ? value : `/${value}`;
}

export function buildOAuthCallbackRedirectUri(port: number, path: string = DEFAULT_OAUTH_CALLBACK_PATH, host = '127.0.0.1'): string {
  const reachableHost = host === '0.0.0.0' || host === '::' || host === '[::]' ? '127.0.0.1' : host;
  return `http://${reachableHost}:${port}${normalizeOAuthCallbackPath(path)}`;
}

function successHtml(): string {
  return '<!doctype html><html><head><meta charset="utf-8"><title>Signed in to GitHub</title></head><body style="font-family:system-ui,sans-serif;padding:40px"><h1>You are signed in</h1><p>You can close this tab and return to the app.</p></body></html>';
}

function failureHtml(message: string): string {
  const escaped = message.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch);
  return `<!doctype html><html><head><meta charset="utf-8"><title>Sign in failed</title></head><body style="font-family:system-ui,sans-serif;padding:40px"><h1>Sign in failed</h1><p>${escaped}</p><p>You can close this tab and return to the app.</p></body></html>`;
}

export async function startOAuthCallbackServer(options: OAuthCallbackServerOptions = {}): Promise<OAuthCallbackServer> {
  const listenHost = options.host ?? '127.0.0.1';
  const callbackPath = normalizeOAuthCallbackPath(options.path);
  let resolveCallback: ((result: OAuthCallbackResult) => void) | null = null;
  let settled = false;

  const finish = (result: OAuthCallbackResult, response: ServerResponse, status: number, body: string) => {
    if (!settled) {
      settled = true;
      resolveCallback?.(result);
    }
    response.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' });
    response.end(body);
  };

  const server: Server = createServer((request: IncomingMessage, response: ServerResponse) => {
    const url = new URL(request.url ?? '/', `http://${listenHost}`);
    if (url.pathname !== callbackPath) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }
    const error = url.searchParams.get('error');
    const errorDescription = url.searchParams.get('error_description');
    const result: OAuthCallbackResult = {
      code: url.searchParams.get('code'),
      state: url.searchParams.get('state'),
      error,
      errorDescription,
    };
    if (error || !result.code) {
      finish(result, response, 400, failureHtml(errorDescription || error || 'GitHub did not return an authorization code.'));
      return;
    }
    finish(result, response, 200, successHtml());
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 0, listenHost, () => resolve());
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : options.port ?? 0;
  const redirectUri = buildOAuthCallbackRedirectUri(port, callbackPath, listenHost);

  return {
    redirectUri,
    port,
    path: callbackPath,
    waitForCallback(timeoutMs: number): Promise<OAuthCallbackResult> {
      if (settled) return Promise.resolve({ code: null, state: null, error: 'already_settled', errorDescription: null });
      return new Promise<OAuthCallbackResult>((resolve) => {
        let timer: ReturnType<typeof setTimeout> | null = null;
        resolveCallback = (result) => {
          if (timer) clearTimeout(timer);
          resolve(result);
        };
        timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          resolve({ code: null, state: null, error: 'timeout', errorDescription: 'Timed out waiting for GitHub authorization.' });
        }, timeoutMs);
      });
    },
    close(): Promise<void> {
      return new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections?.();
      });
    },
  };
}

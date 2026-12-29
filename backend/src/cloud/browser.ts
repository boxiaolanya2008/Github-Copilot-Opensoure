import { spawn as nodeSpawn } from 'node:child_process';

export interface BrowserSpawnOptions {
  detached?: boolean;
  stdio?: 'ignore';
  windowsHide?: boolean;
  windowsVerbatimArguments?: boolean;
}

export interface BrowserChildProcess {
  once(event: 'spawn' | 'error', listener: (...args: unknown[]) => void): unknown;
  unref?: () => void;
}

export type BrowserSpawn = (command: string, args: string[], options: BrowserSpawnOptions) => BrowserChildProcess;

export interface OpenBrowserOptions {
  platform?: NodeJS.Platform;
  spawnImpl?: BrowserSpawn;
}

export interface OpenBrowserResult {
  opened: boolean;
  url: string;
  command?: string;
  error?: string;
}

export interface BrowserLaunchCommand {
  command: string;
  args: string[];
  options: BrowserSpawnOptions;
}

export function buildBrowserLaunchCommand(rawUrl: string, platform: NodeJS.Platform = process.platform): BrowserLaunchCommand {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid URL: ${rawUrl}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Only http(s) URLs can be opened in the browser: ${rawUrl}`);
  }
  const url = parsed.toString();
  if (platform === 'win32') {
    // cmd.exe interprets metacharacters even inside start's arguments; URL serialization already encodes quotes.
    return {
      command: 'cmd.exe',
      args: ['/d', '/s', '/c', `start "" "${url}"`],
      options: { windowsVerbatimArguments: true, windowsHide: true, detached: true, stdio: 'ignore' },
    };
  }
  if (platform === 'darwin') {
    return { command: 'open', args: [url], options: { detached: true, stdio: 'ignore' } };
  }
  return { command: 'xdg-open', args: [url], options: { detached: true, stdio: 'ignore' } };
}

export function openSystemBrowser(rawUrl: string, options: OpenBrowserOptions = {}): Promise<OpenBrowserResult> {
  const platform = options.platform ?? process.platform;
  const spawnImpl: BrowserSpawn = options.spawnImpl ?? (nodeSpawn as unknown as BrowserSpawn);
  let launch: BrowserLaunchCommand;
  try {
    launch = buildBrowserLaunchCommand(rawUrl, platform);
  } catch (err) {
    return Promise.resolve({ opened: false, url: rawUrl, error: err instanceof Error ? err.message : String(err) });
  }
  return new Promise<OpenBrowserResult>((resolve) => {
    let child: BrowserChildProcess;
    try {
      child = spawnImpl(launch.command, launch.args, launch.options);
    } catch (err) {
      resolve({ opened: false, url: rawUrl, command: launch.command, error: err instanceof Error ? err.message : String(err) });
      return;
    }
    let settled = false;
    const settle = (result: OpenBrowserResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    try {
      child.once('error', (err) => {
        settle({
          opened: false,
          url: rawUrl,
          command: launch.command,
          error: err instanceof Error ? err.message : String(err),
        });
      });
      child.once('spawn', () => {
        settle({ opened: true, url: rawUrl, command: launch.command });
      });
      child.unref?.();
    } catch (err) {
      settle({ opened: false, url: rawUrl, command: launch.command, error: err instanceof Error ? err.message : String(err) });
    }
  });
}

import { spawn as nodeSpawn } from 'node:child_process';
import { homedir } from 'node:os';

export interface FolderPickerOptions {
  title?: string;
  initialPath?: string;
  platform?: NodeJS.Platform;
  spawnImpl?: FolderPickerSpawn;
  timeoutMs?: number;
}

export interface FolderPickerResult {
  path: string | null;
  cancelled: boolean;
  error?: string;
}

export interface FolderPickerSpawnOptions {
  windowsHide?: boolean;
  shell?: false;
  env?: NodeJS.ProcessEnv;
  stdio?: ['ignore', 'pipe', 'pipe'];
}

export interface FolderPickerStream {
  on(event: 'data', listener: (chunk: Buffer | string) => void): unknown;
}

export interface FolderPickerChildProcess {
  stdout?: FolderPickerStream | null;
  stderr?: FolderPickerStream | null;
  once(event: 'error', listener: (err: unknown) => void): unknown;
  once(event: 'close', listener: (code: number | null, signal: string | null) => void): unknown;
  kill(signal?: NodeJS.Signals | number): unknown;
}

export type FolderPickerSpawn = (
  command: string,
  args: string[],
  options: FolderPickerSpawnOptions,
) => FolderPickerChildProcess;

export interface FolderPickerLaunch {
  command: string;
  args: string[];
  options: FolderPickerSpawnOptions;
  cancelExitCodes?: number[];
  cancelStderrPattern?: RegExp;
}

const DEFAULT_TITLE = 'Select a folder';
const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000;

const WINDOWS_DIALOG_SCRIPT = [
  '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
  'Add-Type -AssemblyName System.Windows.Forms',
  '$dialog = New-Object System.Windows.Forms.FolderBrowserDialog',
  '$dialog.Description = $env:COPILOT_FOLDER_PICKER_TITLE',
  '$dialog.UseDescriptionForTitle = $true',
  'if ($env:COPILOT_FOLDER_PICKER_INITIAL) { $dialog.SelectedPath = $env:COPILOT_FOLDER_PICKER_INITIAL }',
  '$owner = New-Object System.Windows.Forms.Form',
  '$owner.TopMost = $true',
  '$owner.ShowInTaskbar = $false',
  '$result = $dialog.ShowDialog($owner)',
  'if ($result -eq [System.Windows.Forms.DialogResult]::OK -and $dialog.SelectedPath) { [Console]::Out.Write($dialog.SelectedPath) }',
  '$owner.Dispose()',
  '$dialog.Dispose()',
].join('\n');

function normalizeTitle(title: unknown): string {
  if (typeof title !== 'string') return DEFAULT_TITLE;
  const trimmed = title.replace(/[\r\n]+/g, ' ').trim();
  return trimmed.length > 0 ? trimmed : DEFAULT_TITLE;
}

function normalizeInitialPath(initialPath: unknown): string {
  return typeof initialPath === 'string' ? initialPath.trim() : '';
}

function escapeAppleScriptString(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function buildWindowsLaunch(rawTitle: unknown, rawInitialPath: unknown): FolderPickerLaunch {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    COPILOT_FOLDER_PICKER_TITLE: normalizeTitle(rawTitle),
  };
  const initialPath = normalizeInitialPath(rawInitialPath);
  if (initialPath) env.COPILOT_FOLDER_PICKER_INITIAL = initialPath;
  else delete env.COPILOT_FOLDER_PICKER_INITIAL;
  // User-controlled title/path travel via environment variables so the PowerShell script stays constant.
  return {
    command: 'powershell.exe',
    args: ['-NoProfile', '-NonInteractive', '-STA', '-WindowStyle', 'Hidden', '-Command', WINDOWS_DIALOG_SCRIPT],
    options: { windowsHide: true, shell: false, env, stdio: ['ignore', 'pipe', 'pipe'] },
  };
}

function buildMacLaunch(rawTitle: unknown, rawInitialPath: unknown): FolderPickerLaunch {
  const title = escapeAppleScriptString(normalizeTitle(rawTitle));
  const initialPath = normalizeInitialPath(rawInitialPath);
  const location = initialPath ? ` default location POSIX file "${escapeAppleScriptString(initialPath)}"` : '';
  const script = `POSIX path of (choose folder with prompt "${title}"${location})`;
  return {
    command: 'osascript',
    args: ['-e', script],
    options: { shell: false, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] },
    cancelExitCodes: [1],
    cancelStderrPattern: /user cancel(?:ed|led)?|\(-128\)/i,
  };
}

function buildLinuxLaunches(rawTitle: unknown, rawInitialPath: unknown): FolderPickerLaunch[] {
  const title = normalizeTitle(rawTitle);
  const initialPath = normalizeInitialPath(rawInitialPath);
  const zenityArgs = ['--file-selection', '--directory', '--title', title];
  if (initialPath) zenityArgs.push('--filename', initialPath.endsWith('/') ? initialPath : `${initialPath}/`);
  const kdialogArgs = ['--getexistingdirectory', initialPath || homedir(), '--title', title];
  return [
    {
      command: 'zenity',
      args: zenityArgs,
      options: { shell: false, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] },
      cancelExitCodes: [1],
    },
    {
      command: 'kdialog',
      args: kdialogArgs,
      options: { shell: false, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] },
      cancelExitCodes: [1],
    },
  ];
}

export function buildFolderPickerLaunches(
  options: Pick<FolderPickerOptions, 'title' | 'initialPath'> = {},
  platform: NodeJS.Platform = process.platform,
): FolderPickerLaunch[] {
  if (platform === 'win32') return [buildWindowsLaunch(options.title, options.initialPath)];
  if (platform === 'darwin') return [buildMacLaunch(options.title, options.initialPath)];
  if (platform === 'linux') return buildLinuxLaunches(options.title, options.initialPath);
  return [];
}

function stripTrailingPathSeparators(value: string, platform: NodeJS.Platform): string {
  if (platform === 'win32') return value.replace(/[\\/]+$/, '');
  const stripped = value.replace(/\/+$/, '');
  return stripped.length > 0 ? stripped : value;
}

function isMissingExecutableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  return code === 'ENOENT' || code === 'EACCES';
}

export function pickFolder(options: FolderPickerOptions = {}): Promise<FolderPickerResult> {
  const platform = options.platform ?? process.platform;
  const spawnImpl: FolderPickerSpawn = options.spawnImpl ?? (nodeSpawn as unknown as FolderPickerSpawn);
  const timeoutMs = typeof options.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : DEFAULT_TIMEOUT_MS;
  const launches = buildFolderPickerLaunches(options, platform);
  if (launches.length === 0) {
    return Promise.resolve({ path: null, cancelled: false, error: `Folder picker is not supported on platform: ${platform}` });
  }
  return runLaunch(launches, 0, platform, spawnImpl, timeoutMs);
}

function runLaunch(
  launches: FolderPickerLaunch[],
  index: number,
  platform: NodeJS.Platform,
  spawnImpl: FolderPickerSpawn,
  timeoutMs: number,
): Promise<FolderPickerResult> {
  const launch = launches[index];
  const hasFallback = index + 1 < launches.length;
  return new Promise<FolderPickerResult>((resolve) => {
    let settled = false;
    let timedOut = false;
    let child: FolderPickerChildProcess;
    const settle = (result: FolderPickerResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    try {
      child = spawnImpl(launch.command, launch.args, launch.options);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (hasFallback && isMissingExecutableError(err)) {
        void runLaunch(launches, index + 1, platform, spawnImpl, timeoutMs).then(settle);
        return;
      }
      resolve({ path: null, cancelled: false, error: message });
      return;
    }
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill();
      } catch {
        // The process may already have exited between the timeout firing and kill.
      }
      settle({ path: null, cancelled: false, error: `Folder picker timed out after ${timeoutMs} ms` });
    }, timeoutMs);

    const stdoutChunks: string[] = [];
    const stderrChunks: string[] = [];
    child.stdout?.on('data', (chunk) => stdoutChunks.push(typeof chunk === 'string' ? chunk : chunk.toString('utf8')));
    child.stderr?.on('data', (chunk) => stderrChunks.push(typeof chunk === 'string' ? chunk : chunk.toString('utf8')));

    child.once('error', (err) => {
      if (timedOut || settled) return;
      if (hasFallback && isMissingExecutableError(err)) {
        clearTimeout(timer);
        settled = true;
        void runLaunch(launches, index + 1, platform, spawnImpl, timeoutMs).then((next) => resolve(next));
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      settle({ path: null, cancelled: false, error: message });
    });

    child.once('close', (code, signal) => {
      if (timedOut || settled) return;
      const stdout = stripTrailingPathSeparators(stdoutChunks.join('').replace(/^\uFEFF/, '').replace(/[\r\n]+$/, ''), platform);
      const stderr = stderrChunks.join('').replace(/[\r\n]+$/, '').trim();
      if (code === 0) {
        if (stdout.length === 0) settle({ path: null, cancelled: true });
        else settle({ path: stdout, cancelled: false });
        return;
      }
      const cancelledByCode =
        (code === null ? signal !== null : false) ||
        (typeof code === 'number' && (launch.cancelExitCodes ?? []).includes(code) && stdout.length === 0 && !stderr);
      const cancelledByStderr = launch.cancelStderrPattern ? launch.cancelStderrPattern.test(stderr) : false;
      if (cancelledByCode || cancelledByStderr) {
        settle({ path: null, cancelled: true });
        return;
      }
      const detail = stderr || (signal ? `terminated by signal ${signal}` : `exit code ${code}`);
      settle({ path: null, cancelled: false, error: `${launch.command} failed: ${detail}` });
    });
  });
}

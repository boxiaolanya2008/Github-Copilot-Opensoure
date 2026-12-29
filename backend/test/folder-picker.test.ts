import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import {
  buildFolderPickerLaunches,
  pickFolder,
  type FolderPickerChildProcess,
  type FolderPickerSpawn,
  type FolderPickerSpawnOptions,
} from '../src/workspace/folderPicker';
import { CommandRegistry } from '../src/registry';
import { PICK_LOCAL_FOLDER_COMMAND, registerCommands } from '../src/commands/folderPicker';

class FakeChild extends EventEmitter implements FolderPickerChildProcess {
  stdout = new EventEmitter();
  stderr = new EventEmitter();
  killed = false;

  kill(): boolean {
    this.killed = true;
    return true;
  }

  writeStdout(text: string): void {
    this.stdout.emit('data', Buffer.from(text, 'utf8'));
  }

  writeStderr(text: string): void {
    this.stderr.emit('data', Buffer.from(text, 'utf8'));
  }

  exit(code: number | null, signal: NodeJS.Signals | null = null): void {
    this.emit('close', code, signal);
  }
}

interface SpawnCall {
  command: string;
  args: string[];
  options: FolderPickerSpawnOptions;
  child: FakeChild;
}

type Behavior = (call: Omit<SpawnCall, 'child'>) => {
  stdout?: string;
  stderr?: string;
  code?: number | null;
  signal?: NodeJS.Signals | null;
  error?: Error;
  hang?: boolean;
};

function createFakeSpawn(behavior: Behavior): { calls: SpawnCall[]; spawnImpl: FolderPickerSpawn } {
  const calls: SpawnCall[] = [];
  const spawnImpl: FolderPickerSpawn = (command, args, options) => {
    const child = new FakeChild();
    const call = { command, args, options, child };
    calls.push(call);
    const plan = behavior({ command, args, options });
    setImmediate(() => {
      if (plan.error) {
        child.emit('error', plan.error);
        return;
      }
      if (plan.hang) return;
      if (plan.stdout) child.writeStdout(plan.stdout);
      if (plan.stderr) child.writeStderr(plan.stderr);
      child.exit(plan.code === undefined ? 0 : plan.code, plan.signal ?? null);
    });
    return child;
  };
  return { calls, spawnImpl };
}

describe('folder picker launch commands', () => {
  it('builds a Windows PowerShell WinForms FolderBrowserDialog command with no user input in the script', () => {
    const maliciousTitle = 'Pick"; Remove-Item -Recurse C:\\ $(whoami)';
    const maliciousPath = 'C:\\tmp\\a"b\'c; rm -rf /';
    const [launch] = buildFolderPickerLaunches({ title: maliciousTitle, initialPath: maliciousPath }, 'win32');
    expect(launch.command).toBe('powershell.exe');
    expect(launch.args).toContain('-STA');
    expect(launch.args).toContain('-NoProfile');
    expect(launch.args).toContain('-NonInteractive');
    const script = launch.args[launch.args.length - 1];
    expect(script).toContain('Add-Type -AssemblyName System.Windows.Forms');
    expect(script).toContain('System.Windows.Forms.FolderBrowserDialog');
    expect(script).toContain('UseDescriptionForTitle');
    expect(script).toContain('$owner.TopMost = $true');
    expect(script).not.toContain(maliciousTitle);
    expect(script).not.toContain('Remove-Item -Recurse C:\\');
    expect(script).not.toContain('a"b');
    expect(launch.args.join(' ')).not.toContain('Remove-Item');
    expect(launch.options.shell).toBe(false);
    expect(launch.options.env?.COPILOT_FOLDER_PICKER_TITLE).toBe('Pick"; Remove-Item -Recurse C:\\ $(whoami)');
    expect(launch.options.env?.COPILOT_FOLDER_PICKER_INITIAL).toBe(maliciousPath);
  });

  it('uses the default title and omits the initial env var when not supplied', () => {
    const [launch] = buildFolderPickerLaunches({}, 'win32');
    expect(launch.options.env?.COPILOT_FOLDER_PICKER_TITLE).toBe('Select a folder');
    expect(launch.options.env?.COPILOT_FOLDER_PICKER_INITIAL).toBeUndefined();
  });

  it('builds an osascript choose folder command on macOS', () => {
    const [launch] = buildFolderPickerLaunches({ title: 'Choose "repo"', initialPath: '/Users/me/Code' }, 'darwin');
    expect(launch.command).toBe('osascript');
    expect(launch.args[0]).toBe('-e');
    expect(launch.args[1]).toContain('choose folder with prompt "Choose \\"repo\\""');
    expect(launch.args[1]).toContain('default location POSIX file "/Users/me/Code"');
  });

  it('builds zenity and kdialog fallbacks on Linux', () => {
    const launches = buildFolderPickerLaunches({ title: 'Select a folder', initialPath: '/home/me/work' }, 'linux');
    expect(launches.map((launch) => launch.command)).toEqual(['zenity', 'kdialog']);
    expect(launches[0].args).toEqual(['--file-selection', '--directory', '--title', 'Select a folder', '--filename', '/home/me/work/']);
    expect(launches[1].args).toEqual(['--getexistingdirectory', '/home/me/work', '--title', 'Select a folder']);
  });
});

describe('pickFolder', () => {
  it('parses a Windows selection containing spaces, Chinese characters and CRLF', async () => {
    const { calls, spawnImpl } = createFakeSpawn(() => ({ stdout: 'C:\\Users\\张三\\My Projects\\测试 目录\r\n', code: 0 }));
    const result = await pickFolder({ platform: 'win32', spawnImpl });
    expect(result).toEqual({ path: 'C:\\Users\\张三\\My Projects\\测试 目录', cancelled: false });
    expect(calls).toHaveLength(1);
    expect(calls[0].command).toBe('powershell.exe');
    expect(calls[0].options.windowsHide).toBe(true);
  });

  it('treats empty stdout with exit code 0 as cancelled', async () => {
    const { spawnImpl } = createFakeSpawn(() => ({ stdout: '', stderr: '', code: 0 }));
    const result = await pickFolder({ platform: 'win32', spawnImpl });
    expect(result).toEqual({ path: null, cancelled: true });
  });

  it('returns an error on non-zero exit', async () => {
    const { spawnImpl } = createFakeSpawn(() => ({ code: 1, stderr: 'Access denied' }));
    const result = await pickFolder({ platform: 'win32', spawnImpl });
    expect(result.path).toBeNull();
    expect(result.cancelled).toBe(false);
    expect(result.error).toContain('powershell.exe failed');
    expect(result.error).toContain('Access denied');
  });

  it('returns an error instead of throwing when spawning fails', async () => {
    const { spawnImpl } = createFakeSpawn(() => ({ error: new Error('spawn failed') }));
    const result = await pickFolder({ platform: 'win32', spawnImpl });
    expect(result).toEqual({ path: null, cancelled: false, error: 'spawn failed' });
  });

  it('parses macOS osascript output and strips the trailing slash', async () => {
    const { calls, spawnImpl } = createFakeSpawn(() => ({ stdout: '/Users/me/My Folder/\n', code: 0 }));
    const result = await pickFolder({ platform: 'darwin', initialPath: '/Users/me', spawnImpl });
    expect(result).toEqual({ path: '/Users/me/My Folder', cancelled: false });
    expect(calls[0].command).toBe('osascript');
  });

  it('reports macOS user cancellation as cancelled', async () => {
    const { spawnImpl } = createFakeSpawn(() => ({ code: 1, stderr: 'execution error: User canceled. (-128)' }));
    const result = await pickFolder({ platform: 'darwin', spawnImpl });
    expect(result).toEqual({ path: null, cancelled: true });
  });

  it('falls back from zenity to kdialog on Linux when zenity is missing', async () => {
    const { calls, spawnImpl } = createFakeSpawn(({ command }) => {
      if (command === 'zenity') return { error: Object.assign(new Error('spawn zenity ENOENT'), { code: 'ENOENT' }) };
      return { stdout: '/home/me/repo\n', code: 0 };
    });
    const result = await pickFolder({ platform: 'linux', initialPath: '/home/me', spawnImpl });
    expect(result).toEqual({ path: '/home/me/repo', cancelled: false });
    expect(calls.map((call) => call.command)).toEqual(['zenity', 'kdialog']);
  });

  it('treats linux exit code 1 with empty output as cancelled', async () => {
    const { spawnImpl } = createFakeSpawn(() => ({ code: 1, stdout: '', stderr: '' }));
    const result = await pickFolder({ platform: 'linux', spawnImpl });
    expect(result).toEqual({ path: null, cancelled: true });
  });

  it('kills the picker and returns an error on timeout', async () => {
    const { calls, spawnImpl } = createFakeSpawn(() => ({ hang: true }));
    const result = await pickFolder({ platform: 'win32', spawnImpl, timeoutMs: 20 });
    expect(result.path).toBeNull();
    expect(result.cancelled).toBe(false);
    expect(result.error).toContain('timed out');
    expect(calls[0].child.killed).toBe(true);
  });

  it('returns an error for unsupported platforms without spawning', async () => {
    const spawnImpl = vi.fn();
    const result = await pickFolder({ platform: 'aix' as NodeJS.Platform, spawnImpl });
    expect(result.cancelled).toBe(false);
    expect(result.error).toContain('not supported');
    expect(spawnImpl).not.toHaveBeenCalled();
  });
});

describe('pick_local_folder command', () => {
  it('registers pick_local_folder and forwards title/initialPath', async () => {
    const folderPickerModule = await import('../src/workspace/folderPicker');
    const spy = vi.spyOn(folderPickerModule, 'pickFolder').mockResolvedValue({ path: 'D:\\repo', cancelled: false });
    const registry = new CommandRegistry();
    registerCommands(registry);
    expect(registry.list()).toContain(PICK_LOCAL_FOLDER_COMMAND);
    const result = await registry.dispatch(
      PICK_LOCAL_FOLDER_COMMAND,
      { title: 'Open folder', initialPath: 'D:\\' },
      { clientId: 'test', send: () => {}, broadcast: () => {} },
    );
    expect(result).toEqual({ path: 'D:\\repo', cancelled: false });
    expect(spy).toHaveBeenCalledWith({ title: 'Open folder', initialPath: 'D:\\' });
    spy.mockRestore();
  });

  it('accepts snake_case initial_path and is idempotent on duplicate registration', async () => {
    const folderPickerModule = await import('../src/workspace/folderPicker');
    const spy = vi.spyOn(folderPickerModule, 'pickFolder').mockResolvedValue({ path: null, cancelled: true });
    const registry = new CommandRegistry();
    registerCommands(registry);
    registerCommands(registry);
    expect(registry.list().filter((type) => type === PICK_LOCAL_FOLDER_COMMAND)).toHaveLength(1);
    const result = await registry.dispatch(
      PICK_LOCAL_FOLDER_COMMAND,
      { initial_path: 'C:\\work' },
      { clientId: 'test', send: () => {}, broadcast: () => {} },
    );
    expect(result).toEqual({ path: null, cancelled: true });
    expect(spy).toHaveBeenCalledWith({ title: undefined, initialPath: 'C:\\work' });
    spy.mockRestore();
  });
});

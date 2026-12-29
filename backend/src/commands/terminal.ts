import { randomUUID } from 'node:crypto';
import type { CommandRegistry } from '../registry';
import {
  TERMINAL_ALIAS_RPC,
  TERMINAL_DEFAULT_CWD,
  TERMINAL_DEFAULT_SHELL,
  TERMINAL_EVENTS,
  TERMINAL_RPC,
  TERMINAL_BUFFER_LIMIT,
  clampTerminalCols,
  clampTerminalRows,
  type TerminalSpawnResult,
} from '../../../shared/src/domain/terminal';

interface VfsDir {
  kind: 'dir';
}

interface VfsFile {
  kind: 'file';
  content: string;
}

type VfsEntry = VfsDir | VfsFile;

const vfs = new Map<string, VfsEntry>();

function ensureDir(path: string): void {
  if (path === '/') {
    if (!vfs.has('/')) vfs.set('/', { kind: 'dir' });
    return;
  }
  ensureDir(parentOf(path));
  const existing = vfs.get(path);
  if (!existing) vfs.set(path, { kind: 'dir' });
}

function parentOf(path: string): string {
  if (path === '/') return '/';
  const index = path.lastIndexOf('/');
  return index <= 0 ? '/' : path.slice(0, index);
}

function baseName(path: string): string {
  if (path === '/') return '/';
  return path.slice(path.lastIndexOf('/') + 1);
}

function writeFile(path: string, content: string): void {
  ensureDir(parentOf(path));
  vfs.set(path, { kind: 'file', content });
}

function seedVfs(): void {
  ensureDir('/');
  ensureDir(TERMINAL_DEFAULT_CWD);
  writeFile(
    `${TERMINAL_DEFAULT_CWD}/README.md`,
    '# Copilot Workspace\n\nSimulated workspace for the rebuilt Copilot desktop app.\n',
  );
  writeFile(
    `${TERMINAL_DEFAULT_CWD}/package.json`,
    `${JSON.stringify({ name: 'copilot-workspace', private: true, version: '0.1.0' }, null, 2)}\n`,
  );
  writeFile(`${TERMINAL_DEFAULT_CWD}/src/index.ts`, "export const greeting = 'Hello from the Copilot workspace';\n");
  writeFile(`${TERMINAL_DEFAULT_CWD}/src/app.ts`, "import { greeting } from './index';\n\nconsole.log(greeting);\n");
  writeFile(`${TERMINAL_DEFAULT_CWD}/docs/ARCHITECTURE.md`, '# Architecture\n\nThe workspace has no uncommitted changes.\n');
  ensureDir(`${TERMINAL_DEFAULT_CWD}/.git`);
  writeFile(`${TERMINAL_DEFAULT_CWD}/.git/HEAD`, 'ref: refs/heads/main\n');
}

seedVfs();

interface ShellSession {
  ptyId: string;
  terminalId: string;
  workspaceId?: string;
  cwd: string;
  cols: number;
  rows: number;
  shell: string;
  env: Record<string, string>;
  alive: boolean;
  exitCode: number | null;
  startedAt: string;
  inputLine: string;
  history: string[];
  output: string;
  lastWasCR: boolean;
  held: boolean;
  sequence: number;
}

const sessions = new Map<string, ShellSession>();

function terminalError(message: string, code: string): Error {
  const error = new Error(message) as Error & { code?: string };
  error.code = code;
  return error;
}

function requireSession(params: Record<string, unknown>): ShellSession {
  const ptyId = typeof params.ptyId === 'string' ? params.ptyId : typeof params.terminalId === 'string' ? params.terminalId : '';
  if (!ptyId) throw terminalError('A terminal session id is required.', 'invalid_terminal_request');
  const session = sessions.get(ptyId);
  if (!session) throw terminalError(`Terminal session not found: ${ptyId}`, 'terminal_not_found');
  return session;
}

function normalizePath(cwd: string, target: string): string {
  let raw = target.trim();
  if (!raw) return cwd;
  if (raw === '~') raw = TERMINAL_DEFAULT_CWD;
  else if (raw.startsWith('~/')) raw = TERMINAL_DEFAULT_CWD + raw.slice(1);
  raw = raw.replace(/\\/g, '/');
  if (!raw.startsWith('/')) raw = `${cwd}/${raw}`;
  const parts: string[] = [];
  for (const part of raw.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      parts.pop();
      continue;
    }
    parts.push(part);
  }
  return `/${parts.join('/')}`;
}

function displayCwd(session: ShellSession): string {
  const home = TERMINAL_DEFAULT_CWD;
  if (session.cwd === home) return '~';
  if (session.cwd.startsWith(`${home}/`)) return `~${session.cwd.slice(home.length)}`;
  return session.cwd;
}

function promptFor(session: ShellSession): string {
  const user = session.env.USER || 'copilot';
  return `\x1b[1;32m${user}@copilot\x1b[0m:\x1b[1;34m${displayCwd(session)}\x1b[0m$ `;
}

function tokenize(line: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let started = false;
  for (let index = 0; index < line.length; index += 1) {
    const ch = line[index];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === '\\' && quote === '"' && index + 1 < line.length) current += line[++index];
      else current += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      started = true;
    } else if (ch === ' ' || ch === '\t') {
      if (started) {
        tokens.push(current);
        current = '';
        started = false;
      }
    } else if (ch === '\\' && index + 1 < line.length) {
      current += line[++index];
      started = true;
    } else {
      current += ch;
      started = true;
    }
  }
  if (started) tokens.push(current);
  return tokens;
}

function childrenOf(dir: string): string[] {
  const prefix = dir === '/' ? '/' : `${dir}/`;
  const names: string[] = [];
  for (const path of vfs.keys()) {
    if (path === dir || !path.startsWith(prefix)) continue;
    const rest = path.slice(prefix.length);
    if (rest && !rest.includes('/')) names.push(rest);
  }
  return names.sort((a, b) => a.localeCompare(b));
}

function removeEntry(path: string): void {
  if (path === '/') return;
  vfs.delete(path);
  const prefix = `${path}/`;
  for (const key of [...vfs.keys()]) {
    if (key.startsWith(prefix)) vfs.delete(key);
  }
}

const HELP_LINES = [
  'GNU bash, version 5.2.21(1)-release (x86_64-pc-linux-gnu)',
  'These shell commands are defined internally. Type `help` to see this list.',
  '  cd [dir]        change the working directory',
  '  pwd             print the working directory',
  '  ls [-a] [path]  list directory contents',
  '  cat <file>      print file contents',
  '  echo <text>     print text',
  '  mkdir [-p] <d>  create directories',
  '  touch <file>    create empty files',
  '  rm [-rf] <path> remove files or directories',
  '  clear           clear the terminal screen',
  '  git <cmd>       run a git command (status, log, branch, diff, ...)',
  '  history         show command history',
  '  env             show environment variables',
  '  exit [code]     exit the shell',
];

function gitCommand(session: ShellSession, args: string[]): string {
  const sub = args[0];
  if (!sub || sub === '--help' || sub === '-h') {
    return `usage: git <command> [<args>]\n\nThese are common Git commands used in various situations:\n\n   branch     List, create, or delete branches\n   commit     Record changes to the repository\n   diff       Show changes between commits\n   log        Show commit logs\n   remote     Manage set of tracked repositories\n   status     Show the working tree status\n`;
  }
  switch (sub) {
    case '--version':
      return 'git version 2.45.2\n';
    case 'status':
      if (args.includes('-s') || args.includes('--short')) return '';
      return "On branch main\nYour branch is up to date with 'origin/main'.\n\nnothing to commit, working tree clean\n";
    case 'branch': {
      const name = args[1];
      if (!name) return '* main\n';
      return '';
    }
    case 'log':
      return [
        'commit 7c1e9a4b2d3f5a6b8c9d0e1f2a3b4c5d6e7f8a9b (HEAD -> main, origin/main)',
        'Author: Copilot User <copilot@users.noreply.github.com>',
        'Date:   Mon Dec 29 09:00:00 2026 +0000',
        '',
        '    Initial commit',
        '',
      ].join('\n');
    case 'diff':
    case 'stash':
      return '';
    case 'remote': {
      const origin = 'git@github.com:octocat/hello-world.git';
      return args.includes('-v')
        ? `origin\t${origin} (fetch)\norigin\t${origin} (push)\n`
        : 'origin\n';
    }
    case 'add':
      return '';
    case 'commit': {
      const messageIndex = args.indexOf('-m');
      const message = messageIndex >= 0 && args[messageIndex + 1] ? args[messageIndex + 1] : '';
      if (!message) return 'Aborting commit due to empty commit message.\n';
      return `[main 3f9a1c2] ${message}\n 1 file changed, 1 insertion(+)\n`;
    }
    case 'rev-parse':
      return args.includes('--abbrev-ref') ? 'main\n' : '7c1e9a4b2d3f5a6b8c9d0e1f2a3b4c5d6e7f8a9b\n';
    case 'config':
      if (args.includes('user.name')) return 'Copilot User\n';
      if (args.includes('user.email')) return 'copilot@users.noreply.github.com\n';
      return '';
    default:
      return `git: '${sub}' is not a git command. See 'git --help'.\n`;
  }
}

function splitCommandSequence(line: string): string[] {
  const parts: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  for (let index = 0; index < line.length; index += 1) {
    const ch = line[index];
    if (quote) {
      current += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === ';') {
      parts.push(current);
      current = '';
      continue;
    }
    if (ch === '&' && line[index + 1] === '&') {
      parts.push(current);
      current = '';
      index += 1;
      continue;
    }
    current += ch;
  }
  parts.push(current);
  return parts.map((part) => part.trim()).filter((part) => part.length > 0);
}

function executeCommand(session: ShellSession, rawLine: string): string {
  const parts = splitCommandSequence(rawLine);
  if (parts.length === 0) return '';
  let out = '';
  for (const part of parts) {
    if (part === 'clear') {
      out += '\x1b[2J\x1b[H';
      continue;
    }
    out += executeSimpleCommand(session, part);
  }
  return out;
}

function executeSimpleCommand(session: ShellSession, rawLine: string): string {
  const tokens = tokenize(rawLine);
  if (tokens.length === 0) return '';
  const [cmd, ...args] = tokens;
  switch (cmd) {
    case 'help':
      return `${HELP_LINES.join('\n')}\n`;
    case 'pwd':
      return `${session.cwd}\n`;
    case 'cd': {
      const target = args[0] ?? '~';
      const next = normalizePath(session.cwd, target);
      if (!vfs.has(next)) return `bash: cd: ${target}: No such file or directory\n`;
      if (vfs.get(next)!.kind !== 'dir') return `bash: cd: ${target}: Not a directory\n`;
      session.cwd = next;
      return '';
    }
    case 'ls': {
      const flags = args.filter((arg) => arg.startsWith('-')).join('');
      const targetArg = args.find((arg) => !arg.startsWith('-'));
      const target = normalizePath(session.cwd, targetArg ?? '.');
      const entry = vfs.get(target);
      if (!entry) return `ls: cannot access '${targetArg ?? '.'}': No such file or directory\n`;
      if (entry.kind === 'file') return `${baseName(target)}\n`;
      const names = childrenOf(target).filter((name) => flags.includes('a') || !name.startsWith('.'));
      const rendered = names.map((name) => {
        const child = `${target === '/' ? '' : target}/${name}`;
        const isDir = vfs.get(child)?.kind === 'dir';
        return isDir ? `\x1b[1;34m${name}/\x1b[0m` : name;
      });
      return rendered.length ? `${rendered.join('  ')}\n` : '';
    }
    case 'cat': {
      if (args.length === 0) return 'cat: missing file operand\n';
      let out = '';
      for (const arg of args) {
        const target = normalizePath(session.cwd, arg);
        const entry = vfs.get(target);
        if (!entry) out += `cat: ${arg}: No such file or directory\n`;
        else if (entry.kind === 'dir') out += `cat: ${arg}: Is a directory\n`;
        else out += entry.content.endsWith('\n') ? entry.content : `${entry.content}\n`;
      }
      return out;
    }
    case 'echo':
      return `${args.join(' ')}\n`;
    case 'mkdir': {
      const recursive = args.some((arg) => arg.startsWith('-') && arg.includes('p'));
      const targets = args.filter((arg) => !arg.startsWith('-'));
      if (targets.length === 0) return 'mkdir: missing operand\n';
      let out = '';
      for (const arg of targets) {
        const target = normalizePath(session.cwd, arg);
        if (vfs.has(target)) {
          if (!recursive) out += `mkdir: cannot create directory '${arg}': File exists\n`;
          continue;
        }
        if (!recursive && !vfs.has(parentOf(target))) {
          out += `mkdir: cannot create directory '${arg}': No such file or directory\n`;
          continue;
        }
        ensureDir(target);
      }
      return out;
    }
    case 'touch': {
      if (args.length === 0) return 'touch: missing file operand\n';
      let out = '';
      for (const arg of args) {
        const target = normalizePath(session.cwd, arg);
        const existing = vfs.get(target);
        if (existing) {
          if (existing.kind === 'dir') out += `touch: cannot touch '${arg}': Is a directory\n`;
          continue;
        }
        if (!vfs.has(parentOf(target))) {
          out += `touch: cannot touch '${arg}': No such file or directory\n`;
          continue;
        }
        vfs.set(target, { kind: 'file', content: '' });
      }
      return out;
    }
    case 'rm': {
      const flags = args.filter((arg) => arg.startsWith('-')).join('');
      const recursive = flags.includes('r') || flags.includes('R');
      const force = flags.includes('f');
      const targets = args.filter((arg) => !arg.startsWith('-'));
      if (targets.length === 0) return force ? '' : 'rm: missing operand\n';
      let out = '';
      for (const arg of targets) {
        const target = normalizePath(session.cwd, arg);
        const entry = vfs.get(target);
        if (!entry) {
          if (!force) out += `rm: cannot remove '${arg}': No such file or directory\n`;
          continue;
        }
        if (target === '/' || target === TERMINAL_DEFAULT_CWD) {
          out += `rm: refusing to remove '${arg}': Operation not permitted\n`;
          continue;
        }
        if (entry.kind === 'dir' && !recursive) {
          out += `rm: cannot remove '${arg}': Is a directory\n`;
          continue;
        }
        removeEntry(target);
      }
      return out;
    }
    case 'git':
      return gitCommand(session, args);
    case 'whoami':
      return `${session.env.USER || 'copilot'}\n`;
    case 'hostname':
      return 'copilot-workspace\n';
    case 'date':
      return `${new Date().toString()}\n`;
    case 'uname':
      return args.includes('-a')
        ? 'Linux copilot-workspace 6.8.0-copilot #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux\n'
        : 'Linux\n';
    case 'env':
      return `${Object.entries(session.env)
        .map(([key, value]) => `${key}=${value}`)
        .join('\n')}\n`;
    case 'history':
      return session.history.map((entry, index) => `  ${index + 1}  ${entry}`).join('\n') + (session.history.length ? '\n' : '');
    case 'which': {
      const target = args[0];
      if (!target) return '';
      const known = ['bash', 'cat', 'cd', 'clear', 'date', 'echo', 'env', 'git', 'help', 'history', 'hostname', 'ls', 'mkdir', 'pwd', 'rm', 'touch', 'uname', 'which', 'whoami'];
      return known.includes(target) ? `/usr/bin/${target}\n` : '';
    }
    case 'true':
      return '';
    case 'false':
      return '';
    default:
      return `bash: ${cmd}: command not found\n`;
  }
}

function applyOutput(session: ShellSession, chunk: string): void {
  session.output = (session.output + chunk).slice(-TERMINAL_BUFFER_LIMIT);
}

interface WriteOutcome {
  chunk: string;
  exited: boolean;
}

function processWrite(session: ShellSession, data: string, broadcast: ((payload: unknown) => void) | null): WriteOutcome {
  let chunk = '';
  let exited = false;

  const runLine = (): void => {
    const line = session.inputLine;
    session.inputLine = '';
    const trimmed = line.trim();
    if (!trimmed) {
      chunk += promptFor(session);
      return;
    }
    session.history.push(line);
    const exitMatch = /^exit(?:\s+(-?\d+))?$/.exec(trimmed);
    if (trimmed === 'exit' || exitMatch) {
      const code = exitMatch && exitMatch[1] !== undefined ? Number(exitMatch[1]) : 0;
      session.alive = false;
      session.exitCode = Number.isFinite(code) ? code : 0;
      exited = true;
      return;
    }
    const output = executeCommand(session, line);
    chunk += output;
    chunk += promptFor(session);
  };

  for (const ch of data) {
    if (ch === '\n' && session.lastWasCR) {
      session.lastWasCR = false;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      session.lastWasCR = ch === '\r';
      chunk += '\r\n';
      runLine();
      if (exited) break;
      continue;
    }
    session.lastWasCR = false;
    const code = ch.charCodeAt(0);
    if (code === 0x7f || code === 0x08) {
      if (session.inputLine.length > 0) {
        session.inputLine = session.inputLine.slice(0, -1);
        chunk += '\b \b';
      }
      continue;
    }
    if (code === 0x03) {
      session.inputLine = '';
      chunk += `^C\r\n${promptFor(session)}`;
      continue;
    }
    if (code === 0x0c) {
      chunk += `\x1b[2J\x1b[H${promptFor(session)}${session.inputLine}`;
      continue;
    }
    if (code === 0x09) {
      session.inputLine += '  ';
      chunk += '  ';
      continue;
    }
    if (code >= 0x20 && code !== 0x7f) {
      session.inputLine += ch;
      chunk += ch;
    }
  }

  if (chunk) {
    applyOutput(session, chunk);
    broadcast?.({ type: TERMINAL_EVENTS.output, ptyId: session.ptyId, data: chunk });
  }
  if (exited) {
    broadcast?.({ type: TERMINAL_EVENTS.exit, ptyId: session.ptyId, exitCode: session.exitCode });
  }
  return { chunk, exited };
}

function readSpawnRequest(params: Record<string, unknown>): Record<string, unknown> {
  const nested = params.request;
  if (nested && typeof nested === 'object') return nested as Record<string, unknown>;
  return params;
}

function spawnTerminal(params: Record<string, unknown>): TerminalSpawnResult {
  const request = readSpawnRequest(params);
  const rawCwd = typeof request.cwd === 'string' && request.cwd.trim() ? request.cwd : TERMINAL_DEFAULT_CWD;
  const cwd = normalizePath(TERMINAL_DEFAULT_CWD, rawCwd);
  ensureDir(cwd);
  const ptyId = `pty-${randomUUID()}`;
  const cols = clampTerminalCols(request.cols);
  const rows = clampTerminalRows(request.rows);
  const shell = typeof request.shell === 'string' && request.shell.trim() ? request.shell : TERMINAL_DEFAULT_SHELL;
  const env: Record<string, string> = {};
  if (request.env && typeof request.env === 'object') {
    for (const [key, value] of Object.entries(request.env as Record<string, unknown>)) {
      if (typeof value === 'string') env[key] = value;
    }
  }
  env.USER = env.USER || 'copilot';
  env.HOME = TERMINAL_DEFAULT_CWD;
  env.SHELL = shell;
  env.TERM = 'xterm-256color';
  env.PWD = cwd;

  const session: ShellSession = {
    ptyId,
    terminalId: ptyId,
    workspaceId: typeof request.workspaceId === 'string' ? request.workspaceId : undefined,
    cwd,
    cols,
    rows,
    shell,
    env,
    alive: true,
    exitCode: null,
    startedAt: new Date().toISOString(),
    inputLine: '',
    history: [],
    output: '',
    lastWasCR: false,
    held: false,
    sequence: 0,
  };
  sessions.set(ptyId, session);

  let initialOutput = promptFor(session);
  applyOutput(session, initialOutput);
  const command = typeof request.command === 'string' ? request.command : '';
  if (command) {
    const outcome = processWrite(session, `${command}\r`, null);
    initialOutput += outcome.chunk;
  }

  return {
    ptyId,
    terminalId: ptyId,
    cwd,
    cols,
    rows,
    shell,
    initialOutput,
  };
}

export function registerCommands(
  registry: CommandRegistry,
  deps: { db?: unknown; broadcast: (payload: unknown) => void },
): void {
  const broadcast = deps.broadcast;

  registry.register(TERMINAL_RPC.ptySpawn, (params) => spawnTerminal(params));

  registry.register(TERMINAL_RPC.ptySubscribe, (params) => {
    const session = requireSession(params);
    return { ptyId: session.ptyId, data: session.output, exitCode: session.exitCode };
  });

  registry.register(TERMINAL_RPC.ptyWrite, (params) => {
    const session = requireSession(params);
    if (!session.alive) throw terminalError('This terminal was closed', 'terminal_exited');
    const data = typeof params.data === 'string' ? params.data : '';
    processWrite(session, data, broadcast);
    return { ptyId: session.ptyId, accepted: data.length };
  });

  registry.register(TERMINAL_RPC.ptyResize, (params) => {
    const session = requireSession(params);
    session.cols = clampTerminalCols(params.cols);
    session.rows = clampTerminalRows(params.rows);
    return { ptyId: session.ptyId, cols: session.cols, rows: session.rows };
  });

  registry.register(TERMINAL_RPC.ptyKill, (params) => {
    const session = requireSession(params);
    if (session.alive) {
      session.alive = false;
      session.exitCode = 143;
      broadcast({ type: TERMINAL_EVENTS.exit, ptyId: session.ptyId, exitCode: session.exitCode });
    }
    return { ptyId: session.ptyId, exitCode: session.exitCode };
  });

  registry.register(TERMINAL_RPC.ptyCredit, (params) => {
    const session = requireSession(params);
    return { ptyId: session.ptyId, accepted: typeof params.consumedBytes === 'number' ? params.consumedBytes : 0 };
  });

  registry.register(TERMINAL_RPC.ptySetOutputHeld, (params) => {
    const session = requireSession(params);
    session.held = params.held === true;
    const sequence = typeof params.sequence === 'number' ? params.sequence : ++session.sequence;
    return sequence;
  });

  registry.register(TERMINAL_RPC.ptyExitstatus, (params) => {
    const session = requireSession(params);
    return session.exitCode;
  });

  registry.register(TERMINAL_ALIAS_RPC.create, (params) => spawnTerminal(params));
  registry.register(TERMINAL_ALIAS_RPC.input, (params) => {
    const session = requireSession(params);
    if (!session.alive) throw terminalError('This terminal was closed', 'terminal_exited');
    const data = typeof params.data === 'string' ? params.data : '';
    processWrite(session, data, broadcast);
    return { ptyId: session.ptyId, accepted: data.length };
  });
  registry.register(TERMINAL_ALIAS_RPC.resize, (params) => {
    const session = requireSession(params);
    session.cols = clampTerminalCols(params.cols);
    session.rows = clampTerminalRows(params.rows);
    return { ptyId: session.ptyId, cols: session.cols, rows: session.rows };
  });
  registry.register(TERMINAL_ALIAS_RPC.close, (params) => {
    const session = requireSession(params);
    if (session.alive) {
      session.alive = false;
      session.exitCode = 0;
      broadcast({ type: TERMINAL_EVENTS.exit, ptyId: session.ptyId, exitCode: session.exitCode });
    }
    return { ptyId: session.ptyId, exitCode: session.exitCode };
  });
}

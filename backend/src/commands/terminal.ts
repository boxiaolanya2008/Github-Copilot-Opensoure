import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import {
  RpcError,
  TERMINAL_DEFAULT_COLS,
  TERMINAL_DEFAULT_ROWS,
  TERMINAL_EVENT_EXIT,
  TERMINAL_EVENT_OUTPUT,
  clampTerminalSize,
  type TerminalCloseParams,
  type TerminalCloseResult,
  type TerminalCreateParams,
  type TerminalCreateResult,
  type TerminalInputParams,
  type TerminalInputResult,
  type TerminalListResult,
  type TerminalResizeParams,
  type TerminalResizeResult,
  type TerminalSession,
} from '@copilot-rebuild/shared';
import type { CommandContext, CommandRegistry } from '../registry';

export interface TerminalCommandDeps {
  db: DatabaseSync;
}

interface TerminalRow {
  id: string;
  workspace_id: string | null;
  cwd: string;
  cols: number;
  rows: number;
  created_at: string;
}

interface VirtualDirectory {
  directories: Set<string>;
  files: Map<string, string>;
}

interface ShellSession {
  id: string;
  workspaceId: string | null;
  cwd: string;
  cols: number;
  rows: number;
  line: string;
  history: string[];
  historyCursor: number;
  closed: boolean;
}

interface CommandOutcome {
  text: string;
  exitCode: number;
  clear?: boolean;
  exit?: boolean;
}

const SHELL_USER = 'octocat';
const SHELL_HOST = 'copilot';
const HOME_DIRECTORY = '/home/octocat';
const DEFAULT_EXIT_CODE = 0;
const COMMAND_NOT_FOUND_CODE = 127;
const MAX_HISTORY_ENTRIES = 200;

const ANSI_GREEN = '\x1b[32m';
const ANSI_BLUE = '\x1b[34m';
const ANSI_RESET = '\x1b[0m';
const CLEAR_SCREEN_SEQUENCE = '\x1b[2J\x1b[H';
const ERASE_LINE_SEQUENCE = '\r\x1b[K';

const SHELL_COMMANDS = [
  'cat',
  'cd',
  'clear',
  'date',
  'echo',
  'exit',
  'git',
  'help',
  'history',
  'ls',
  'mkdir',
  'pwd',
  'rm',
  'touch',
  'uname',
  'whoami',
];

const virtualFileSystem = new Map<string, VirtualDirectory>();

function createVirtualDirectory(): VirtualDirectory {
  return { directories: new Set(), files: new Map() };
}

function joinVirtualPath(parent: string, name: string): string {
  return parent === '/' ? `/${name}` : `${parent}/${name}`;
}

function splitVirtualPath(path: string): string[] {
  return path.split('/').filter((segment) => segment.length > 0);
}

function normalizeTerminalPath(input: string, base: string): string {
  const trimmed = input.trim();
  if (trimmed.length === 0 || trimmed === '~') return HOME_DIRECTORY;
  let raw = trimmed.startsWith('~/') ? `${HOME_DIRECTORY}/${trimmed.slice(2)}` : trimmed;
  raw = raw.replace(/\\/g, '/');
  if (/^[A-Za-z]:\//.test(raw)) raw = `/${raw[0].toLowerCase()}${raw.slice(2)}`;
  const combined = raw.startsWith('/') ? raw : `${base}/${raw}`;
  const segments: string[] = [];
  for (const segment of combined.split('/')) {
    if (segment.length === 0 || segment === '.') continue;
    if (segment === '..') segments.pop();
    else segments.push(segment);
  }
  return `/${segments.join('/')}`;
}

function ensureVirtualDirectory(path: string): VirtualDirectory {
  const normalized = normalizeTerminalPath(path, '/');
  let currentPath = '/';
  let current = virtualFileSystem.get(currentPath);
  if (!current) {
    current = createVirtualDirectory();
    virtualFileSystem.set(currentPath, current);
  }
  for (const segment of splitVirtualPath(normalized)) {
    current.directories.add(segment);
    currentPath = joinVirtualPath(currentPath, segment);
    let child = virtualFileSystem.get(currentPath);
    if (!child) {
      child = createVirtualDirectory();
      virtualFileSystem.set(currentPath, child);
    }
    current = child;
  }
  return current;
}

function writeVirtualFile(path: string, content: string): void {
  const normalized = normalizeTerminalPath(path, '/');
  const segments = splitVirtualPath(normalized);
  const name = segments.pop();
  if (!name) return;
  const parent = ensureVirtualDirectory(`/${segments.join('/')}`);
  parent.files.set(name, content);
}

function seedDefaultFileSystem(): void {
  ensureVirtualDirectory('/');
  ensureVirtualDirectory('/tmp');
  ensureVirtualDirectory('/etc');
  writeVirtualFile('/etc/hostname', 'copilot\n');
  writeVirtualFile('/etc/os-release', 'NAME="Copilot Desktop"\nVERSION="1.0"\nID=copilot\n');
  ensureVirtualDirectory('/home/octocat/Documents');
  ensureVirtualDirectory('/home/octocat/projects');
  writeVirtualFile('/home/octocat/README.md', '# octocat\n\nWelcome to the Copilot desktop simulated shell.\n');
  writeVirtualFile('/home/octocat/.bashrc', 'export PS1="\\u@\\h:\\w\\$ "\n');
  writeVirtualFile('/home/octocat/Documents/welcome.txt', 'This terminal runs an in-process simulated shell.\n');
  writeVirtualFile('/home/octocat/projects/notes.md', '# Notes\n\n- Try `ls`, `cd`, `cat`, `echo`, `git status`.\n');
  const project = ensureVirtualDirectory('/home/octocat/projects/copilot-rebuild');
  project.directories.add('src');
  project.directories.add('docs');
  writeVirtualFile('/home/octocat/projects/copilot-rebuild/README.md', '# copilot-rebuild\n\nTypeScript reconstruction workspace.\n');
  writeVirtualFile(
    '/home/octocat/projects/copilot-rebuild/package.json',
    JSON.stringify({ name: 'copilot-rebuild', private: true, workspaces: ['shared', 'backend', 'frontend'] }, null, 2),
  );
  writeVirtualFile('/home/octocat/projects/copilot-rebuild/src/main.ts', "export const appName = 'copilot-rebuild';\n");
  writeVirtualFile('/home/octocat/projects/copilot-rebuild/docs/guide.md', '# Guide\n\nRun `npm run dev:backend` and `npm run dev:frontend`.\n');
}

seedDefaultFileSystem();

function seedWorkspaceDirectory(path: string): void {
  if (virtualFileSystem.has(path)) return;
  const directory = ensureVirtualDirectory(path);
  directory.directories.add('src');
  directory.directories.add('docs');
  directory.directories.add('tests');
  writeVirtualFile(`${path}/README.md`, `# ${displayCwd(path)}\n\nWorkspace directory opened in the terminal.\n`);
  writeVirtualFile(`${path}/package.json`, JSON.stringify({ name: 'workspace', private: true }, null, 2));
}

function displayCwd(cwd: string): string {
  if (cwd === HOME_DIRECTORY) return '~';
  if (cwd.startsWith(`${HOME_DIRECTORY}/`)) return `~${cwd.slice(HOME_DIRECTORY.length)}`;
  return cwd;
}

function buildPrompt(session: ShellSession): string {
  return `${ANSI_GREEN}${SHELL_USER}@${SHELL_HOST}${ANSI_RESET}:${ANSI_BLUE}${displayCwd(session.cwd)}${ANSI_RESET}$ `;
}

function redrawInputLine(session: ShellSession): string {
  return `${ERASE_LINE_SEQUENCE}${buildPrompt(session)}${session.line}`;
}

function formatLines(items: string[]): string {
  return items.length === 0 ? '' : `${items.join('\r\n')}\r\n`;
}

function tokenizeCommandLine(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let hasToken = false;

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (quote) {
      if (character === quote) {
        quote = null;
      } else if (character === '\\' && quote === '"' && index + 1 < input.length) {
        index += 1;
        current += input[index];
      } else {
        current += character;
      }
      continue;
    }
    if (character === '"' || character === "'") {
      quote = character;
      hasToken = true;
      continue;
    }
    if (character === '\\' && index + 1 < input.length) {
      index += 1;
      current += input[index];
      hasToken = true;
      continue;
    }
    if (/\s/.test(character)) {
      if (hasToken) {
        tokens.push(current);
        current = '';
        hasToken = false;
      }
      continue;
    }
    current += character;
    hasToken = true;
  }
  if (hasToken) tokens.push(current);
  return tokens;
}

function resolveEntry(cwd: string, input: string): { parentPath: string; name: string; path: string } {
  const path = normalizeTerminalPath(input, cwd);
  const segments = splitVirtualPath(path);
  const name = segments.pop() ?? '';
  return { parentPath: `/${segments.join('/')}`, name, path };
}

function describeTargetError(command: string, target: string): string {
  return `${command}: ${target}: No such file or directory`;
}

function historyListing(session: ShellSession): string[] {
  return session.history.map((entry, index) => `${String(index + 1).padStart(4, ' ')}  ${entry}`);
}

function helpText(): string[] {
  return [
    'Available commands:',
    '  help              Show this help message',
    '  clear             Clear the terminal screen',
    '  pwd               Print the current working directory',
    '  cd [dir]          Change the working directory',
    '  ls [-a] [dir]     List directory contents',
    '  echo [text...]    Print text to the terminal',
    '  cat <file...>     Print file contents',
    '  mkdir <dir>       Create a directory',
    '  touch <file>      Create an empty file',
    '  rm <file>         Remove a file',
    '  history           Show command history',
    '  whoami            Print the current user',
    '  date              Print the current date and time',
    '  uname [-a]        Print system information',
    '  git <cmd>         Run a basic git command (status, branch, log, help)',
    '  exit [code]       Exit the terminal session',
  ];
}

function runListCommand(session: ShellSession, args: string[]): CommandOutcome {
  const showHidden = args.some((arg) => arg.startsWith('-') && arg.includes('a'));
  const targetArg = args.find((arg) => !arg.startsWith('-'));
  const target = normalizeTerminalPath(targetArg ?? '.', session.cwd);
  const directory = virtualFileSystem.get(target);
  if (!directory) {
    return { text: formatLines([describeTargetError('ls', targetArg ?? target)]), exitCode: 2 };
  }
  const entries: Array<{ name: string; isDirectory: boolean }> = [
    ...Array.from(directory.directories, (name) => ({ name, isDirectory: true })),
    ...Array.from(directory.files.keys(), (name) => ({ name, isDirectory: false })),
  ].filter((entry) => showHidden || !entry.name.startsWith('.'));
  entries.sort((left, right) => left.name.localeCompare(right.name));
  if (entries.length === 0) return { text: '', exitCode: 0 };
  const rendered = entries.map((entry) => (entry.isDirectory ? `${entry.name}/` : entry.name));
  return { text: formatLines([rendered.join('  ')]), exitCode: 0 };
}

function runCatCommand(session: ShellSession, args: string[]): CommandOutcome {
  if (args.length === 0) {
    return { text: formatLines(["cat: missing file operand"]), exitCode: 1 };
  }
  const output: string[] = [];
  let exitCode = 0;
  for (const arg of args) {
    const entry = resolveEntry(session.cwd, arg);
    const directory = virtualFileSystem.get(entry.parentPath);
    const content = directory?.files.get(entry.name);
    if (content === undefined) {
      output.push(describeTargetError('cat', arg));
      exitCode = 1;
      continue;
    }
    const fileLines = content.split('\n');
    if (fileLines.length > 0 && fileLines[fileLines.length - 1] === '') fileLines.pop();
    output.push(...fileLines);
  }
  return { text: formatLines(output), exitCode };
}

function runMkdirCommand(session: ShellSession, args: string[]): CommandOutcome {
  if (args.length === 0) return { text: formatLines(['mkdir: missing operand']), exitCode: 1 };
  const output: string[] = [];
  let exitCode = 0;
  for (const arg of args.filter((item) => !item.startsWith('-'))) {
    const entry = resolveEntry(session.cwd, arg);
    const parent = virtualFileSystem.get(entry.parentPath);
    if (!parent) {
      output.push(`mkdir: cannot create directory '${arg}': No such file or directory`);
      exitCode = 1;
      continue;
    }
    if (parent.files.has(entry.name)) {
      output.push(`mkdir: cannot create directory '${arg}': File exists`);
      exitCode = 1;
      continue;
    }
    parent.directories.add(entry.name);
    ensureVirtualDirectory(entry.path);
  }
  return { text: formatLines(output), exitCode };
}

function runTouchCommand(session: ShellSession, args: string[]): CommandOutcome {
  if (args.length === 0) return { text: formatLines(['touch: missing file operand']), exitCode: 1 };
  const output: string[] = [];
  let exitCode = 0;
  for (const arg of args) {
    const entry = resolveEntry(session.cwd, arg);
    const parent = virtualFileSystem.get(entry.parentPath);
    if (!parent) {
      output.push(`touch: cannot touch '${arg}': No such file or directory`);
      exitCode = 1;
      continue;
    }
    if (!parent.files.has(entry.name)) parent.files.set(entry.name, '');
  }
  return { text: formatLines(output), exitCode };
}

function runRemoveCommand(session: ShellSession, args: string[]): CommandOutcome {
  if (args.length === 0) return { text: formatLines(['rm: missing operand']), exitCode: 1 };
  const output: string[] = [];
  let exitCode = 0;
  for (const arg of args.filter((item) => !item.startsWith('-'))) {
    const entry = resolveEntry(session.cwd, arg);
    const parent = virtualFileSystem.get(entry.parentPath);
    if (!parent || !parent.files.has(entry.name)) {
      output.push(`rm: cannot remove '${arg}': No such file or directory`);
      exitCode = 1;
      continue;
    }
    parent.files.delete(entry.name);
  }
  return { text: formatLines(output), exitCode };
}

function runGitCommand(args: string[]): CommandOutcome {
  const subcommand = args[0];
  if (!subcommand || subcommand === 'help') {
    return {
      text: formatLines(['usage: git <command> [<args>]', 'Available commands: status, branch, log, help']),
      exitCode: 0,
    };
  }
  if (subcommand === 'status') {
    return {
      text: formatLines(['On branch master', 'nothing to commit, working tree clean']),
      exitCode: 0,
    };
  }
  if (subcommand === 'branch') {
    return { text: formatLines(['* master']), exitCode: 0 };
  }
  if (subcommand === 'log') {
    return {
      text: formatLines([
        'commit 94a9306 (HEAD -> master)',
        'Author: octocat <octocat@users.noreply.github.com>',
        'Date:   Mon Dec 29 09:00:00 2026 +0000',
        '',
        '    chore: scaffold reconstruction workspace',
      ]),
      exitCode: 0,
    };
  }
  return {
    text: formatLines([`git: '${subcommand}' is not a git command. See 'git --help'.`]),
    exitCode: 1,
  };
}

function executeShellLine(session: ShellSession, line: string, db: DatabaseSync): CommandOutcome {
  const tokens = tokenizeCommandLine(line);
  if (tokens.length === 0) return { text: '', exitCode: DEFAULT_EXIT_CODE };
  const [command, ...args] = tokens;

  switch (command) {
    case 'help':
      return { text: formatLines(helpText()), exitCode: 0 };
    case 'clear':
      return { text: '', exitCode: 0, clear: true };
    case 'pwd':
      return { text: formatLines([session.cwd]), exitCode: 0 };
    case 'whoami':
      return { text: formatLines([SHELL_USER]), exitCode: 0 };
    case 'date':
      return { text: formatLines([new Date().toString()]), exitCode: 0 };
    case 'uname': {
      const long = args.includes('-a');
      return {
        text: formatLines([long ? 'Linux copilot 6.8.0-copilot #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux' : 'Linux']),
        exitCode: 0,
      };
    }
    case 'echo':
      return { text: formatLines([args.join(' ')]), exitCode: 0 };
    case 'history':
      return { text: formatLines(historyListing(session)), exitCode: 0 };
    case 'ls':
      return runListCommand(session, args);
    case 'cat':
      return runCatCommand(session, args);
    case 'mkdir':
      return runMkdirCommand(session, args);
    case 'touch':
      return runTouchCommand(session, args);
    case 'rm':
      return runRemoveCommand(session, args);
    case 'git':
      return runGitCommand(args);
    case 'cd': {
      const targetArg = args[0] ?? '~';
      const target = normalizeTerminalPath(targetArg, session.cwd);
      if (!virtualFileSystem.has(target)) {
        return { text: formatLines([`cd: ${targetArg}: No such file or directory`]), exitCode: 1 };
      }
      session.cwd = target;
      db.prepare('UPDATE terminals SET cwd = ? WHERE id = ?').run(target, session.id);
      return { text: '', exitCode: 0 };
    }
    case 'exit': {
      const requested = args[0] !== undefined ? Number(args[0]) : DEFAULT_EXIT_CODE;
      const exitCode = Number.isInteger(requested) ? requested : DEFAULT_EXIT_CODE;
      return { text: '', exitCode, exit: true };
    }
    default:
      return { text: formatLines([`bash: ${command}: command not found`]), exitCode: COMMAND_NOT_FOUND_CODE };
  }
}

function appendHistory(session: ShellSession, line: string): void {
  const trimmed = line.trim();
  if (trimmed.length > 0 && session.history[session.history.length - 1] !== trimmed) {
    session.history.push(trimmed);
    if (session.history.length > MAX_HISTORY_ENTRIES) session.history.shift();
  }
  session.historyCursor = session.history.length;
}

function completeCommandName(session: ShellSession): { line: string; matches: number } {
  const prefix = session.line.trimStart();
  if (prefix.length === 0) return { line: session.line, matches: 0 };
  const matches = SHELL_COMMANDS.filter((name) => name.startsWith(prefix));
  if (matches.length === 1) return { line: `${matches[0]} `, matches: 1 };
  return { line: session.line, matches: matches.length };
}

function navigateHistory(session: ShellSession, delta: number): void {
  if (session.history.length === 0) return;
  const next = Math.min(session.history.length, Math.max(0, session.historyCursor + delta));
  session.historyCursor = next;
  session.line = next === session.history.length ? '' : session.history[next];
}

function closeShellSession(sessionId: string, exitCode: number, db: DatabaseSync, ctx: CommandContext, sessions: Map<string, ShellSession>): void {
  const session = sessions.get(sessionId);
  if (session) {
    session.closed = true;
    sessions.delete(sessionId);
  }
  db.prepare('DELETE FROM terminals WHERE id = ?').run(sessionId);
  ctx.emit(TERMINAL_EVENT_EXIT, { id: sessionId, code: exitCode });
}

function handleTerminalInput(
  session: ShellSession,
  data: string,
  db: DatabaseSync,
  ctx: CommandContext,
  sessions: Map<string, ShellSession>,
): void {
  let output = '';
  let exitCode: number | null = null;
  let index = 0;

  while (index < data.length) {
    const character = data[index];

    if (character === '\x1b') {
      const sequence = data.slice(index, index + 3);
      if (sequence === '\x1b[A' || sequence === '\x1b[B') {
        index += 3;
        navigateHistory(session, sequence === '\x1b[A' ? -1 : 1);
        output += redrawInputLine(session);
        continue;
      }
      if (data[index + 1] === '[') {
        let cursor = index + 2;
        while (cursor < data.length && !/[A-Za-z~]/.test(data[cursor])) cursor += 1;
        index = Math.min(data.length, cursor + 1);
      } else {
        index += Math.min(2, data.length - index);
      }
      continue;
    }

    index += 1;

    if (character === '\r' || character === '\n') {
      if (character === '\r' && data[index] === '\n') index += 1;
      output += '\r\n';
      const submitted = session.line;
      session.line = '';
      appendHistory(session, submitted);
      const outcome = executeShellLine(session, submitted, db);
      if (outcome.clear) output += CLEAR_SCREEN_SEQUENCE;
      output += outcome.text;
      if (outcome.exit) {
        exitCode = outcome.exitCode;
        break;
      }
      output += buildPrompt(session);
      continue;
    }

    if (character === '\x7f' || character === '\b') {
      if (session.line.length > 0) {
        session.line = session.line.slice(0, -1);
        output += redrawInputLine(session);
      } else {
        output += '\x07';
      }
      continue;
    }

    if (character === '\x03') {
      session.line = '';
      output += `^C\r\n${buildPrompt(session)}`;
      continue;
    }

    if (character === '\x0c') {
      output += `${CLEAR_SCREEN_SEQUENCE}${buildPrompt(session)}${session.line}`;
      continue;
    }

    if (character === '\x15') {
      session.line = '';
      output += redrawInputLine(session);
      continue;
    }

    if (character === '\t') {
      const completion = completeCommandName(session);
      if (completion.matches === 1) {
        session.line = completion.line;
        output += redrawInputLine(session);
      } else {
        output += '\x07';
      }
      continue;
    }

    if (character >= ' ' && character !== '\x7f') {
      session.line += character;
      output += character;
    }
  }

  if (output.length > 0) {
    ctx.emit(TERMINAL_EVENT_OUTPUT, { id: session.id, data: output });
  }
  if (exitCode !== null) {
    closeShellSession(session.id, exitCode, db, ctx, sessions);
  }
}

function rowToTerminalSession(row: TerminalRow): TerminalSession {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    cwd: row.cwd,
    cols: row.cols,
    rows: row.rows,
    createdAt: row.created_at,
  };
}

function findTerminalRow(db: DatabaseSync, id: string): TerminalRow | undefined {
  return db
    .prepare('SELECT id, workspace_id, cwd, cols, rows, created_at FROM terminals WHERE id = ?')
    .get(id) as unknown as TerminalRow | undefined;
}

function restoreShellSession(row: TerminalRow): ShellSession {
  const cwd = normalizeTerminalPath(row.cwd, HOME_DIRECTORY);
  seedWorkspaceDirectory(cwd);
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    cwd,
    cols: row.cols || TERMINAL_DEFAULT_COLS,
    rows: row.rows || TERMINAL_DEFAULT_ROWS,
    line: '',
    history: [],
    historyCursor: 0,
    closed: false,
  };
}

export function registerCommands(registry: CommandRegistry, deps: unknown): void {
  const { db } = deps as TerminalCommandDeps;
  const sessions = new Map<string, ShellSession>();

  registry.register('terminal.create', (rawParams: TerminalCreateParams | undefined, ctx): TerminalCreateResult => {
    const params = rawParams ?? {};
    const workspaceId = typeof params.workspaceId === 'string' && params.workspaceId.length > 0 ? params.workspaceId : null;
    let workspacePath: string | null = null;
    if (workspaceId) {
      const workspaceRow = db.prepare('SELECT path FROM workspaces WHERE id = ?').get(workspaceId) as
        | { path?: string | null }
        | undefined;
      if (typeof workspaceRow?.path === 'string' && workspaceRow.path.length > 0) workspacePath = workspaceRow.path;
    }

    const baseCwd = workspacePath ? normalizeTerminalPath(workspacePath, HOME_DIRECTORY) : HOME_DIRECTORY;
    const requestedCwd = typeof params.cwd === 'string' && params.cwd.trim().length > 0 ? params.cwd : undefined;
    const cwd = normalizeTerminalPath(requestedCwd ?? baseCwd, baseCwd);
    seedWorkspaceDirectory(cwd);

    const size = clampTerminalSize(
      typeof params.cols === 'number' ? params.cols : TERMINAL_DEFAULT_COLS,
      typeof params.rows === 'number' ? params.rows : TERMINAL_DEFAULT_ROWS,
    );
    const id = `term-${randomUUID()}`;
    const createdAt = new Date().toISOString();
    db.prepare('INSERT INTO terminals (id, workspace_id, cwd, cols, rows, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      id,
      workspaceId,
      cwd,
      size.cols,
      size.rows,
      createdAt,
    );

    const session: ShellSession = {
      id,
      workspaceId,
      cwd,
      cols: size.cols,
      rows: size.rows,
      line: '',
      history: [],
      historyCursor: 0,
      closed: false,
    };
    sessions.set(id, session);

    const banner = `Copilot Terminal - simulated shell\r\nType 'help' to list available commands.\r\n\r\n`;
    ctx.emit(TERMINAL_EVENT_OUTPUT, { id, data: `${banner}${buildPrompt(session)}` });
    return { id, cols: size.cols, rows: size.rows, cwd };
  });

  registry.register('terminal.input', (rawParams: TerminalInputParams | undefined, ctx): TerminalInputResult => {
    const params = rawParams ?? ({} as TerminalInputParams);
    if (typeof params.id !== 'string' || params.id.length === 0) {
      throw new RpcError('BAD_REQUEST', 'terminal.input requires a terminal id');
    }
    if (typeof params.data !== 'string') {
      throw new RpcError('BAD_REQUEST', 'terminal.input requires string data');
    }
    let session = sessions.get(params.id);
    if (!session || session.closed) {
      const row = findTerminalRow(db, params.id);
      if (!row) throw new RpcError('NOT_FOUND', `Unknown terminal: ${params.id}`);
      session = restoreShellSession(row);
      sessions.set(params.id, session);
    }
    if (params.data.length > 0) {
      handleTerminalInput(session, params.data, db, ctx, sessions);
    }
    return { id: params.id, accepted: true };
  });

  registry.register('terminal.resize', (rawParams: TerminalResizeParams | undefined): TerminalResizeResult => {
    const params = rawParams ?? ({} as TerminalResizeParams);
    if (typeof params.id !== 'string' || params.id.length === 0) {
      throw new RpcError('BAD_REQUEST', 'terminal.resize requires a terminal id');
    }
    if (typeof params.cols !== 'number' || typeof params.rows !== 'number') {
      throw new RpcError('BAD_REQUEST', 'terminal.resize requires numeric cols and rows');
    }
    const session = sessions.get(params.id);
    const row = session ? undefined : findTerminalRow(db, params.id);
    if (!session && !row) throw new RpcError('NOT_FOUND', `Unknown terminal: ${params.id}`);
    const size = clampTerminalSize(params.cols, params.rows);
    if (session) {
      session.cols = size.cols;
      session.rows = size.rows;
    }
    db.prepare('UPDATE terminals SET cols = ?, rows = ? WHERE id = ?').run(size.cols, size.rows, params.id);
    return { id: params.id, cols: size.cols, rows: size.rows };
  });

  registry.register('terminal.close', (rawParams: TerminalCloseParams | undefined, ctx): TerminalCloseResult => {
    const params = rawParams ?? ({} as TerminalCloseParams);
    if (typeof params.id !== 'string' || params.id.length === 0) {
      throw new RpcError('BAD_REQUEST', 'terminal.close requires a terminal id');
    }
    const session = sessions.get(params.id);
    const row = session ? undefined : findTerminalRow(db, params.id);
    if (!session && !row) throw new RpcError('NOT_FOUND', `Unknown terminal: ${params.id}`);
    closeShellSession(params.id, DEFAULT_EXIT_CODE, db, ctx, sessions);
    return { id: params.id, exited: true };
  });

  registry.register('terminal.list', (): TerminalListResult => {
    const rows = db
      .prepare('SELECT id, workspace_id, cwd, cols, rows, created_at FROM terminals ORDER BY created_at ASC')
      .all() as unknown as TerminalRow[];
    return { terminals: rows.map(rowToTerminalSession) };
  });
}

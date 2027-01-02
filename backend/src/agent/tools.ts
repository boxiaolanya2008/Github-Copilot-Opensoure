import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import {
  executeSwarmTool,
  isSwarmToolName,
  type SWARM_TOOL_EXECUTOR,
  type SwarmToolHandler,
} from '../engine/swarmTools';

export const WORKSPACE_COLLECTION = 'workspaces';

export const RUN_COMMAND_TIMEOUT_MS = 60_000;
export const MAX_TOOL_OUTPUT_CHARS = 20_000;
const READ_FILE_MAX_CHARS = 60_000;
const MAX_LIST_ENTRIES = 500;
const MAX_SEARCH_FILES = 5_000;
const MAX_SEARCH_MATCHES = 200;
const MAX_SEARCH_FILE_BYTES = 1_024_000;
const MAX_SEARCH_DEPTH = 12;
const SKIPPED_DIRECTORIES = new Set(['.git', 'node_modules', '.next', '.cache', 'dist', 'build', 'out']);

export interface ToolExecutionContext {
  workspacePath?: string;
  workspaceId?: string;
  db?: DatabaseSync;
  signal?: AbortSignal;
  timeoutMs?: number;
  sessionId?: string;
  swarm?: { swarmId?: string; parentAgentId?: string | null };
  swarmHandler?: SwarmToolHandler | SWARM_TOOL_EXECUTOR | null;
}

export interface ToolExecutionResult {
  ok: boolean;
  output: string;
  error?: string;
  metadata?: Record<string, unknown>;
}

export interface JsonSchema {
  type: 'object';
  properties: Record<string, unknown>;
  required?: string[];
  additionalProperties?: boolean;
}

export interface OpenAiToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: JsonSchema;
  };
}

export interface AnthropicToolDefinition {
  name: string;
  description: string;
  input_schema: JsonSchema;
}

interface ToolSpec {
  name: string;
  description: string;
  parameters: JsonSchema;
}

const TOOL_SPECS: ToolSpec[] = [
  {
    name: 'read_file',
    description: 'Read a UTF-8 text file inside the workspace. Path is relative to the workspace root.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'File path relative to the workspace root.' },
        offset: { type: 'integer', description: '1-based first line to return (optional).' },
        limit: { type: 'integer', description: 'Maximum number of lines to return (optional).' },
      },
      required: ['path'],
      additionalProperties: false,
    },
  },
  {
    name: 'write_file',
    description: 'Create or overwrite a UTF-8 text file inside the workspace, creating parent directories as needed.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'File path relative to the workspace root.' },
        content: { type: 'string', description: 'Full file content to write.' },
      },
      required: ['path', 'content'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_dir',
    description: 'List files and directories in a workspace directory. Directories end with a slash.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Directory path relative to the workspace root. Defaults to ".".' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'search_files',
    description: 'Search workspace files for a regular expression or literal text, returning path:line:match entries.',
    parameters: {
      type: 'object',
      properties: {
        pattern: { type: 'string', description: 'Regular expression (falls back to literal text when invalid).' },
        path: { type: 'string', description: 'Directory or file path relative to the workspace root. Defaults to ".".' },
      },
      required: ['pattern'],
      additionalProperties: false,
    },
  },
  {
    name: 'run_command',
    description: 'Run a shell command in the workspace and return its combined stdout/stderr output (60s timeout).',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'Shell command to execute.' },
        cwd: { type: 'string', description: 'Working directory relative to the workspace root. Defaults to the workspace root.' },
      },
      required: ['command'],
      additionalProperties: false,
    },
  },
  {
    name: 'git_status',
    description: 'Show the git working tree status for the workspace.',
    parameters: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'git_diff',
    description: 'Show the git diff of uncommitted changes in the workspace, optionally limited to one path.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Optional file or directory path relative to the workspace root.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'spawn_subagent',
    description:
      'Start a sub-agent on an independent part of the task. Available automatically in every conversation without any command or mode: decide from the user\'s message whether to delegate, default to 1-3 sub-agents, and do small tasks yourself. Sub-agents cannot see this conversation, so "prompt" must be detailed and self-contained: goal, constraints and scope, expected output, relevant files or paths, and gotchas. The sub-agent reports back as "Agent <name> finished: ...".',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Short name for the sub-agent.' },
        role: { type: 'string', description: 'Optional role of the sub-agent (e.g. researcher, implementer).' },
        description: { type: 'string', description: 'Optional one-line description shown in the UI for this sub-agent.' },
        prompt: {
          type: 'string',
          description:
            'Detailed, self-contained task instructions: goal, constraints and scope boundaries, expected output, relevant files/paths, and any notes or gotchas.',
        },
        model_id: { type: 'string', description: 'Optional model id for the sub-agent.' },
      },
      required: ['name', 'prompt'],
      additionalProperties: false,
    },
  },
  {
    name: 'send_agent_message',
    description:
      'Send a message to another agent: a follow-up or additional instructions to a sub-agent (main agent), or a question, answer, finding or coordination note to the main agent or a sibling sub-agent (sub-agent). Agents can message each other directly in any direction.',
    parameters: {
      type: 'object',
      properties: {
        agent_id: {
          type: 'string',
          description:
            "Target agent: an agent id, a sub-agent name, 'main'/'root' for the main agent, or 'all' to broadcast to every sub-agent.",
        },
        to: { type: 'string', description: "Optional alias for agent_id ('main', 'root', 'all', an agent id or a name)." },
        message: { type: 'string', description: 'Message content to deliver.' },
      },
      required: ['agent_id', 'message'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_agents',
    description:
      'List the main agent and sub-agents of the current conversation with their id, name, role, status and session. Use it to check which sub-agents exist, their ids or names for send_agent_message, and how far each one has gotten.',
    parameters: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'wait_agent',
    description:
      'Wait until a sub-agent finishes (done, error or aborted) or the timeout elapses, then return its status. Use it to collect a sub-agent result before continuing.',
    parameters: {
      type: 'object',
      properties: {
        agent_id: { type: 'string', description: 'Id of the sub-agent to wait for.' },
        timeout_ms: { type: 'integer', description: 'Maximum time to wait in milliseconds.' },
      },
      required: ['agent_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'cancel_agent',
    description: 'Cancel a running sub-agent and stop its work. Use it when a sub-agent is no longer needed or its result is obsolete.',
    parameters: {
      type: 'object',
      properties: {
        agent_id: { type: 'string', description: 'Id of the sub-agent to cancel.' },
      },
      required: ['agent_id'],
      additionalProperties: false,
    },
  },
];

export const TOOL_NAMES: readonly string[] = TOOL_SPECS.map((spec) => spec.name);

export const TOOL_DEFINITIONS: OpenAiToolDefinition[] = TOOL_SPECS.map((spec) => ({
  type: 'function',
  function: { name: spec.name, description: spec.description, parameters: spec.parameters },
}));

export const ANTHROPIC_TOOL_DEFINITIONS: AnthropicToolDefinition[] = TOOL_SPECS.map((spec) => ({
  name: spec.name,
  description: spec.description,
  input_schema: spec.parameters,
}));

export function toAnthropicTools(): AnthropicToolDefinition[] {
  return ANTHROPIC_TOOL_DEFINITIONS.map((tool) => ({ ...tool }));
}

export function formatToolResultForModel(result: ToolExecutionResult): string {
  if (result.ok) return result.output;
  const parts = [`Error: ${result.error ?? 'Tool failed'}`];
  if (result.output.trim().length > 0) parts.push(result.output);
  return parts.join('\n');
}

function failure(error: string, metadata?: Record<string, unknown>): ToolExecutionResult {
  return metadata ? { ok: false, output: '', error, metadata } : { ok: false, output: '', error };
}

function success(output: string, metadata?: Record<string, unknown>): ToolExecutionResult {
  return metadata && Object.keys(metadata).length > 0 ? { ok: true, output, metadata } : { ok: true, output };
}

function truncateOutput(text: string, max = MAX_TOOL_OUTPUT_CHARS): { text: string; truncated: boolean } {
  if (text.length <= max) return { text, truncated: false };
  return { text: `${text.slice(0, max)}\n…[truncated ${text.length - max} chars]`, truncated: true };
}

function asRecord(args: unknown): Record<string, unknown> {
  if (typeof args === 'string') {
    const trimmed = args.trim();
    if (trimmed.length === 0) return {};
    try {
      const parsed: unknown = JSON.parse(trimmed);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return args && typeof args === 'object' && !Array.isArray(args) ? (args as Record<string, unknown>) : {};
}

function optionalString(args: Record<string, unknown>, key: string): string | undefined {
  const value = args[key];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function normalizeForCompare(pathValue: string): string {
  const trimmed = pathValue.endsWith(sep) ? pathValue.slice(0, -1) : pathValue;
  return process.platform === 'win32' ? trimmed.toLowerCase() : trimmed;
}

function isInsideRoot(root: string, candidate: string): boolean {
  const rootNorm = normalizeForCompare(root);
  const candidateNorm = normalizeForCompare(candidate);
  return candidateNorm === rootNorm || candidateNorm.startsWith(`${rootNorm}${sep}`);
}

export function resolveWorkspaceRoot(context: ToolExecutionContext): { ok: true; root: string } | { ok: false; error: string } {
  let rawPath = typeof context.workspacePath === 'string' && context.workspacePath.trim().length > 0 ? context.workspacePath.trim() : '';
  if (!rawPath && context.workspaceId && context.db) {
    try {
      const row = context.db
        .prepare('SELECT data FROM records WHERE collection = ? AND id = ?')
        .get(WORKSPACE_COLLECTION, context.workspaceId) as { data: string } | undefined;
      if (row) {
        const record = JSON.parse(row.data) as Record<string, unknown>;
        const candidate = record.path ?? record.displayPath ?? record.workspacePath ?? record.rootPath;
        if (typeof candidate === 'string' && candidate.trim().length > 0) rawPath = candidate.trim();
      }
    } catch {
      return { ok: false, error: 'Could not read workspace record.' };
    }
  }
  if (!rawPath) return { ok: false, error: 'No workspace is attached to this session.' };
  const root = resolve(rawPath);
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    return { ok: false, error: `Workspace directory does not exist: ${root}` };
  }
  return { ok: true, root };
}

function resolveInsideWorkspace(root: string, inputPath: string | undefined, label = 'path'): { ok: true; abs: string; rel: string } | { ok: false; output: ''; error: string } {
  const requested = typeof inputPath === 'string' && inputPath.trim().length > 0 ? inputPath.trim() : '.';
  const abs = isAbsolute(requested) ? resolve(requested) : resolve(root, requested);
  if (!isInsideRoot(root, abs)) {
    return { ok: false, output: '', error: `Path is outside the workspace: ${requested}` };
  }
  let realRoot: string;
  try {
    realRoot = realpathSync.native(root);
  } catch {
    realRoot = root;
  }
  const probe = existsSync(abs) ? abs : nearestExistingAncestor(abs);
  if (probe) {
    try {
      const realProbe = realpathSync.native(probe);
      if (!isInsideRoot(realRoot, realProbe)) {
        return { ok: false, output: '', error: `Path resolves outside the workspace: ${requested}` };
      }
    } catch {
      return { ok: false, output: '', error: `Cannot resolve ${label}: ${requested}` };
    }
  }
  return { ok: true, abs, rel: relative(root, abs).split(sep).join('/') || '.' };
}

function nearestExistingAncestor(target: string): string | null {
  let current = target;
  for (let depth = 0; depth < 64; depth += 1) {
    if (existsSync(current)) return current;
    const parent = resolve(current, '..');
    if (parent === current) return null;
    current = parent;
  }
  return null;
}

function readFileTool(root: string, args: Record<string, unknown>): ToolExecutionResult {
  const pathArg = optionalString(args, 'path');
  if (!pathArg) return failure('read_file requires a "path" argument.');
  const resolved = resolveInsideWorkspace(root, pathArg);
  if (!resolved.ok) return resolved;
  let stats;
  try {
    stats = statSync(resolved.abs);
  } catch {
    return failure(`File not found: ${resolved.rel}`);
  }
  if (stats.isDirectory()) return failure(`Path is a directory, not a file: ${resolved.rel}`);
  let content: string;
  try {
    content = readFileSync(resolved.abs, 'utf8');
  } catch (error) {
    return failure(`Could not read ${resolved.rel}: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (content.includes('\u0000')) return failure(`File appears to be binary: ${resolved.rel}`);
  const offsetRaw = typeof args.offset === 'number' ? Math.floor(args.offset) : undefined;
  const limitRaw = typeof args.limit === 'number' ? Math.floor(args.limit) : undefined;
  if (offsetRaw !== undefined || limitRaw !== undefined) {
    const lines = content.split(/\r?\n/);
    const start = Math.max(0, (offsetRaw ?? 1) - 1);
    const end = limitRaw && limitRaw > 0 ? start + limitRaw : lines.length;
    content = lines.slice(start, end).join('\n');
  }
  const { text, truncated } = truncateOutput(content, READ_FILE_MAX_CHARS);
  return success(text, { path: resolved.rel, bytes: stats.size, ...(truncated ? { truncated: true } : {}) });
}

function writeFileTool(root: string, args: Record<string, unknown>): ToolExecutionResult {
  const pathArg = optionalString(args, 'path');
  if (!pathArg) return failure('write_file requires a "path" argument.');
  if (typeof args.content !== 'string') return failure('write_file requires a "content" string argument.');
  const resolved = resolveInsideWorkspace(root, pathArg);
  if (!resolved.ok) return resolved;
  if (resolved.abs === root) return failure('Refusing to write over the workspace root directory.');
  try {
    mkdirSync(resolve(resolved.abs, '..'), { recursive: true });
    writeFileSync(resolved.abs, args.content, 'utf8');
  } catch (error) {
    return failure(`Could not write ${resolved.rel}: ${error instanceof Error ? error.message : String(error)}`);
  }
  return success(`Wrote ${Buffer.byteLength(args.content, 'utf8')} bytes to ${resolved.rel}`, { path: resolved.rel, bytes: Buffer.byteLength(args.content, 'utf8') });
}

function listDirTool(root: string, args: Record<string, unknown>): ToolExecutionResult {
  const resolved = resolveInsideWorkspace(root, optionalString(args, 'path'));
  if (!resolved.ok) return resolved;
  let stats;
  try {
    stats = statSync(resolved.abs);
  } catch {
    return failure(`Directory not found: ${resolved.rel}`);
  }
  if (!stats.isDirectory()) return failure(`Path is not a directory: ${resolved.rel}`);
  let entries;
  try {
    entries = readdirSync(resolved.abs, { withFileTypes: true });
  } catch (error) {
    return failure(`Could not list ${resolved.rel}: ${error instanceof Error ? error.message : String(error)}`);
  }
  const directories = entries.filter((entry) => entry.isDirectory()).map((entry) => `${entry.name}/`).sort();
  const files = entries.filter((entry) => !entry.isDirectory()).map((entry) => entry.name).sort();
  const all = [...directories, ...files];
  const truncated = all.length > MAX_LIST_ENTRIES;
  const shown = truncated ? all.slice(0, MAX_LIST_ENTRIES) : all;
  const output = shown.length === 0 ? '(empty directory)' : shown.join('\n');
  return success(output, { path: resolved.rel, entries: all.length, ...(truncated ? { truncated: true } : {}) });
}

function buildSearchMatcher(pattern: string): RegExp {
  try {
    return new RegExp(pattern, 'i');
  } catch {
    const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(escaped, 'i');
  }
}

function searchFilesTool(root: string, args: Record<string, unknown>): ToolExecutionResult {
  const pattern = optionalString(args, 'pattern');
  if (!pattern) return failure('search_files requires a "pattern" argument.');
  const resolved = resolveInsideWorkspace(root, optionalString(args, 'path'));
  if (!resolved.ok) return resolved;
  if (!existsSync(resolved.abs)) return failure(`Path not found: ${resolved.rel}`);
  const matcher = buildSearchMatcher(pattern);
  const matches: string[] = [];
  let scanned = 0;
  let truncated = false;

  const searchFile = (abs: string, rel: string): void => {
    if (truncated) return;
    if (rel && matcher.test(rel)) matches.push(rel);
    try {
      const stats = statSync(abs);
      if (stats.size > MAX_SEARCH_FILE_BYTES) return;
      const content = readFileSync(abs, 'utf8');
      if (content.includes('\u0000')) return;
      const lines = content.split(/\r?\n/);
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index];
        if (!matcher.test(line)) continue;
        matches.push(`${rel}:${index + 1}: ${line.trim().slice(0, 240)}`);
        if (matches.length >= MAX_SEARCH_MATCHES) {
          truncated = true;
          return;
        }
      }
    } catch {
      // Unreadable files are skipped during search.
    }
  };

  const walk = (abs: string, rel: string, depth: number): void => {
    if (truncated || depth > MAX_SEARCH_DEPTH) return;
    let stats;
    try {
      stats = statSync(abs);
    } catch {
      return;
    }
    if (stats.isFile()) {
      scanned += 1;
      searchFile(abs, rel);
      return;
    }
    if (!stats.isDirectory()) return;
    let entries;
    try {
      entries = readdirSync(abs, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (truncated || scanned >= MAX_SEARCH_FILES) break;
      if (entry.isDirectory() && SKIPPED_DIRECTORIES.has(entry.name)) continue;
      if (entry.name.startsWith('.') && entry.name !== '.github' && entry.isDirectory()) continue;
      const childAbs = join(abs, entry.name);
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(childAbs, childRel, depth + 1);
      } else if (entry.isFile()) {
        scanned += 1;
        searchFile(childAbs, childRel);
      }
    }
  };

  walk(resolved.abs, resolved.rel === '.' ? '' : resolved.rel, 0);

  if (matches.length === 0) return success('No matches found.', { scanned, matches: 0 });
  const { text, truncated: cut } = truncateOutput(matches.join('\n'));
  return success(text, { scanned, matches: matches.length, ...(truncated || cut ? { truncated: true } : {}) });
}

function runCommandTool(
  root: string,
  args: Record<string, unknown>,
  options: { signal?: AbortSignal; timeoutMs?: number } | undefined,
): Promise<ToolExecutionResult> {
  const command = optionalString(args, 'command');
  if (!command || command.trim().length === 0) return Promise.resolve(failure('run_command requires a "command" argument.'));
  const cwdResolved = resolveInsideWorkspace(root, optionalString(args, 'cwd'), 'cwd');
  if (!cwdResolved.ok) return Promise.resolve(cwdResolved);
  let cwdStats;
  try {
    cwdStats = statSync(cwdResolved.abs);
  } catch {
    return Promise.resolve(failure(`Working directory not found: ${cwdResolved.rel}`));
  }
  if (!cwdStats.isDirectory()) return Promise.resolve(failure(`Working directory is not a directory: ${cwdResolved.rel}`));

  const timeoutMs = typeof options?.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : RUN_COMMAND_TIMEOUT_MS;
  const isWindows = process.platform === 'win32';

  return new Promise<ToolExecutionResult>((resolvePromise) => {
    let settled = false;
    let timedOut = false;
    let timedOutBySeconds = 0;
    let combined = '';
    let bytesSeen = 0;
    const maxCapture = MAX_TOOL_OUTPUT_CHARS * 5;

    const child = spawn(command, {
      cwd: cwdResolved.abs,
      shell: true,
      windowsHide: true,
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const append = (chunk: Buffer): void => {
      bytesSeen += chunk.length;
      if (combined.length >= maxCapture) return;
      combined += chunk.toString('utf8');
    };

    const killTree = (): void => {
      if (child.pid === undefined) return;
      if (isWindows) {
        try {
          spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
          return;
        } catch {
          // Fall through to child.kill.
        }
      }
      try {
        child.kill('SIGKILL');
      } catch {
        // Process may already have exited.
      }
    };

    const finish = (result: ToolExecutionResult): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      options?.signal?.removeEventListener('abort', onAbort);
      resolvePromise(result);
    };

    const timer = setTimeout(() => {
      timedOut = true;
      timedOutBySeconds = Math.round(timeoutMs / 1000);
      killTree();
    }, timeoutMs);

    const onAbort = (): void => {
      killTree();
      finish(failure('Command cancelled.', { cancelled: true }));
    };
    if (options?.signal?.aborted) {
      killTree();
      finish(failure('Command cancelled.', { cancelled: true }));
      return;
    }
    options?.signal?.addEventListener('abort', onAbort, { once: true });

    child.stdout?.on('data', append);
    child.stderr?.on('data', append);

    child.on('error', (error) => {
      finish(failure(`Failed to start command: ${error.message}`, { cwd: cwdResolved.rel }));
    });

    child.on('close', (code) => {
      if (settled) return;
      const { text } = truncateOutput(combined.trimEnd());
      const metadata = { cwd: cwdResolved.rel, exitCode: code, ...(timedOut ? { timedOut: true } : {}), ...(bytesSeen > maxCapture ? { truncated: true } : {}) };
      if (timedOut) {
        finish({ ok: false, output: text, error: `Command timed out after ${timedOutBySeconds}s`, metadata });
        return;
      }
      if (code === 0) {
        finish(success(text.length > 0 ? text : '(no output)', metadata));
        return;
      }
      finish({ ok: false, output: text, error: `Command exited with code ${code ?? 'unknown'}`, metadata });
    });
  });
}

interface GitOutcome {
  ok: boolean;
  stdout: string;
  stderr: string;
  code: number | null;
  error?: string;
}

function runGit(root: string, args: string[], signal?: AbortSignal): Promise<GitOutcome> {
  return new Promise<GitOutcome>((resolvePromise) => {
    let settled = false;
    let stdout = '';
    let stderr = '';
    const child = spawn('git', args, { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // Ignore kill errors.
      }
      finish({ ok: false, stdout, stderr, code: null, error: 'git command timed out' });
    }, 30_000);
    const onAbort = (): void => finish({ ok: false, stdout, stderr, code: null, error: 'git command cancelled' });
    const finish = (outcome: GitOutcome): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      resolvePromise(outcome);
    };
    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener('abort', onAbort, { once: true });
    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (error) => finish({ ok: false, stdout, stderr, code: null, error: `git is not available: ${error.message}` }));
    child.on('close', (code) => finish({ ok: code === 0, stdout, stderr, code }));
  });
}

function gitFailure(outcome: GitOutcome): ToolExecutionResult {
  const message = (outcome.error ?? outcome.stderr.trim() ?? outcome.stdout.trim()) || `git exited with code ${outcome.code ?? 'unknown'}`;
  if (/not a git repository/i.test(message)) return failure('Workspace is not a git repository.');
  return failure(message);
}

async function gitStatusTool(root: string, signal?: AbortSignal): Promise<ToolExecutionResult> {
  const outcome = await runGit(root, ['status', '--short', '--branch'], signal);
  if (!outcome.ok) return gitFailure(outcome);
  const text = outcome.stdout.trimEnd();
  const output = text.length > 0 ? text : '(clean working tree)';
  return success(output);
}

async function gitDiffTool(root: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<ToolExecutionResult> {
  const pathArg = optionalString(args, 'path');
  let pathFilter: string | undefined;
  if (pathArg) {
    const resolved = resolveInsideWorkspace(root, pathArg);
    if (!resolved.ok) return resolved;
    pathFilter = resolved.rel;
  }
  const baseArgs = ['diff', '--no-color', '--no-ext-diff'];
  if (pathFilter) baseArgs.push('--', pathFilter);
  let outcome = await runGit(root, ['diff', '--no-color', '--no-ext-diff', 'HEAD', ...(pathFilter ? ['--', pathFilter] : [])], signal);
  if (!outcome.ok && /ambiguous argument 'HEAD'|unknown revision|bad revision/i.test(outcome.stderr)) {
    outcome = await runGit(root, baseArgs, signal);
  }
  if (!outcome.ok) {
    if (/HEAD/i.test(outcome.stderr) && !/not a git repository/i.test(outcome.stderr)) {
      return success('No changes.');
    }
    return gitFailure(outcome);
  }
  const text = outcome.stdout.trimEnd();
  if (text.length === 0) return success('No changes.');
  const { text: truncated, truncated: cut } = truncateOutput(text);
  return success(truncated, cut ? { truncated: true } : undefined);
}

export async function executeTool(
  name: string,
  rawArgs: unknown,
  context: ToolExecutionContext = {},
): Promise<ToolExecutionResult> {
  const toolName = typeof name === 'string' ? name.trim() : '';
  if (!toolName) return failure('Tool name is required.');
  if (!TOOL_NAMES.includes(toolName)) return failure(`Unknown tool: ${toolName}`);
  if (isSwarmToolName(toolName)) {
    const swarmResult = await executeSwarmTool(toolName, asRecord(rawArgs), context);
    if (swarmResult.ok) return success(swarmResult.content ?? '', swarmResult.metadata);
    return failure(swarmResult.error ?? 'Swarm tool failed', swarmResult.metadata);
  }
  const rootResult = resolveWorkspaceRoot(context);
  if (!rootResult.ok) return failure(rootResult.error);
  const root = rootResult.root;
  const args = asRecord(rawArgs);

  switch (toolName) {
    case 'read_file':
      return readFileTool(root, args);
    case 'write_file':
      return writeFileTool(root, args);
    case 'list_dir':
      return listDirTool(root, args);
    case 'search_files':
      return searchFilesTool(root, args);
    case 'run_command':
      return runCommandTool(root, args, { signal: context.signal, timeoutMs: context.timeoutMs });
    case 'git_status':
      return gitStatusTool(root, context.signal);
    case 'git_diff':
      return gitDiffTool(root, args, context.signal);
    default:
      return failure(`Unknown tool: ${toolName}`);
  }
}

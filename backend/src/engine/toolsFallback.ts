import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { LlmToolDefinition } from './llmClient';
import { executeSwarmTool, type SWARM_TOOL_EXECUTOR, type SwarmToolHandler } from './swarmTools';

export const MAX_TOOL_OUTPUT_CHARS = 20_000;
const COMMAND_TIMEOUT_MS = 60_000;
const SEARCH_IGNORED_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'coverage']);
const SEARCH_MAX_MATCHES = 100;
const SEARCH_MAX_FILE_BYTES = 512 * 1024;
const LIST_MAX_ENTRIES = 500;

export interface ToolProgressUpdate {
  message?: string;
  structured?: unknown;
}

export interface SwarmToolScope {
  swarmId?: string;
  parentAgentId?: string | null;
  swarmRole?: 'main' | 'subagent';
}

export interface ToolContext {
  workspacePath?: string;
  workspaceId?: string;
  db?: DatabaseSync;
  signal?: AbortSignal;
  onProgress?: (update: ToolProgressUpdate) => void;
  sessionId?: string;
  swarm?: SwarmToolScope;
  swarmHandler?: SwarmToolHandler | SWARM_TOOL_EXECUTOR | null;
}

export interface ToolResult {
  ok: boolean;
  content?: string;
  error?: string;
  metadata?: Record<string, unknown>;
}

export const FALLBACK_TOOL_DEFINITIONS: LlmToolDefinition[] = [
  {
    name: 'read_file',
    description: 'Read a UTF-8 text file from the open workspace. Path is relative to the workspace root.',
    parameters: {
      type: 'object',
      properties: { path: { type: 'string', description: 'File path relative to the workspace root' } },
      required: ['path'],
    },
  },
  {
    name: 'write_file',
    description: 'Create or overwrite a text file inside the open workspace. Path is relative to the workspace root.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'File path relative to the workspace root' },
        content: { type: 'string', description: 'Full file content to write' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'list_dir',
    description: 'List files and folders in a directory inside the open workspace.',
    parameters: {
      type: 'object',
      properties: { path: { type: 'string', description: 'Directory path relative to the workspace root (default .)' } },
    },
  },
  {
    name: 'search_files',
    description: 'Search text in files inside the open workspace and return matching path:line entries.',
    parameters: {
      type: 'object',
      properties: {
        pattern: { type: 'string', description: 'Text or regular expression to search for' },
        path: { type: 'string', description: 'Directory to search in, relative to the workspace root' },
      },
      required: ['pattern'],
    },
  },
  {
    name: 'run_command',
    description: 'Run a shell command in the open workspace and return its combined output.',
    parameters: {
      type: 'object',
      properties: { command: { type: 'string', description: 'Shell command to execute' } },
      required: ['command'],
    },
  },
  {
    name: 'git_status',
    description: 'Show git working tree status (porcelain) for the open workspace.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'git_diff',
    description: 'Show git diff for the open workspace, optionally limited to one path.',
    parameters: {
      type: 'object',
      properties: { path: { type: 'string', description: 'Optional file path relative to the workspace root' } },
    },
  },
  {
    name: 'spawn_subagent',
    description:
      'Start a sub-agent on an independent part of the task. Available automatically in every conversation without any command or mode: decide from the user\'s message whether to delegate, default to 1-3 sub-agents, and do small tasks yourself. Sub-agents cannot see this conversation, so "prompt" must be detailed and self-contained: goal, constraints and scope, expected output, relevant files or paths, and gotchas. The sub-agent reports back as "Agent <name> finished: ...".',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Short name for the sub-agent' },
        role: { type: 'string', description: 'Optional role of the sub-agent (e.g. researcher, implementer)' },
        description: { type: 'string', description: 'Optional one-line description shown in the UI for this sub-agent' },
        prompt: {
          type: 'string',
          description:
            'Detailed, self-contained task instructions: goal, constraints and scope boundaries, expected output, relevant files/paths, and any notes or gotchas',
        },
        model_id: { type: 'string', description: 'Optional model id for the sub-agent' },
      },
      required: ['name', 'prompt'],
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
            "Target agent: an agent id, a sub-agent name, 'main'/'root' for the main agent, or 'all' to broadcast to every sub-agent",
        },
        to: { type: 'string', description: "Optional alias for agent_id ('main', 'root', 'all', an agent id or a name)" },
        message: { type: 'string', description: 'Message content to deliver' },
      },
      required: ['agent_id', 'message'],
    },
  },
  {
    name: 'list_agents',
    description:
      'List the main agent and sub-agents of the current conversation with their id, name, role, status and session. Use it to check which sub-agents exist, their ids or names for send_agent_message, and how far each one has gotten.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'wait_agent',
    description:
      'Wait until a sub-agent finishes (done, error or aborted) or the timeout elapses, then return its status. Use it to collect a sub-agent result before continuing.',
    parameters: {
      type: 'object',
      properties: {
        agent_id: { type: 'string', description: 'Id of the sub-agent to wait for' },
        timeout_ms: { type: 'integer', description: 'Maximum time to wait in milliseconds' },
      },
      required: ['agent_id'],
    },
  },
  {
    name: 'cancel_agent',
    description: 'Cancel a running sub-agent and stop its work. Use it when a sub-agent is no longer needed or its result is obsolete.',
    parameters: {
      type: 'object',
      properties: { agent_id: { type: 'string', description: 'Id of the sub-agent to cancel' } },
      required: ['agent_id'],
    },
  },
];

function truncate(text: string, limit = MAX_TOOL_OUTPUT_CHARS): string {
  if (text.length <= limit) return text;
  return `${text.slice(0, limit)}\n… (truncated ${text.length - limit} chars)`;
}

function stringArg(args: Record<string, unknown>, key: string): string {
  const value = args[key];
  return typeof value === 'string' ? value : '';
}

function resolveInside(root: string, input: string): { ok: true; path: string; rel: string } | { ok: false; error: string } {
  const candidate = input.trim();
  if (isAbsolute(candidate)) {
    const resolved = resolve(candidate);
    const rootResolved = resolve(root);
    if (resolved !== rootResolved && !resolved.startsWith(rootResolved + sep)) {
      return { ok: false, error: `Path is outside the workspace: ${input}` };
    }
    return { ok: true, path: resolved, rel: relative(rootResolved, resolved) || '.' };
  }
  const resolved = resolve(root, candidate || '.');
  const rootResolved = resolve(root);
  if (resolved !== rootResolved && !resolved.startsWith(rootResolved + sep)) {
    return { ok: false, error: `Path is outside the workspace: ${input}` };
  }
  return { ok: true, path: resolved, rel: relative(rootResolved, resolved) || '.' };
}

function requireWorkspace(ctx: ToolContext): { ok: true; root: string } | { ok: false; error: string } {
  if (!ctx.workspacePath || ctx.workspacePath.trim().length === 0) {
    return { ok: false, error: 'No workspace is open. Open a workspace folder to use tools.' };
  }
  return { ok: true, root: resolve(ctx.workspacePath) };
}

async function readFileTool(args: Record<string, unknown>, ctx: ToolContext): Promise<ToolResult> {
  const workspace = requireWorkspace(ctx);
  if (!workspace.ok) return workspace;
  const pathArg = stringArg(args, 'path');
  if (!pathArg) return { ok: false, error: 'path is required' };
  const target = resolveInside(workspace.root, pathArg);
  if (!target.ok) return target;
  try {
    const content = await fs.readFile(target.path, 'utf8');
    return { ok: true, content: truncate(content, 50_000) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

async function writeFileTool(args: Record<string, unknown>, ctx: ToolContext): Promise<ToolResult> {
  const workspace = requireWorkspace(ctx);
  if (!workspace.ok) return workspace;
  const pathArg = stringArg(args, 'path');
  const content = typeof args.content === 'string' ? args.content : '';
  if (!pathArg) return { ok: false, error: 'path is required' };
  const target = resolveInside(workspace.root, pathArg);
  if (!target.ok) return target;
  try {
    await fs.mkdir(dirname(target.path), { recursive: true });
    await fs.writeFile(target.path, content, 'utf8');
    return { ok: true, content: `Wrote ${Buffer.byteLength(content, 'utf8')} bytes to ${target.rel}` };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

async function listDirTool(args: Record<string, unknown>, ctx: ToolContext): Promise<ToolResult> {
  const workspace = requireWorkspace(ctx);
  if (!workspace.ok) return workspace;
  const target = resolveInside(workspace.root, stringArg(args, 'path') || '.');
  if (!target.ok) return target;
  try {
    const entries = await fs.readdir(target.path, { withFileTypes: true });
    const lines = entries
      .slice(0, LIST_MAX_ENTRIES)
      .map((entry) => (entry.isDirectory() ? `${entry.name}/` : entry.name))
      .sort();
    if (entries.length > LIST_MAX_ENTRIES) lines.push(`… (${entries.length - LIST_MAX_ENTRIES} more entries)`);
    return { ok: true, content: lines.length > 0 ? lines.join('\n') : '(empty directory)' };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

async function searchFilesTool(args: Record<string, unknown>, ctx: ToolContext): Promise<ToolResult> {
  const workspace = requireWorkspace(ctx);
  if (!workspace.ok) return workspace;
  const pattern = stringArg(args, 'pattern');
  if (!pattern) return { ok: false, error: 'pattern is required' };
  const target = resolveInside(workspace.root, stringArg(args, 'path') || '.');
  if (!target.ok) return target;
  let matcher: RegExp;
  try {
    matcher = new RegExp(pattern, 'i');
  } catch {
    matcher = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  }
  const matches: string[] = [];
  const walk = async (dir: string, depth: number): Promise<void> => {
    if (matches.length >= SEARCH_MAX_MATCHES || depth > 12) return;
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (matches.length >= SEARCH_MAX_MATCHES) return;
      if (entry.isDirectory()) {
        if (SEARCH_IGNORED_DIRS.has(entry.name)) continue;
        await walk(join(dir, entry.name), depth + 1);
        continue;
      }
      if (!entry.isFile()) continue;
      const filePath = join(dir, entry.name);
      const relPath = relative(workspace.root, filePath);
      if (matcher.test(entry.name)) {
        matches.push(relPath);
        continue;
      }
      try {
        const stat = await fs.stat(filePath);
        if (stat.size > SEARCH_MAX_FILE_BYTES) continue;
        const text = await fs.readFile(filePath, 'utf8');
        const lines = text.split(/\r?\n/);
        for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
          if (matcher.test(lines[lineIndex])) {
            matches.push(`${relPath}:${lineIndex + 1}: ${lines[lineIndex].trim().slice(0, 200)}`);
            if (matches.length >= SEARCH_MAX_MATCHES) break;
          }
        }
      } catch {
        // Unreadable or binary files are skipped.
      }
    }
  };
  await walk(target.path, 0);
  return { ok: true, content: matches.length > 0 ? matches.join('\n') : 'No matches found.' };
}

export function runProcess(
  command: string,
  args: string[],
  cwd: string,
  signal?: AbortSignal,
): Promise<{ code: number | null; output: string; timedOut: boolean }> {
  return new Promise((resolvePromise) => {
    const isWindows = process.platform === 'win32';
    const child = spawn(command, args, { cwd, windowsHide: true, shell: false });
    let output = '';
    let timedOut = false;
    let settled = false;
    const append = (chunk: Buffer) => {
      if (output.length < MAX_TOOL_OUTPUT_CHARS * 2) output += chunk.toString('utf8');
    };
    child.stdout?.on('data', append);
    child.stderr?.on('data', append);
    const finish = (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      resolvePromise({ code, output: truncate(output), timedOut });
    };
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
      if (isWindows) {
        try {
          spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
        } catch {
          // The process already exited.
        }
      }
    }, COMMAND_TIMEOUT_MS);
    const onAbort = () => {
      child.kill();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    child.on('error', (error) => {
      output += error.message;
      finish(-1);
    });
    child.on('close', (code) => finish(code));
  });
}

async function runCommandTool(args: Record<string, unknown>, ctx: ToolContext): Promise<ToolResult> {
  const workspace = requireWorkspace(ctx);
  if (!workspace.ok) return workspace;
  const command = stringArg(args, 'command') || stringArg(args, 'cmd');
  if (!command.trim()) return { ok: false, error: 'command is required' };
  if (ctx.signal?.aborted) return { ok: false, error: 'Command aborted' };
  const isWindows = process.platform === 'win32';
  const shell = isWindows ? 'powershell.exe' : 'bash';
  const shellArgs = isWindows
    ? ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', command]
    : ['-lc', command];
  const result = await runProcess(shell, shellArgs, workspace.root, ctx.signal);
  const content = result.output.trim().length > 0 ? result.output : `(exit code ${result.code ?? 'unknown'})`;
  if (result.timedOut) return { ok: false, error: `Command timed out after ${COMMAND_TIMEOUT_MS / 1000}s\n${content}` };
  if (result.code !== 0) return { ok: false, error: `Command exited with code ${result.code ?? 'unknown'}\n${content}` };
  return { ok: true, content };
}

async function gitStatusTool(ctx: ToolContext): Promise<ToolResult> {
  const workspace = requireWorkspace(ctx);
  if (!workspace.ok) return workspace;
  const result = await runProcess('git', ['status', '--porcelain=v1', '-b'], workspace.root, ctx.signal);
  if (result.code !== 0) return { ok: false, error: result.output.trim() || 'Not a git repository' };
  return { ok: true, content: result.output.trim().length > 0 ? result.output : '(clean working tree)' };
}

async function gitDiffTool(args: Record<string, unknown>, ctx: ToolContext): Promise<ToolResult> {
  const workspace = requireWorkspace(ctx);
  if (!workspace.ok) return workspace;
  const gitArgs = ['diff'];
  const pathArg = stringArg(args, 'path');
  if (pathArg) {
    const target = resolveInside(workspace.root, pathArg);
    if (!target.ok) return target;
    gitArgs.push('--', target.rel);
  }
  const result = await runProcess('git', gitArgs, workspace.root, ctx.signal);
  if (result.code !== 0) return { ok: false, error: result.output.trim() || 'Not a git repository' };
  return { ok: true, content: result.output.trim().length > 0 ? result.output : '(no changes)' };
}

export async function executeFallbackTool(name: string, args: Record<string, unknown>, ctx: ToolContext): Promise<ToolResult> {
  switch (name) {
    case 'read_file':
      return readFileTool(args, ctx);
    case 'write_file':
      return writeFileTool(args, ctx);
    case 'list_dir':
      return listDirTool(args, ctx);
    case 'search_files':
      return searchFilesTool(args, ctx);
    case 'run_command':
    case 'bash':
      return runCommandTool(args, ctx);
    case 'git_status':
      return gitStatusTool(ctx);
    case 'git_diff':
      return gitDiffTool(args, ctx);
    case 'spawn_subagent':
    case 'send_agent_message':
    case 'list_agents':
    case 'wait_agent':
    case 'cancel_agent':
      return executeSwarmTool(name, args, ctx);
    default:
      return { ok: false, error: `Unknown tool: ${name}` };
  }
}

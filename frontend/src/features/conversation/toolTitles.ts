import { capitalizeFirst, truncateCommand } from './format';

export interface ToolTitleInfo {
  label: string;
  summary: string;
  command: string;
  path: string;
  titleAttr?: string;
}

const SHELL_TOOLS = new Set([
  'bash',
  'shell',
  'terminal',
  'command',
  'run_command',
  'run_in_terminal',
  'execute',
  'execute_command',
  'run_shell',
  'powershell',
  'cmd',
]);
const LIST_TOOLS = new Set(['list_dir', 'list_directory', 'list_files', 'list_dirs', 'ls', 'dir']);
const VIEW_TOOLS = new Set(['view', 'read', 'read_file', 'view_file', 'show_file', 'open_file', 'cat', 'inspect', 'get_file']);
const CREATE_TOOLS = new Set(['create', 'write', 'write_file', 'create_file', 'write_to_file', 'save_file', 'new_file']);
const EDIT_TOOLS = new Set([
  'edit',
  'replace',
  'edit_file',
  'replace_file',
  'str_replace',
  'str_replace_editor',
  'insert_edit_into_file',
  'update_file',
  'patch',
]);
const DELETE_TOOLS = new Set(['delete', 'delete_file', 'remove_file', 'remove', 'rm', 'unlink']);
const SEARCH_TOOLS = new Set([
  'grep',
  'glob',
  'search',
  'search_files',
  'find',
  'find_files',
  'ripgrep',
  'file_search',
  'text_search',
  'code_search',
  'grep_search',
  'lsp',
  'lexical_code_search',
  'semantic_code_search',
]);

const DESCRIPTION_KEYS = ['description', 'explanation', 'title', 'summary'];
const PATH_KEYS = ['path', 'file_path', 'filePath', 'file', 'filename', 'directory', 'dir', 'target_file'];
const PATTERN_KEYS = ['pattern', 'query', 'regex', 'text', 'search_query'];
const COMMAND_KEYS = ['command', 'cmd', 'script'];

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function parseToolArguments(args: unknown, content?: string): Record<string, unknown> | null {
  if (args && typeof args === 'object' && !Array.isArray(args)) return args as Record<string, unknown>;
  const text = typeof args === 'string' ? args : content;
  if (!text) return null;
  const trimmed = text.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return parsePartialArguments(trimmed);
  }
}

// Recovers string/number/boolean fields from a truncated JSON argument payload while streaming.
export function parsePartialArguments(text: string): Record<string, unknown> | null {
  const result: Record<string, unknown> = {};
  const pair = /"((?:[^"\\]|\\.)*)"\s*:\s*("(?:[^"\\]|\\.)*"|true|false|-?\d+(?:\.\d+)?)/g;
  let match: RegExpExecArray | null;
  while ((match = pair.exec(text)) !== null) {
    const key = match[1];
    if (!key) continue;
    const raw = match[2];
    if (raw.startsWith('"')) {
      try {
        result[key] = JSON.parse(raw);
      } catch {
        result[key] = raw.slice(1);
      }
    } else if (raw === 'true' || raw === 'false') {
      result[key] = raw === 'true';
    } else {
      const numeric = Number(raw);
      result[key] = Number.isFinite(numeric) ? numeric : raw;
    }
  }
  return Object.keys(result).length > 0 ? result : null;
}

export function readArgumentString(record: Record<string, unknown> | null, keys: string[]): string {
  if (!record) return '';
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return '';
}

export function humanizeToolName(toolName: string): string {
  const spaced = toolName.replace(/[_.\-/]+/g, ' ').replace(/\s+/g, ' ').trim();
  return spaced.length > 0 ? capitalizeFirst(spaced) : '';
}

function stripMcpPrefix(toolKey: string): string {
  return toolKey.startsWith('mcp__') ? toolKey.slice('mcp__'.length) : toolKey.startsWith('mcp_') ? toolKey.slice('mcp_'.length) : toolKey;
}

// Mirrors the original generic argument summary (Hj): query/title/body first, then canvasId, then the first scalar field.
export function summarizeToolArguments(args: Record<string, unknown> | null): string {
  if (!args) return '';
  for (const key of ['query', 'title', 'body']) {
    const value = asString(args[key]);
    if (value) return truncateCommand(value);
  }
  const canvasId = asString(args.canvasId);
  if (canvasId) return humanizeToolName(canvasId);
  for (const [key, value] of Object.entries(args)) {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed.length > 0) return `${key}: ${truncateCommand(trimmed)}`;
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      return `${key}: ${String(value)}`;
    }
  }
  return '';
}

function hostOf(url: string): string {
  try {
    return new URL(url).host || url;
  } catch {
    return url;
  }
}

function baseActionDescription(toolKey: string, args: Record<string, unknown> | null): string {
  return readArgumentString(args, DESCRIPTION_KEYS);
}

function withDescription(base: string, description: string): string {
  return description ? `${base}: ${description}` : base;
}

function pathInfo(toolKey: string, path: string): { label: string; summary: string } {
  if (!path) return { label: '', summary: '' };
  if (LIST_TOOLS.has(toolKey)) return { label: 'List dir', summary: `path: ${path}` };
  if (VIEW_TOOLS.has(toolKey)) return { label: `View ${path}`, summary: '' };
  if (CREATE_TOOLS.has(toolKey)) return { label: `Create ${path}`, summary: '' };
  if (EDIT_TOOLS.has(toolKey)) return { label: `Edit ${path}`, summary: '' };
  if (DELETE_TOOLS.has(toolKey)) return { label: `Delete ${path}`, summary: '' };
  return { label: '', summary: '' };
}

function shellTitle(toolKey: string, args: Record<string, unknown> | null): { label: string; command: string; summary: string } {
  const command = readArgumentString(args, COMMAND_KEYS);
  const description = baseActionDescription(toolKey, args);
  const fallback = toolKey === 'powershell' ? 'PowerShell' : 'Bash';
  const label = description ? capitalizeFirst(description) : fallback;
  return { label, command, summary: command ? `$ ${truncateCommand(command)}` : '' };
}

function gitTitle(toolKey: string, args: Record<string, unknown> | null): { label: string; summary: string } {
  const description = baseActionDescription(toolKey, args);
  const summary = description ? '' : summarizeToolArguments(args);
  return { label: withDescription('Git status', description), summary };
}

function searchTitle(args: Record<string, unknown> | null, toolKey: string): { label: string; summary: string } {
  if (toolKey === 'lsp') return { label: 'Looked up symbols', summary: '' };
  const pattern = readArgumentString(args, PATTERN_KEYS);
  if (!pattern) return { label: 'Searched', summary: '' };
  const short = truncateCommand(pattern);
  return { label: `Searched "${short}"`, summary: readArgumentString(args, ['path', 'directory', 'glob']) };
}

function webFetchTitle(args: Record<string, unknown> | null): { label: string; summary: string } {
  const url = readArgumentString(args, ['url', 'uri']);
  if (!url) return { label: 'Web fetch', summary: '' };
  const host = hostOf(url);
  return { label: `Fetched ${host}`, summary: url };
}

function webSearchTitle(args: Record<string, unknown> | null): { label: string; summary: string } {
  const query = readArgumentString(args, ['query', 'q']);
  if (!query) return { label: 'Searched the web', summary: '' };
  const short = truncateCommand(query);
  return { label: `Searched the web for "${short}"`, summary: '' };
}

function planTitle(args: Record<string, unknown> | null): { label: string; summary: string } {
  const items = args && Array.isArray(args.plan) ? args.plan : args && Array.isArray(args.todos) ? args.todos : null;
  if (items) return { label: 'Updated plan', summary: `${items.length} ${items.length === 1 ? 'step' : 'steps'}` };
  return { label: 'Updated plan', summary: '' };
}

function mcpTitle(toolKey: string, args: Record<string, unknown> | null): { label: string; summary: string } {
  const tail = stripMcpPrefix(toolKey);
  const parts = tail.split('__').filter(Boolean);
  if (parts.length > 1) {
    return { label: `Mcp: ${humanizeToolName(parts[0])} · ${humanizeToolName(parts[1])}`, summary: summarizeToolArguments(args) };
  }
  return { label: humanizeToolName(tail ? `mcp ${tail}` : 'mcp'), summary: summarizeToolArguments(args) };
}

function applyPatchTitle(args: Record<string, unknown> | null): { label: string; summary: string } {
  const patch = readArgumentString(args, ['patch', 'input', 'diff']);
  const files = Array.from(patch.matchAll(/^\*\*\* (?:Update|Add|Delete) File: (.+)$/gm)).map((match) => match[1]?.trim() ?? '');
  const unique = Array.from(new Set(files.filter(Boolean)));
  if (unique.length === 1) return { label: `Edit ${unique[0]}`, summary: '' };
  if (unique.length > 1) return { label: 'Apply patch', summary: `${unique.length} files` };
  const path = readArgumentString(args, PATH_KEYS);
  if (path) return { label: `Edit ${path}`, summary: '' };
  return { label: 'Apply patch', summary: '' };
}

const AGENT_NAME_KEYS = ['name', 'agent_name', 'agentName', 'agent_id', 'agentId', 'target_agent_id', 'targetAgentId', 'to_agent_id', 'toAgentId', 'to', 'target'];

function swarmToolTitle(toolKey: string, args: Record<string, unknown> | null): { label: string; summary: string } {
  const agent = readArgumentString(args, AGENT_NAME_KEYS);
  if (toolKey === 'spawn_subagent' || toolKey === 'spawn_agent') {
    return { label: agent ? `Spawn sub-agent ${agent}` : 'Spawn sub-agent', summary: '' };
  }
  if (toolKey === 'send_agent_message' || toolKey === 'send_message_to_agent') {
    return { label: agent ? `Send message to sub-agent ${agent}` : 'Send message to sub-agent', summary: '' };
  }
  if (toolKey === 'list_agents') {
    return { label: 'List sub-agents', summary: '' };
  }
  if (toolKey === 'wait_agent') {
    return { label: agent ? `Wait for sub-agent ${agent}` : 'Wait for sub-agent', summary: '' };
  }
  if (toolKey === 'cancel_agent') {
    return { label: agent ? `Cancel sub-agent ${agent}` : 'Cancel sub-agent', summary: '' };
  }
  return { label: '', summary: '' };
}

const SWARM_TOOL_KEYS = new Set([
  'spawn_subagent',
  'spawn_agent',
  'send_agent_message',
  'send_message_to_agent',
  'list_agents',
  'wait_agent',
  'cancel_agent',
]);

// Produces the original-bundle style action title plus its one-line argument summary for a tool call.
export function describeToolCall(toolName: string | undefined, args: Record<string, unknown> | null): ToolTitleInfo {
  const rawName = (toolName ?? '').trim();
  const toolKey = rawName.toLowerCase().replace(/\s+/g, '_');
  const description = baseActionDescription(toolKey, args);
  const path = readArgumentString(args, PATH_KEYS);

  if (SHELL_TOOLS.has(toolKey)) {
    const shell = shellTitle(toolKey, args);
    return { label: shell.label, summary: shell.summary, command: shell.command, path: '', titleAttr: shell.command || undefined };
  }
  if (LIST_TOOLS.has(toolKey)) {
    const resolvedPath = path || readArgumentString(args, ['folder']);
    return {
      label: withDescription('List dir', description),
      summary: resolvedPath ? `path: ${resolvedPath}` : summarizeToolArguments(args),
      command: '',
      path: resolvedPath,
      titleAttr: resolvedPath || undefined,
    };
  }
  if (toolKey === 'git_status' || toolKey === 'gitstatus' || toolKey === 'git' || toolKey === 'git_status_check') {
    const git = gitTitle(toolKey, args);
    return { label: git.label, summary: git.summary, command: '', path: '', titleAttr: description || undefined };
  }
  if (VIEW_TOOLS.has(toolKey) || CREATE_TOOLS.has(toolKey) || EDIT_TOOLS.has(toolKey) || DELETE_TOOLS.has(toolKey)) {
    const resolved = pathInfo(toolKey, path);
    if (resolved.label) {
      return {
        label: withDescription(resolved.label, description),
        summary: resolved.summary,
        command: '',
        path,
        titleAttr: path || description || undefined,
      };
    }
  }
  if (SEARCH_TOOLS.has(toolKey)) {
    const search = searchTitle(args, toolKey);
    return { label: withDescription(search.label, description), summary: search.summary, command: '', path: '', titleAttr: description || undefined };
  }
  if (toolKey === 'web_fetch' || toolKey === 'fetch_url' || toolKey === 'fetch_webpage') {
    const web = webFetchTitle(args);
    return { label: withDescription(web.label, description), summary: web.summary, command: '', path: '', titleAttr: web.summary || undefined };
  }
  if (toolKey === 'web_search' || toolKey === 'search_web') {
    const web = webSearchTitle(args);
    return { label: withDescription(web.label, description), summary: web.summary, command: '', path: '', titleAttr: description || undefined };
  }
  if (toolKey === 'update_plan' || toolKey === 'update_todo' || toolKey === 'todo_write' || toolKey === 'write_todos') {
    const plan = planTitle(args);
    return { label: withDescription(plan.label, description), summary: plan.summary, command: '', path: '', titleAttr: description || undefined };
  }
  if (SWARM_TOOL_KEYS.has(toolKey)) {
    const swarm = swarmToolTitle(toolKey, args);
    return { label: withDescription(swarm.label, description), summary: swarm.summary, command: '', path: '', titleAttr: description || undefined };
  }
  if (toolKey === 'apply_patch') {
    const patch = applyPatchTitle(args);
    return { label: withDescription(patch.label, description), summary: patch.summary, command: '', path: '', titleAttr: description || undefined };
  }
  if (toolKey.startsWith('mcp__') || toolKey.startsWith('mcp_') || toolKey === 'mcp') {
    const mcp = mcpTitle(toolKey, args);
    return { label: withDescription(mcp.label, description), summary: mcp.summary, command: '', path: '', titleAttr: description || undefined };
  }

  const baseLabel = humanizeToolName(rawName) || 'Tool call';
  return {
    label: withDescription(baseLabel, description),
    summary: summarizeToolArguments(args),
    command: '',
    path,
    titleAttr: path || description || undefined,
  };
}

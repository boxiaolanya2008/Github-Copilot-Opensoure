import type { ComponentType, ReactNode } from 'react';
import type { ConversationMessage, ToolCardProps } from './types';
import { ViewTool } from './ViewTool';
import { ReadFileTool } from './ReadFileTool';
import { WriteFileTool } from './WriteFileTool';
import { EditFileTool } from './EditFileTool';
import { DeleteFileTool } from './DeleteFileTool';
import { BashTool } from './BashTool';
import { SearchTool } from './SearchTools';
import { WebTool } from './WebTools';
import { McpToolCard } from './McpToolCard';
import { DiffToolCard } from './DiffToolCard';
import { FileChangesTool } from './FileChangesTool';
import { PlanToolCard } from './PlanToolCard';
import { ToolApprovalCard } from './ToolApprovalCard';
import { QuestionToolCard } from './QuestionToolCard';
import { McpElicitationDialog } from './McpElicitationDialog';

const ElicitationCard = McpElicitationDialog as unknown as ComponentType<ToolCardProps>;

type ToolCardComponent = ComponentType<ToolCardProps>;

const TOOL_CARD_ALIASES: Record<string, ToolCardComponent> = {
  read: ViewTool,
  view: ViewTool,
  read_file: ViewTool,
  view_file: ViewTool,
  open_file: ViewTool,
  cat: ViewTool,
  inspect: ViewTool,
  list_dir: ViewTool,
  list_files: ViewTool,
  ls: ViewTool,
  list: ViewTool,
  get_file: ReadFileTool,
  read_file_content: ReadFileTool,
  get_file_contents: ReadFileTool,
  write: WriteFileTool,
  create: WriteFileTool,
  write_file: WriteFileTool,
  create_file: WriteFileTool,
  write_to_file: WriteFileTool,
  save_file: WriteFileTool,
  new_file: WriteFileTool,
  edit: EditFileTool,
  replace: EditFileTool,
  edit_file: EditFileTool,
  replace_file: EditFileTool,
  replace_string: EditFileTool,
  replace_string_in_file: EditFileTool,
  str_replace: EditFileTool,
  str_replace_editor: EditFileTool,
  insert_edit_into_file: EditFileTool,
  update_file: EditFileTool,
  delete: DeleteFileTool,
  delete_file: DeleteFileTool,
  remove_file: DeleteFileTool,
  remove: DeleteFileTool,
  rm: DeleteFileTool,
  unlink: DeleteFileTool,
  bash: BashTool,
  shell: BashTool,
  terminal: BashTool,
  command: BashTool,
  run_command: BashTool,
  run_in_terminal: BashTool,
  execute: BashTool,
  execute_command: BashTool,
  powershell: BashTool,
  cmd: BashTool,
  run_shell: BashTool,
  grep: SearchTool,
  glob: SearchTool,
  search: SearchTool,
  search_files: SearchTool,
  find: SearchTool,
  find_files: SearchTool,
  ripgrep: SearchTool,
  file_search: SearchTool,
  text_search: SearchTool,
  code_search: SearchTool,
  grep_search: SearchTool,
  web_fetch: WebTool,
  web_search: WebTool,
  fetch_url: WebTool,
  fetch_webpage: WebTool,
  web: WebTool,
  search_web: WebTool,
  apply_patch: DiffToolCard,
  patch: DiffToolCard,
  view_diff: DiffToolCard,
  diff: DiffToolCard,
  git_diff: DiffToolCard,
  show_diff: DiffToolCard,
  file_diff: DiffToolCard,
  file_changes: FileChangesTool,
  list_changes: FileChangesTool,
  list_file_changes: FileChangesTool,
  get_changed_files: FileChangesTool,
  changed_files: FileChangesTool,
  changes: FileChangesTool,
  update_plan: PlanToolCard,
  plan: PlanToolCard,
  todo: PlanToolCard,
  todo_write: PlanToolCard,
  write_todos: PlanToolCard,
  update_todos: PlanToolCard,
  manage_todo_list: PlanToolCard,
  task_plan: PlanToolCard,
  approval: ToolApprovalCard,
  permission: ToolApprovalCard,
  request_approval: ToolApprovalCard,
  tool_approval: ToolApprovalCard,
  approve: ToolApprovalCard,
  confirm: ToolApprovalCard,
  ask_permission: ToolApprovalCard,
  ask_user: QuestionToolCard,
  question: QuestionToolCard,
  ask_question: QuestionToolCard,
  user_input: QuestionToolCard,
  request_user_input: QuestionToolCard,
  mcp: McpToolCard,
  mcp_tool: McpToolCard,
  mcp_call: McpToolCard,
  elicitation: ElicitationCard,
  mcp_elicitation: ElicitationCard,
  elicit: ElicitationCard,
};

const KIND_CARD_ROUTES: Record<string, ToolCardComponent> = {
  approval: ToolApprovalCard,
  tool_approval: ToolApprovalCard,
  permission: ToolApprovalCard,
  tool_permission: ToolApprovalCard,
  approval_request: ToolApprovalCard,
  permission_request: ToolApprovalCard,
  elicitation: ElicitationCard,
  mcp_elicitation: ElicitationCard,
  elicitation_request: ElicitationCard,
  question: QuestionToolCard,
  ask_user: QuestionToolCard,
  user_question: QuestionToolCard,
  question_request: QuestionToolCard,
};

function normalizedKey(key: string): string {
  return key.trim().toLowerCase().replace(/\s+/g, '_').replace(/-/g, '_');
}

function resolveToolName(message: ConversationMessage): { key: string; mcpPrefixed: boolean } {
  const raw = normalizedKey(message.toolName ?? '');
  if (raw.startsWith('mcp__')) return { key: raw.slice('mcp__'.length), mcpPrefixed: raw.length > 'mcp__'.length };
  return { key: raw, mcpPrefixed: false };
}

export function resolveToolCard(message: ConversationMessage): ToolCardComponent | null {
  const kind = normalizedKey(message.kind ?? '');
  if (kind && KIND_CARD_ROUTES[kind]) return KIND_CARD_ROUTES[kind];

  const { key, mcpPrefixed } = resolveToolName(message);
  if (!key) return null;

  const direct = TOOL_CARD_ALIASES[key];
  if (direct) return direct;

  if (key.includes('__')) {
    const tail = key.slice(key.lastIndexOf('__') + 2);
    if (tail && TOOL_CARD_ALIASES[tail]) return TOOL_CARD_ALIASES[tail];
  }

  const dotIndex = key.lastIndexOf('.');
  if (dotIndex !== -1) {
    const tail = key.slice(dotIndex + 1);
    if (tail && TOOL_CARD_ALIASES[tail]) return TOOL_CARD_ALIASES[tail];
  }

  if (mcpPrefixed || key === 'mcp' || key.startsWith('mcp_')) return McpToolCard;

  return null;
}

export function renderRegisteredTool(message: ConversationMessage): ReactNode | null {
  let Card: ToolCardComponent | null = null;
  try {
    Card = resolveToolCard(message);
  } catch {
    return null;
  }
  if (!Card) return null;
  return <Card message={message} />;
}

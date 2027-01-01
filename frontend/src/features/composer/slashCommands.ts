export interface SlashCommandDefinition {
  command: string;
  label: string;
  description: string;
  surfaces: string[];
  keywords: string[];
  hidden?: boolean;
  staffOnly?: boolean;
}

// Copy and metadata extracted verbatim from the slash command registries in
// assets/useWebSocketTransport-B_zITPWP.js: `li` (session commands), `JU` (client
// commands) and `Fle`/`Ile` (MCP commands). Aliases in the original are separate
// entries (/reset, /new, /yolo, /btw, /autopilot, /models, /gist), so they are
// kept as separate rows here too. `/swarm` and `/swarm-stop` are project additions (swarm orchestration mode).
export const SLASH_COMMANDS: SlashCommandDefinition[] = [
  { command: '/review', label: 'Run code review', description: 'Review changes in the current session. ', surfaces: [], keywords: ['review', 'code review', 'self-review', 'findings'] },
  { command: '/mcp', label: 'Manage MCP servers', description: 'Manage MCP servers in this session.', surfaces: [], keywords: ['mcp', 'servers', 'tools', 'reload', 'refresh'] },
  { command: '/mcp reload', label: 'Reload MCP servers', description: 'Reconnect MCP servers in this session.', surfaces: [], keywords: ['mcp', 'servers', 'tools', 'reload', 'refresh'] },
  { command: '/issue-fix', label: 'Fix linked issue', description: 'Fix the issue linked to the current session.', surfaces: ['draft'], keywords: ['fix', 'issue', 'implement', 'solve'] },
  { command: '/pr-open', label: 'Open pull request', description: 'Opens a pull request with the current session changes. ', surfaces: [], keywords: ['pr', 'open', 'create', 'pull request'] },
  { command: '/pr-merge', label: 'Merge pull request', description: 'Merges the current pull request.', surfaces: [], keywords: ['pr', 'merge', 'pull request'] },
  { command: '/pr-request-changes', label: 'Submit review: request changes', description: 'Requests changes on the current pull request.', surfaces: [], keywords: ['review', 'request changes', 'pr review'] },
  { command: '/pr-approve', label: 'Submit review: approve', description: 'Approves the current pull request.', surfaces: [], keywords: ['review', 'approve', 'pr review'] },
  { command: '/pr-review-comment', label: 'Submit review: comment', description: 'Submits a comment-only pull request review.', surfaces: [], keywords: ['review', 'comment', 'pr review'] },
  { command: '/pr-fix-checks', label: 'Fix failing checks', description: 'Runs a prompt to fix failing pull request checks.', surfaces: [], keywords: ['checks', 'fix', 'ci', 'pr'] },
  { command: '/pr-resolve-comment', label: 'Resolve review comment', description: 'Runs a prompt to address one pull request comment by URL or anchor.', surfaces: [], keywords: ['comment', 'resolve', 'review', 'pr'], hidden: true },
  { command: '/pr-resolve-comments', label: 'Resolve review comments', description: 'Runs a prompt to resolve any unresolved pull request review comments.', surfaces: [], keywords: ['comments', 'resolve', 'review', 'pr'] },
  { command: '/rubber-duck', label: 'Get an independent critique', description: 'Dispatch the rubber-duck sub-agent for an independent critique of the current approach, plan, or recent work.', surfaces: ['workspace', 'chat', 'home', 'draft'], keywords: ['rubber', 'duck', 'critique', 'review', 'feedback', 'sanity', 'check'] },
  { command: '/security-review', label: 'Run security review', description: 'Review the current diffs for security issues.', surfaces: ['workspace'], keywords: ['security', 'review', 'audit', 'vulnerability'] },
  { command: '/blame', label: 'Blame', description: 'Explain the history behind code — who changed it, when, and why.', surfaces: ['workspace'], keywords: ['blame', 'history', 'authorship', 'git', 'who', 'changed', 'why'], staffOnly: true },
  { command: '/clear', label: 'Clear session', description: 'Clears the current transcript and starts fresh in this session.', surfaces: [], keywords: ['clear', 'reset', 'session', 'transcript', 'history'] },
  { command: '/reset', label: 'Reset session', description: 'Alias for /clear. Starts a fresh session here.', surfaces: [], keywords: ['reset', 'clear', 'session', 'transcript', 'history'] },
  { command: '/new', label: 'New session', description: 'Alias for /clear. Starts a fresh session here.', surfaces: [], keywords: ['new', 'clear', 'fresh', 'session', 'transcript', 'history'] },
  { command: '/rename', label: 'Rename', description: 'Renames the current chat or session.', surfaces: [], keywords: ['rename', 'session', 'chat', 'title', 'name'] },
  { command: '/fork', label: 'Fork session', description: 'Forks the current session at the latest turn, then optionally sends a follow-up prompt.', surfaces: [], keywords: ['fork', 'session', 'chat', 'branch', 'workflow'] },
  { command: '/merge-to-parent', label: 'Merge to parent', description: "Starts a merge of this fork's changes back into its parent session.", surfaces: [], keywords: ['merge', 'fork', 'parent', 'merge back', 'session'] },
  { command: '/restart-session', label: 'Restart session', description: 'Restarts the current session and preserves its history.', surfaces: ['chat'], keywords: ['restart', 'session', 'refresh', 'recover'] },
  { command: '/collect-debug-logs', label: 'Collect debug logs', description: 'Creates a session debug log archive, or uploads one as a secret GitHub gist.', surfaces: [], keywords: ['debug', 'logs', 'archive', 'gist', 'support'] },
  { command: '/debug', label: 'Copy debug log', description: 'Copies the current session debug log JSON to your clipboard.', surfaces: [], keywords: ['debug', 'log', 'copy'] },
  { command: '/export-gist', label: 'Share as secret gist', description: 'Shares the session transcript as a secret GitHub gist and copies the link.', surfaces: [], keywords: ['export', 'gist', 'share', 'transcript', 'secret'] },
  { command: '/terminal', label: 'Open terminal', description: 'Opens a new terminal in the right panel. Optionally runs a provided command.', surfaces: [], keywords: ['terminal', 'shell', 'tab'] },
  { command: '/gists', label: 'Gists', description: 'Opens your GitHub gists in the right panel. Add a request to have the agent find, open, create, or edit gists.', surfaces: [], keywords: ['gist', 'gists', 'snippet', 'paste'] },
  { command: '/gist', label: 'Gists', description: 'Opens your GitHub gists in the right panel. Add a request to have the agent find, open, create, or edit gists.', surfaces: [], keywords: ['gist', 'gists', 'snippet', 'paste'], hidden: true },
  { command: '/inbox', label: 'Inbox', description: 'Gather data and render an interactive inbox widget.', surfaces: ['draft'], keywords: ['report', 'summary', 'analysis', 'overview', 'inbox'] },
  { command: '/create-issue-artifact', label: 'Create issue artifact', description: 'Create and attach an artifact to the linked issue.', surfaces: ['draft'], keywords: ['artifact', 'issue artifact', 'create', 'attachment'] },
  { command: '/update-issue-artifact', label: 'Update issue artifact', description: 'Update an artifact previously attached to the linked issue.', surfaces: ['draft'], keywords: ['artifact', 'issue artifact', 'update', 'edit', 'revise'] },
  { command: '/delete-issue-artifact', label: 'Delete issue artifact', description: 'Remove an artifact previously attached to the linked issue.', surfaces: ['draft'], keywords: ['artifact', 'issue artifact', 'delete', 'remove', 'detach'] },
  { command: '/remote', label: 'Enable remote control', description: 'Enable remote control for this session. Use /remote off to disable.', surfaces: [], keywords: ['remote', 'control', 'qr'] },
  { command: '/permissions', label: 'Switch between permission modes', description: 'Set or show the permission mode.', surfaces: ['draft'], keywords: ['permissions', 'approve', 'assisted', 'allow', 'tools', 'yolo'] },
  { command: '/allow-all-tools', label: 'Set automatic approvals', description: 'Enable, disable, or show automatic approval mode.', surfaces: ['draft'], keywords: ['allow', 'approve', 'auto', 'tools', 'yolo', 'permissions'] },
  { command: '/yolo', label: 'Set automatic approvals', description: 'Alias for /allow-all-tools.', surfaces: ['draft'], keywords: ['yolo', 'allow', 'approve', 'auto', 'tools'] },
  { command: '/reset-allowed-tools', label: 'Reset tool approvals', description: 'Turn off auto-approve and clear session-scoped tool approvals so the permission dialog returns.', surfaces: ['draft'], keywords: ['reset', 'clear', 'approvals', 'permissions', 'tools'] },
  { command: '/skills', label: 'Manage skills', description: 'Manage skills for enhanced capabilities.', surfaces: [], keywords: ['skills', 'reload', 'refresh'] },
  { command: '/ask', label: 'Ask a side question', description: 'Ask the model without adding the question or answer to this session.', surfaces: ['workspace', 'chat'], keywords: ['ask', 'question', 'side', 'parallel', 'btw'] },
  { command: '/btw', label: 'Ask a side question', description: 'Alias for /ask. Ask the model without adding the question or answer to this session.', surfaces: ['workspace', 'chat'], keywords: ['btw', 'ask', 'question', 'side', 'parallel'] },
  { command: '/side', label: 'Start a Side chat', description: 'Open a new Side chat, optionally sending a message immediately.', surfaces: ['workspace', 'chat'], keywords: ['side', 'chat', 'question', 'parallel'] },
  { command: '/computer', label: 'Computer Use', description: 'Show or toggle Computer Use.', surfaces: ['workspace', 'chat', 'home', 'draft'], keywords: ['computer', 'computer use', 'browser', 'desktop'] },
  { command: '/memory', label: 'Memory', description: 'Show or toggle agent memory for new and resumed local sessions.', surfaces: ['workspace', 'chat', 'home', 'draft'], keywords: ['memory', 'remember', 'preferences'] },
  { command: '/compact', label: 'Compact conversation', description: 'Summarize older context to reduce token pressure.', surfaces: ['workspace', 'chat', 'draft'], keywords: ['compact', 'context', 'tokens', 'summarize'] },
  { command: '/goal', label: 'Set autopilot goal', description: 'Set a persistent objective for autopilot to work towards.', surfaces: ['workspace', 'chat', 'home', 'draft'], keywords: ['goal', 'objective', 'autopilot'] },
  { command: '/autopilot', label: 'Set autopilot goal', description: 'Alias for /goal. Set a persistent objective for autopilot to work towards.', surfaces: ['workspace', 'chat', 'home', 'draft'], keywords: ['goal', 'objective', 'autopilot'] },
  { command: '/fleet', label: 'Deploy Fleet', description: 'Deploy multiple agents to work in parallel. Accepts a message after the command.', surfaces: ['workspace', 'chat', 'home', 'draft'], keywords: ['fleet', 'parallel', 'agents', 'delegate'] },
  { command: '/swarm', label: 'Start swarm', description: 'Start orchestration mode with multiple sub-agents. Accepts a message after the command.', surfaces: ['workspace', 'chat', 'home', 'draft'], keywords: ['swarm', 'orchestrate', 'parallel', 'subagent', 'agents', 'fleet', 'delegate'] },
  { command: '/swarm-stop', label: 'Stop swarm', description: 'Stop and abort the active swarm and all of its sub-agents.', surfaces: ['workspace', 'chat', 'home', 'draft'], keywords: ['swarm', 'stop', 'abort', 'cancel', 'subagent', 'agents'] },
  { command: '/init', label: 'Initialize instructions', description: 'Initialize Copilot instructions for this repository.', surfaces: ['workspace', 'draft'], keywords: ['init', 'initialize', 'instructions', 'copilot-instructions'] },
  { command: '/chronicle', label: 'Chronicle', description: 'View session history and activity chronicle.', surfaces: ['workspace', 'chat', 'home', 'draft'], keywords: ['chronicle', 'history', 'activity', 'log'] },
  { command: '/chronicle standup', label: 'Chronicle standup', description: 'Get a report on your work from the last day.', surfaces: ['workspace', 'chat', 'home', 'draft'], keywords: ['chronicle', 'standup', 'summary', 'daily'] },
  { command: '/chronicle search', label: 'Chronicle search', description: 'Search all session content by keyword or topic.', surfaces: ['workspace', 'chat', 'home', 'draft'], keywords: ['chronicle', 'search', 'find', 'history'] },
  { command: '/chronicle tips', label: 'Chronicle tips', description: 'Get personalized tips based on usage patterns.', surfaces: ['workspace', 'chat', 'home', 'draft'], keywords: ['chronicle', 'tips', 'suggestions', 'help'] },
  { command: '/chronicle cost-tips', label: 'Chronicle cost tips', description: 'Get personalized tips to reduce token usage and cost.', surfaces: ['workspace', 'chat', 'home', 'draft'], keywords: ['chronicle', 'cost', 'tips', 'tokens', 'optimize'] },
  { command: '/chronicle improve', label: 'Chronicle improve', description: 'Suggest improvements to copilot-instructions.md.', surfaces: ['workspace', 'chat', 'home', 'draft'], keywords: ['chronicle', 'improve', 'workflow', 'better'] },
  { command: '/chronicle reindex', label: 'Chronicle reindex', description: 'Rebuild the Chronicle session index.', surfaces: ['workspace', 'chat', 'home', 'draft'], keywords: ['chronicle', 'reindex', 'index', 'history'] },
  { command: '/interactive', label: 'Switch to Interactive mode', description: 'Step-by-step collaboration. Accepts a message after the command.', surfaces: [], keywords: ['mode', 'interactive', 'chat'] },
  { command: '/plan', label: 'Switch to Plan mode', description: 'Plan first, execute when ready. Accepts a message after the command.', surfaces: [], keywords: ['mode', 'plan'] },
  { command: '/attach-files', label: 'Add files...', description: 'Open file picker to attach files to this message', surfaces: [], keywords: ['attach', 'file', 'add', 'upload'] },
  { command: '/attach-folder', label: 'Add folder...', description: 'Open folder picker to attach a folder to this message', surfaces: [], keywords: ['attach', 'folder', 'directory', 'add'] },
  { command: '/research', label: 'Run deep research', description: 'Investigate a topic deeply and save a cited markdown report.', surfaces: [], keywords: ['research', 'investigate', 'report', 'analysis', 'deep dive'] },
  { command: '/spar', label: 'Pressure-test an idea', description: 'Adversarial reasoning with opposing perspectives and synthesis.', surfaces: [], keywords: ['spar', 'debate', 'adversarial', 'pressure', 'test', 'perspectives', 'devil', 'advocate'] },
  { command: '/orchestrate', label: 'Orchestrate sessions & repos', description: 'Coordinate work across sessions and repos — multi-repo changes, cross-repo research, stacked PRs, or parallel workstreams. Accepts a message after the command.', surfaces: [], keywords: ['orchestrate', 'multi', 'repo', 'session', 'sessions', 'parallel', 'stacked', 'stack', 'coordinate', 'delegate', 'cross-repo'] },
  { command: '/spawn', label: 'Spawn a child session', description: 'Spin up one nested child session for a focused task — e.g. research or a fix in another repo. Accepts a message after the command.', surfaces: [], keywords: ['spawn', 'session', 'child', 'subsession', 'delegate', 'background', 'offload', 'create'] },
  { command: '/pr-stack', label: 'Stack dependent PRs', description: 'Build a stack of small, dependent PRs — one session per layer, each reviewed natively, then linked as a GitHub Stack. Accepts a message after the command.', surfaces: [], keywords: ['pr-stack', 'stack', 'stacked', 'dependent', 'layer', 'layers', 'split', 'rebase', 'restack', 'gh-stack', 'pr'] },
  { command: '/context', label: 'Show context usage', description: "Display the current session's context window usage information.", surfaces: [], keywords: ['context', 'usage', 'tokens', 'window'] },
  { command: '/usage', label: 'Show usage and limits', description: "Open your plan's usage and rate limits.", surfaces: [], keywords: ['usage', 'tokens', 'spend', 'credits', 'plan', 'limits'] },
  { command: '/settings', label: 'Open settings', description: 'Open the app settings.', surfaces: [], keywords: ['settings', 'preferences', 'configure'] },
  { command: '/model', label: 'Select model', description: 'Open the model picker, or select by model name or ID.', surfaces: [], keywords: ['model', 'models', 'picker', 'select', 'change'] },
  { command: '/models', label: 'Select model', description: 'Alias for /model. Open the model picker, or select by model name or ID.', surfaces: [], keywords: ['models', 'model', 'picker', 'select', 'change'] },
  { command: '/agent', label: 'Select an agent', description: 'Choose a custom agent for this session.', surfaces: [], keywords: ['agent', 'custom', 'persona'] },
  { command: '/sandbox', label: 'Set the local sandbox', description: 'Show sandbox status, or turn it on or off for this running local session, subject to managed policy. Saved defaults are unchanged.', surfaces: [], keywords: ['sandbox', 'sandboxed', 'unsandboxed', 'isolate', 'confine', 'restrict', 'permissions', 'filesystem'] },
];

// Normalizes composer surfaces (`cloud-workspace` / `folder-workspace` are the
// reconstructed names for the original `workspace` surface).
function normalizeSurface(surface: string): string {
  return surface === 'cloud-workspace' || surface === 'folder-workspace' ? 'workspace' : surface;
}

function isSubsequence(needle: string, haystack: string): boolean {
  let index = 0;
  for (const char of haystack) {
    if (char === needle[index]) index += 1;
    if (index === needle.length) return true;
  }
  return needle.length === 0;
}

function commandMatchRank(core: string, needle: string): number | null {
  if (core.startsWith(needle)) return 0;
  if (core.includes(needle)) return 1;
  if (isSubsequence(needle, core)) return 2;
  return null;
}

// Mirrors the original `lue` filter: hide `hidden`/`staffOnly` entries, fuzzy match
// the command without its leading slash first, then fall back to case-insensitive
// substring matches on label / description / keywords, and keep registry order on ties.
export function filterSlashCommands(query: string, surface?: string): SlashCommandDefinition[] {
  const targetSurface = surface ? normalizeSurface(surface) : undefined;
  const visible = SLASH_COMMANDS.filter((entry) => {
    if (entry.hidden || entry.staffOnly) return false;
    if (targetSurface && entry.surfaces.length > 0 && !entry.surfaces.includes(targetSurface)) return false;
    return true;
  });

  const needle = query.trim().toLowerCase().replace(/^\//, '');
  if (!needle) return visible;

  const primary = visible
    .map((entry, order) => ({ entry, order, rank: commandMatchRank(entry.command.slice(1).toLowerCase(), needle) }))
    .filter((item): item is { entry: SlashCommandDefinition; order: number; rank: number } => item.rank !== null)
    .sort((left, right) => {
      if (left.rank !== right.rank) return left.rank - right.rank;
      const lengthDelta = left.entry.command.length - right.entry.command.length;
      if (lengthDelta !== 0) return lengthDelta;
      return left.order - right.order;
    });

  const matched = new Set(primary.map((item) => item.entry.command));
  const secondary = visible.filter((entry) => {
    if (matched.has(entry.command)) return false;
    return (
      entry.label.toLowerCase().includes(needle) ||
      entry.description.toLowerCase().includes(needle) ||
      entry.keywords.join(' ').toLowerCase().includes(needle)
    );
  });

  return [...primary.map((item) => item.entry), ...secondary];
}

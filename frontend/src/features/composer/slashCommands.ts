export interface SlashCommandDefinition {
  command: string;
  label: string;
  description: string;
  surfaces: string[];
}

// Copy and command metadata extracted from the slash command registry in
// assets/useWebSocketTransport-B_zITPWP.js. `surfaces` is kept when the original entry restricts it.
export const SLASH_COMMANDS: SlashCommandDefinition[] = [
  { command: '/review', label: 'Run code review', description: 'Review changes in the current session.', surfaces: [] },
  { command: '/mcp', label: 'Manage MCP servers', description: 'Manage MCP servers in this session.', surfaces: [] },
  { command: '/issue-fix', label: 'Fix linked issue', description: 'Fix the issue linked to the current session.', surfaces: ['draft'] },
  { command: '/pr-open', label: 'Open pull request', description: 'Opens a pull request with the current session changes.', surfaces: [] },
  { command: '/pr-merge', label: 'Merge pull request', description: 'Merges the current pull request.', surfaces: [] },
  { command: '/pr-request-changes', label: 'Submit review: request changes', description: 'Requests changes on the current pull request.', surfaces: [] },
  { command: '/pr-approve', label: 'Submit review: approve', description: 'Approves the current pull request.', surfaces: [] },
  { command: '/pr-review-comment', label: 'Submit review: comment', description: 'Submits a comment-only pull request review.', surfaces: [] },
  { command: '/rubber-duck', label: 'Get an independent critique', description: 'Dispatch the rubber-duck sub-agent for an independent critique of the current approach, plan, or recent work.', surfaces: ['workspace', 'chat', 'home', 'draft'] },
  { command: '/security-review', label: 'Run security review', description: 'Review the current diffs for security issues.', surfaces: ['workspace'] },
  { command: '/blame', label: 'Blame', description: 'Explain the history behind code — who changed it, when, and why.', surfaces: ['workspace'] },
  { command: '/clear', label: 'Clear session', description: 'Clears the current transcript and starts fresh in this session.', surfaces: [] },
  { command: '/reset', label: 'Reset session', description: 'Alias for /clear. Starts a fresh session here.', surfaces: [] },
  { command: '/new', label: 'New session', description: 'Alias for /clear. Starts a fresh session here.', surfaces: [] },
  { command: '/rename', label: 'Rename', description: 'Renames the current chat or session.', surfaces: [] },
  { command: '/fork', label: 'Fork session', description: 'Forks the current session at the latest turn, then optionally sends a follow-up prompt.', surfaces: [] },
  { command: '/merge-to-parent', label: 'Merge to parent', description: "Starts a merge of this fork's changes back into its parent session.", surfaces: [] },
  { command: '/restart-session', label: 'Restart session', description: 'Restarts the current session and preserves its history.', surfaces: ['chat'] },
  { command: '/collect-debug-logs', label: 'Collect debug logs', description: 'Creates a session debug log archive, or uploads one as a secret GitHub gist.', surfaces: [] },
  { command: '/debug', label: 'Copy debug log', description: 'Copies the current session debug log JSON to your clipboard.', surfaces: [] },
  { command: '/export-gist', label: 'Share as secret gist', description: 'Shares the session transcript as a secret GitHub gist and copies the link.', surfaces: [] },
  { command: '/terminal', label: 'Open terminal', description: 'Opens a new terminal in the right panel. Optionally runs a provided command.', surfaces: [] },
  { command: '/gists', label: 'Gists', description: 'Opens your GitHub gists in the right panel. Add a request to have the agent find, open, create, or edit gists.', surfaces: [] },
  { command: '/gist', label: 'Gists', description: 'Opens your GitHub gists in the right panel. Add a request to have the agent find, open, create, or edit gists.', surfaces: [] },
  { command: '/inbox', label: 'Inbox', description: 'Gather data and render an interactive inbox widget.', surfaces: ['draft'] },
  { command: '/create-issue-artifact', label: 'Create issue artifact', description: 'Create and attach an artifact to the linked issue.', surfaces: ['draft'] },
  { command: '/update-issue-artifact', label: 'Update issue artifact', description: 'Update an artifact previously attached to the linked issue.', surfaces: ['draft'] },
  { command: '/delete-issue-artifact', label: 'Delete issue artifact', description: 'Remove an artifact previously attached to the linked issue.', surfaces: ['draft'] },
  { command: '/remote', label: 'Enable remote control', description: 'Enable remote control for this session. Use /remote off to disable.', surfaces: [] },
  { command: '/permissions', label: 'Switch between permission modes', description: 'Set or show the permission mode.', surfaces: ['draft'] },
  { command: '/allow-all-tools', label: 'Set automatic approvals', description: 'Enable, disable, or show automatic approval mode.', surfaces: ['draft'] },
  { command: '/yolo', label: 'Set automatic approvals', description: 'Alias for /allow-all-tools.', surfaces: ['draft'] },
  { command: '/reset-allowed-tools', label: 'Reset tool approvals', description: 'Turn off auto-approve and clear session-scoped tool approvals so the permission dialog returns.', surfaces: ['draft'] },
  { command: '/skills', label: 'Manage skills', description: 'Manage skills for enhanced capabilities.', surfaces: [] },
  { command: '/ask', label: 'Ask a side question', description: 'Ask the model without adding the question or answer to this session.', surfaces: ['workspace', 'chat'] },
  { command: '/btw', label: 'Ask a side question', description: 'Alias for /ask. Ask the model without adding the question or answer to this session.', surfaces: ['workspace', 'chat'] },
  { command: '/side', label: 'Start a Side chat', description: 'Open a new Side chat, optionally sending a message immediately.', surfaces: ['workspace', 'chat'] },
  { command: '/computer', label: 'Computer Use', description: 'Show or toggle Computer Use.', surfaces: ['workspace', 'chat', 'home', 'draft'] },
  { command: '/memory', label: 'Memory', description: 'Show or toggle agent memory for new and resumed local sessions.', surfaces: ['workspace', 'chat', 'home', 'draft'] },
  { command: '/compact', label: 'Compact conversation', description: 'Summarize older context to reduce token pressure.', surfaces: ['workspace', 'chat', 'draft'] },
  { command: '/fleet', label: 'Deploy Fleet', description: 'Deploy multiple agents to work in parallel. Accepts a message after the command.', surfaces: ['workspace', 'chat', 'home', 'draft'] },
  { command: '/init', label: 'Initialize instructions', description: 'Initialize Copilot instructions for this repository.', surfaces: ['workspace', 'draft'] },
  { command: '/chronicle', label: 'Chronicle', description: 'View session history and activity chronicle.', surfaces: ['workspace', 'chat', 'home', 'draft'] },
  { command: '/interactive', label: 'Switch to Interactive mode', description: 'Step-by-step collaboration. Accepts a message after the command.', surfaces: [] },
  { command: '/plan', label: 'Switch to Plan mode', description: 'Plan first, execute when ready. Accepts a message after the command.', surfaces: [] },
  { command: '/attach-files', label: 'Add files...', description: 'Open file picker to attach files to this message', surfaces: [] },
  { command: '/attach-folder', label: 'Add folder...', description: 'Open file picker to attach a folder to this message', surfaces: [] },
  { command: '/research', label: 'Run deep research', description: 'Investigate a topic deeply and save a cited markdown report.', surfaces: [] },
  { command: '/spar', label: 'Pressure-test an idea', description: 'Adversarial reasoning with opposing perspectives and synthesis.', surfaces: [] },
  { command: '/orchestrate', label: 'Orchestrate sessions & repos', description: 'Coordinate work across sessions and repos — multi-repo changes, cross-repo research, stacked PRs, or parallel workstreams. Accepts a message after the command.', surfaces: [] },
  { command: '/spawn', label: 'Spawn a child session', description: 'Spin up one nested child session for a focused task — e.g. research or a fix in another repo. Accepts a message after the command.', surfaces: [] },
  { command: '/pr-stack', label: 'Stack dependent PRs', description: 'Build a stack of small, dependent PRs — one session per layer, each reviewed natively, then linked as a GitHub Stack. Accepts a message after the command.', surfaces: [] },
  { command: '/context', label: 'Show context usage', description: "Display the current session's context window usage information.", surfaces: [] },
  { command: '/usage', label: 'Show usage and limits', description: "Open your plan's usage and rate limits.", surfaces: [] },
  { command: '/settings', label: 'Open settings', description: 'Open the app settings.', surfaces: [] },
  { command: '/model', label: 'Select model', description: 'Open the model picker, or select by model name or ID.', surfaces: [] },
  { command: '/models', label: 'Select model', description: 'Alias for /model. Open the model picker, or select by model name or ID.', surfaces: [] },
  { command: '/agent', label: 'Select an agent', description: 'Choose a custom agent for this session.', surfaces: [] },
  { command: '/sandbox', label: 'Set the local sandbox', description: 'Show sandbox status, or turn it on or off for this running local session, subject to managed policy. Saved defaults are unchanged.', surfaces: [] },
];

export function filterSlashCommands(query: string, surface?: string): SlashCommandDefinition[] {
  const needle = query.trim().toLowerCase();
  return SLASH_COMMANDS.filter((entry) => {
    if (surface === 'home' && entry.surfaces.length > 0 && !entry.surfaces.includes('home')) return false;
    if (!needle) return true;
    return entry.command.toLowerCase().includes(needle) || entry.label.toLowerCase().includes(needle);
  });
}

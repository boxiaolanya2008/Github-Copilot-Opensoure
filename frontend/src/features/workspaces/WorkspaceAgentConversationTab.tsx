import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  workspaceTabKindGlyph,
  type Workspace,
  type WorkspaceTab,
} from '@shared/domain/workspaces';
import { uid } from '@/lib/utils';

interface ConversationEntry {
  id: string;
  author: 'you' | 'copilot';
  text: string;
}

export interface WorkspaceAgentConversationTabProps {
  workspace: Workspace;
  tab: WorkspaceTab;
  compact?: boolean;
}

export function WorkspaceAgentConversationTab({ workspace, tab, compact = false }: WorkspaceAgentConversationTabProps) {
  const [entries, setEntries] = useState<ConversationEntry[]>([]);
  const [draft, setDraft] = useState('');
  const logRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setEntries([]);
    setDraft('');
  }, [tab.id]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [entries]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const reply =
      tab.kind === 'agent'
        ? `Agent view for ${workspace.name} is ready. Attach a session to run tools, inspect changes, and open pull requests from this tab.`
        : `I'm ready in ${workspace.name} on branch ${workspace.branch}. This workspace preview is not connected to a session yet; attach a session to run tools and edit files.`;
    setEntries((previous) => [
      ...previous,
      { id: uid('msg'), author: 'you', text },
      { id: uid('msg'), author: 'copilot', text: reply },
    ]);
    setDraft('');
  };

  return (
    <section className={`ws-agent-tab${compact ? ' is-compact' : ''}`} aria-label={tab.title ?? tab.label}>
      <header className="ws-agent-head">
        <span className="ws-agent-glyph" aria-hidden="true">
          {workspaceTabKindGlyph(tab.kind)}
        </span>
        <div className="ws-agent-head-text">
          <h4>{tab.title ?? tab.label}</h4>
          <p className="ws-muted">
            {workspace.name} · <code>{workspace.branch}</code>
          </p>
        </div>
        {tab.sessionId ? <span className="ui-badge">{tab.sessionId}</span> : null}
      </header>

      <div className="ws-agent-log" role="log" aria-live="polite" ref={logRef}>
        {entries.length === 0 ? (
          <div className="ws-empty-panel ws-agent-empty">
            <div className="ws-empty-glyph" aria-hidden="true">
              {workspaceTabKindGlyph(tab.kind)}
            </div>
            <h4>Start prompting in this session to create the worktree</h4>
            <p>
              Ask Copilot to explain the repository, plan a change, or run a task in <strong>{workspace.name}</strong>.
            </p>
          </div>
        ) : (
          entries.map((entry) => (
            <article key={entry.id} className={`ws-agent-message is-${entry.author}`}>
              <div className="ws-agent-author">{entry.author === 'you' ? 'You' : 'Copilot'}</div>
              <p className="ws-agent-text">{entry.text}</p>
            </article>
          ))
        )}
      </div>

      <form className="ws-agent-composer" onSubmit={handleSubmit}>
        <textarea
          className="ui-textarea ws-agent-input"
          rows={2}
          value={draft}
          placeholder="Ask Copilot to work in this workspace…"
          aria-label="Message Copilot"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <button type="submit" className="ui-btn ui-btn--primary ui-btn--sm" disabled={draft.trim().length === 0}>
          Send
        </button>
      </form>
    </section>
  );
}

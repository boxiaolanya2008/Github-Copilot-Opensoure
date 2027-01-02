import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SwarmPanel } from '../frontend/src/features/swarm/SwarmPanel';
import { SwarmAgentList, buildSwarmAgentTree, type SwarmAgentItem } from '../frontend/src/features/swarm/SwarmAgentList';
import { SwarmAgentStrip } from '../frontend/src/features/swarm/SwarmAgentStrip';
import { SwarmAgentChat, type SwarmChatMessage } from '../frontend/src/features/swarm/SwarmAgentChat';

const ROOT = path.resolve(__dirname, '..');
const ORIGINAL_CSS_DIR = path.join(ROOT, 'frontend/src/styles/original');

const originalCss = fs
  .readdirSync(ORIGINAL_CSS_DIR)
  .filter((name) => name.endsWith('.css'))
  .sort()
  .map((name) => fs.readFileSync(path.join(ORIGINAL_CSS_DIR, name), 'utf8'))
  .join('\n')
  .replace(/\/\*[\s\S]*?\*\//g, '');

const ESCAPE_CHARS = new Set(['!', '"', '#', '$', '%', '&', "'", '(', ')', '*', '+', ',', '.', '/', ':', ';', '<', '=', '>', '?', '@', '[', '\\', ']', '^', '`', '{', '|', '}', '~']);

function escapeClassToken(token: string): string {
  let out = '';
  for (const ch of token) out += ESCAPE_CHARS.has(ch) ? `\\${ch}` : ch;
  return out;
}

function hasOriginalClass(token: string): boolean {
  const needle = `.${escapeClassToken(token)}`;
  let from = 0;
  for (;;) {
    const index = originalCss.indexOf(needle, from);
    if (index < 0) return false;
    const after = originalCss[index + needle.length];
    if (!after || !/[A-Za-z0-9_-]/.test(after)) return true;
    from = index + 1;
  }
}

const agents: SwarmAgentItem[] = [
  { id: 'root', parentAgentId: null, name: 'Lead', role: 'Coordinator', status: 'running' },
  { id: 'child-1', parentAgentId: 'root', name: 'Researcher', role: 'Research', status: 'done' },
  { id: 'grandchild', parentAgentId: 'child-1', name: 'Scraper', role: 'Web', status: 'idle' },
  { id: 'child-2', parentAgentId: 'root', name: 'Writer', role: 'Docs', status: 'error' },
];

const messages: Record<string, SwarmChatMessage[]> = {
  'child-1': [
    { id: 'm1', fromAgentId: null, toAgentId: 'child-1', kind: 'user', content: 'Find the docs' },
    { id: 'm2', fromAgentId: 'child-1', toAgentId: null, kind: 'assistant', content: 'Found **three** pages.' },
    { id: 'm3', fromAgentId: 'root', toAgentId: 'child-1', kind: 'assistant', content: 'Great, summarise them.' },
    { id: 'm4', fromAgentId: null, toAgentId: 'child-1', kind: 'tool', content: '{"query":"docs"}' },
    { id: 'm5', fromAgentId: null, toAgentId: 'child-1', kind: 'system', content: 'Agent Scraper finished.' },
  ],
};

describe('S08 SwarmAgentList', () => {
  it('nests agents by parent depth in document order', () => {
    const tree = buildSwarmAgentTree(agents);
    expect(tree.map((node) => [node.agent.id, node.depth])).toEqual([
      ['root', 0],
      ['child-1', 1],
      ['grandchild', 2],
      ['child-2', 1],
    ]);
  });

  it('renders each agent with status badge and depth indent class', () => {
    const html = renderToStaticMarkup(
      createElement(SwarmAgentList, { agents, activeAgentId: 'child-1' }),
    );
    expect(html).toContain('data-testid="swarm-agent-list"');
    expect(html).toContain('data-testid="swarm-agent-item-root"');
    expect(html).toContain('data-testid="swarm-agent-item-child-1"');
    expect(html).toContain('data-testid="swarm-agent-item-grandchild"');
    expect(html).toContain('data-testid="swarm-agent-item-child-2"');
    expect(html).toContain('data-agent-depth="0"');
    expect(html).toContain('data-agent-depth="1"');
    expect(html).toContain('data-agent-depth="2"');
    expect(html).toContain('pl-8');
    expect(html).toContain('pl-4');
    expect(html).toContain('bg-control-transparent-selected');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('Running');
    expect(html).toContain('Done');
    expect(html).toContain('Error');
    expect(html).toContain('Idle');
    expect(html).toContain('Coordinator');
  });
});

describe('S08 SwarmAgentStrip', () => {
  it('renders a horizontal clickable strip with status dots and the active highlight', () => {
    const html = renderToStaticMarkup(
      createElement(SwarmAgentStrip, { agents, activeAgentId: 'child-1' }),
    );
    expect(html).toContain('data-testid="swarm-agent-strip"');
    expect(html).toContain('data-testid="swarm-agent-item-root"');
    expect(html).toContain('data-testid="swarm-agent-item-child-1"');
    expect(html).toContain('data-testid="swarm-agent-item-grandchild"');
    expect(html).toContain('data-testid="swarm-agent-item-child-2"');
    expect(html).toContain('data-testid="swarm-agent-status-dot-child-1"');
    expect(html).toContain('overflow-x-auto');
    expect(html).toContain('data-status="running"');
    expect(html).toContain('data-status="done"');
    expect(html).toContain('data-status="error"');
    expect(html).toContain('data-status="idle"');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('bg-control-transparent-selected');
    expect(html).toContain('bg-accent-emphasis');
    expect(html).toContain('bg-success-emphasis');
  });

  it('wires strip clicks to onSelect with the clicked agent id', () => {
    const source = fs.readFileSync(path.join(ROOT, 'frontend/src/features/swarm/SwarmAgentStrip.tsx'), 'utf8');
    expect(source).toContain('onClick={() => onSelect?.(agent.id)}');
    expect(source).toContain('data-testid={`swarm-agent-item-${agent.id}`}');
    expect(source).toContain('swarmActions.selectAgent(swarmId, agentId)');
  });
});

const SWARM_DIR = path.join(ROOT, 'frontend/src/features/swarm');
const SWARM_FILES = ['SwarmAgentList.tsx', 'SwarmAgentStrip.tsx', 'SwarmAgentChat.tsx', 'SwarmPanel.tsx'];

function classTokensOfSource(file: string): string[] {
  const source = fs.readFileSync(path.join(SWARM_DIR, file), 'utf8');
  const tokens = new Set<string>();
  for (const literal of source.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`\n]*)`/g)) {
    const text = literal[1] ?? literal[2] ?? literal[3] ?? '';
    if (!/(?:\b(?:flex|grid|text-|bg-|border|rounded|gap-|p-|m-|size-|w-|h-|pl-|pr-|min-|overflow|items-|justify-|self-|ml-|mr-|cursor-|transition-|leading-|font-|truncate|shrink-|resize-|outline-|select-|whitespace-|break-|wrap-|opacity-|italic|hidden|block|inline|relative|absolute))/.test(text)) continue;
    if (/[<>]/.test(text)) continue;
    for (const token of text.split(/\s+/).filter(Boolean)) tokens.add(token);
  }
  return [...tokens];
}

describe('S08 class hygiene', () => {
  it('uses only classes present in the original stylesheets', () => {
    const missing: Record<string, string[]> = {};
    for (const file of SWARM_FILES) {
      const tokens = classTokensOfSource(file);
      expect(tokens.length).toBeGreaterThan(5);
      missing[file] = tokens.filter((token) => !hasOriginalClass(token));
    }
    expect(missing).toEqual({ 'SwarmAgentList.tsx': [], 'SwarmAgentStrip.tsx': [], 'SwarmAgentChat.tsx': [], 'SwarmPanel.tsx': [] });
  });
});

describe('S08 SwarmAgentChat', () => {
  it('renders header, messages by relation and composer testids', () => {
    const html = renderToStaticMarkup(
      createElement(SwarmAgentChat, {
        agent: agents[1],
        agents,
        messages: messages['child-1'],
        onSendMessage: () => {},
      }),
    );
    expect(html).toContain('data-testid="swarm-agent-chat"');
    expect(html).toContain('swarm-agent-chat-subtitle');
    expect(html).not.toContain('Researcher · Research');
    expect(html.match(/data-testid="conversation-message-row"/g)?.length).toBe(5);
    expect(html).toContain('data-testid="user-message-bubble"');
    expect(html).toContain('data-role="assistant"');
    expect(html).toContain('data-testid="system-notice-row"');
    expect(html).toContain('data-testid="tool-call-row"');
    expect(html).toContain('Parent · Lead');
    expect(html).toContain('Agent Scraper finished.');
    expect(html).toContain('data-testid="swarm-agent-input"');
    expect(html).toContain('data-testid="swarm-agent-send"');
    expect(html).toContain('Found <strong>three</strong> pages.');
  });

  it('renders the back button when onBack is provided', () => {
    const withBack = renderToStaticMarkup(
      createElement(SwarmAgentChat, { agent: agents[1], agents, messages: [], onBack: () => {} }),
    );
    expect(withBack).toContain('data-testid="swarm-agent-back"');
    const withoutBack = renderToStaticMarkup(
      createElement(SwarmAgentChat, { agent: agents[1], agents, messages: [] }),
    );
    expect(withoutBack).not.toContain('data-testid="swarm-agent-back"');
  });

  it('shows the empty prompt when no agent is selected', () => {
    const html = renderToStaticMarkup(createElement(SwarmAgentChat, { agent: null, messages: [] }));
    expect(html).toContain('data-testid="swarm-agent-chat"');
    expect(html).toContain('Select an agent to view its chat.');
    expect(html).not.toContain('data-testid="swarm-agent-input"');
  });
});

describe('S08 SwarmPanel', () => {
  it('renders the empty state without a swarm id', () => {
    const html = renderToStaticMarkup(createElement(SwarmPanel, {}));
    expect(html).toContain('data-testid="swarm-panel"');
    expect(html).toContain('data-empty="true"');
    expect(html).toContain('/swarm');
  });

  it('renders overview header, status counts and controls without broadcast or agent chat', () => {
    const html = renderToStaticMarkup(
      createElement(SwarmPanel, {
        swarm: { id: 'swarm-1', title: 'Refactor project', status: 'running' },
        agents,
        activeAgentId: 'child-1',
        onStop: () => {},
      }),
    );
    expect(html).toContain('data-testid="swarm-panel"');
    expect(html).toContain('Refactor project');
    expect(html).toContain('data-testid="swarm-panel-status"');
    expect(html).toContain('data-testid="swarm-panel-agent-count"');
    expect(html).toContain('4 agents');
    expect(html).not.toContain('data-testid="swarm-broadcast-input"');
    expect(html).not.toContain('data-testid="swarm-broadcast-send"');
    expect(html).not.toContain('Broadcast');
    expect(html).toContain('data-testid="swarm-stop"');
    expect(html).toContain('data-testid="swarm-panel-summary"');
    expect(html).toContain('data-testid="swarm-panel-count-running"');
    expect(html).toContain('data-testid="swarm-panel-count-done"');
    expect(html).toContain('data-testid="swarm-panel-count-error"');
    expect(html).toContain('data-testid="swarm-panel-count-idle"');
    expect(html).toContain('data-testid="swarm-panel-count-aborted"');
    expect(html).not.toContain('data-testid="swarm-agent-chat"');
    expect(html).not.toContain('data-testid="swarm-agent-input"');
    expect(html).not.toContain('data-testid="swarm-agent-list"');
    expect(html).not.toContain('data-testid="swarm-panel-graph"');
  });

  it('renders the embedded graph only when a graph payload is passed', () => {
    const html = renderToStaticMarkup(
      createElement(SwarmPanel, {
        swarm: { id: 'swarm-1', title: 'Refactor project' },
        agents,
        graph: {
          nodes: [
            { id: 'root', name: 'Lead', role: 'Coordinator', status: 'running', depth: 0, parentAgentId: null },
            { id: 'child-1', name: 'Researcher', role: 'Research', status: 'done', depth: 1, parentAgentId: 'root' },
          ],
          edges: [{ from: 'root', to: 'child-1' }],
        },
        activeAgentId: 'child-1',
      }),
    );
    expect(html).toContain('data-testid="swarm-panel-graph"');
    expect(html).toContain('data-testid="swarm-graph"');
    expect(html).toContain('data-testid="swarm-graph-node-root"');
    expect(html).toContain('data-testid="swarm-graph-node-child-1"');
    expect(html).not.toContain('data-testid="swarm-agent-chat"');
    expect(html).not.toContain('data-testid="swarm-agent-list"');
  });

  it('never imports the agent chat or agent list rendering or broadcast controls', () => {
    const source = fs.readFileSync(path.join(ROOT, 'frontend/src/features/swarm/SwarmPanel.tsx'), 'utf8');
    expect(source).not.toContain('SwarmAgentChat');
    expect(source).not.toContain('messagesByAgent');
    expect(source).not.toContain('swarm-agent-list');
    expect(source).not.toContain('swarm-agent-chat');
    expect(source).not.toContain('Broadcast');
    expect(source).not.toContain('onBroadcast');
    expect(source).not.toContain('swarm-broadcast');
  });
});

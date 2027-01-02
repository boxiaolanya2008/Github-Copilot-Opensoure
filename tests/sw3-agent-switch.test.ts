import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SwarmAgentStrip } from '../frontend/src/features/swarm/SwarmAgentStrip';
import type { SwarmAgentItem } from '../frontend/src/features/swarm/SwarmAgentList';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
}

const agents: SwarmAgentItem[] = [
  {
    id: 'root',
    parentAgentId: null,
    name: 'Lead',
    role: 'Coordinator',
    status: 'running',
    modelId: 'claude-sonnet-4-5',
    lastMessage: 'Planning the work',
  },
  {
    id: 'child-1',
    parentAgentId: 'root',
    name: 'Researcher',
    role: 'Research',
    status: 'done',
    modelId: 'claude-haiku-4-5',
    lastMessage: 'Collected twelve sources and summarised them.',
  },
  {
    id: 'child-2',
    parentAgentId: 'root',
    name: 'Writer',
    role: 'Docs',
    status: 'error',
  },
];

describe('SW3 SwarmAgentStrip collapsible agent list', () => {
  it('renders the expanded list with header counts and every agent row', () => {
    const html = renderToStaticMarkup(
      createElement(SwarmAgentStrip, { agents, activeAgentId: 'child-1' }),
    );
    expect(html).toContain('data-testid="swarm-agent-strip"');
    expect(html).toContain('data-testid="swarm-agent-strip-toggle"');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('Swarm · 3 agents');
    expect(html).toContain('Running 1');
    expect(html).toContain('Done 1');
    expect(html).toContain('Error 1');
    expect(html).toContain('data-testid="swarm-agent-item-root"');
    expect(html).toContain('data-testid="swarm-agent-item-child-1"');
    expect(html).toContain('data-testid="swarm-agent-item-child-2"');
    expect(html).toContain('data-testid="swarm-agent-status-dot-child-1"');
    expect(html).toContain('data-agent-depth="0"');
    expect(html).toContain('data-agent-depth="1"');
    expect(html).toContain('data-status="running"');
    expect(html).toContain('data-status="done"');
    expect(html).toContain('data-status="error"');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('Lead');
    expect(html).toContain('Coordinator');
    expect(html).toContain('Research');
    expect(html).toContain('Main agent');
    expect(html).toContain('Sub-agent');
    expect(html).toContain('data-testid="swarm-agent-model-root"');
    expect(html).toContain('claude-sonnet-4-5');
    expect(html).toContain('data-testid="swarm-agent-last-message-child-1"');
    expect(html).toContain('Collected twelve sources and summarised them.');
    expect(html).toContain('data-testid="swarm-agent-status-child-2"');
  });

  it('collapses and expands through the toggle state', () => {
    const source = read('frontend/src/features/swarm/SwarmAgentStrip.tsx');
    expect(source).toContain('const [expanded, setExpanded] = useState(true)');
    expect(source).toContain('data-testid="swarm-agent-strip-toggle"');
    expect(source).toContain('aria-expanded={expanded}');
    expect(source).toContain('onClick={() => setExpanded((open) => !open)}');
    expect(source).toContain('{expanded ? (');
    expect(source).toContain('onClick={() => onSelect?.(agent.id)}');
    expect(source).toContain('swarmActions.selectAgent(swarmId, agentId)');
  });

  it('wires sub-agent selection into the workbench result pane and back to main', () => {
    const page = read('frontend/src/pages/ChatDetailPage.tsx');
    expect(page).toContain("import { SwarmWorkbench, type SwarmWorkbenchTab } from '@/features/swarm/SwarmWorkbench'");
    expect(page).toContain('const [activeSwarmChatAgentId, setActiveSwarmChatAgentId] = useState<string | null>(null)');
    expect(page).toContain('setActiveSwarmChatAgentId(agent && !agent.parentAgentId ? null : agentId)');
    expect(page).toContain('selectedAgentId={activeSwarmChatAgentId}');
    expect(page).toContain('onSelectAgent={handleSelectSwarmAgent}');
    expect(page).not.toContain('<SwarmDrawer');

    const workbench = read('frontend/src/features/swarm/SwarmWorkbench.tsx');
    expect(workbench).toContain('data-testid="swarm-agent-chat-back-to-main"');
    expect(workbench).toContain('onClick={() => selectAgent(null)}');
    expect(workbench).toContain('<SwarmAgentChat');
    expect(workbench).toContain('agent={selectedSubAgent}');
    expect(workbench).toContain('agents={agents}');
    expect(workbench).toContain('messages={agentMessages}');
    expect(workbench).toContain('swarmActions.sendMessage(swarmId, text, { toAgentId: agentId })');
    expect(workbench).toContain('<SwarmArtifactPreview');
  });

  it('keeps the sub-agent chat and composer available from the main conversation', () => {
    const page = read('frontend/src/pages/ChatDetailPage.tsx');
    const body = page.indexOf('data-testid="conversation-body"');
    const composerArea = page.indexOf('<div data-testid="conversation-composer-area"');
    const composer = page.indexOf('<MessageComposer');
    expect(body).toBeGreaterThan(-1);
    expect(composerArea).toBeGreaterThan(body);
    expect(composer).toBeGreaterThan(composerArea);
    expect(page).toContain('conversationPane');
  });

  it('routes tool card and context menu events into the sub-agent result view', () => {
    const source = read('frontend/src/pages/ChatDetailPage.tsx');
    expect(source).toContain('window.addEventListener(OPEN_SWARM_AGENT_EVENT, openAgent)');
    expect(source).toContain('window.addEventListener(SWARM_OPEN_EVENT, swarmOpen)');
    expect(source.match(/setActiveSwarmChatAgentId\(agent && !agent\.parentAgentId \? null : detail\.agentId\)/g)?.length).toBeGreaterThanOrEqual(2);
    expect(source).toContain('swarmActions.refreshSwarm(targetSwarmId)');
  });
});

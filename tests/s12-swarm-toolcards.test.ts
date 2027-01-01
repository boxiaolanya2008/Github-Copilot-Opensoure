import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  SwarmCancelToolCard,
  SwarmListToolCard,
  SwarmMessageToolCard,
  SwarmSpawnToolCard,
} from '../frontend/src/features/conversation/SwarmTools';
import { resolveToolCard } from '../frontend/src/features/conversation/toolRegistry';
import { describeToolCall } from '../frontend/src/features/conversation/toolTitles';
import type { ConversationMessage } from '../frontend/src/features/conversation/types';

function msg(partial: Partial<ConversationMessage>): ConversationMessage {
  return { id: 'm1', role: 'tool', kind: 'tool_call', content: '', ...partial };
}

function render(component: Parameters<typeof createElement>[0], props: Record<string, unknown>): string {
  return renderToStaticMarkup(createElement(component as never, props as never));
}

describe('SwarmTools cards', () => {
  it('spawn card renders agent name, role, sessionId and open-agent button from object arguments', () => {
    const html = render(SwarmSpawnToolCard, {
      message: msg({
        toolName: 'spawn_subagent',
        arguments: { name: 'researcher', role: 'Research', prompt: 'Find files' },
        result: { agent_id: 'agent-1', session_id: 'sess-42' },
        status: 'completed',
      }),
    });
    expect(html).toContain('data-testid="swarm-tool-card"');
    expect(html).toContain('data-testid="swarm-tool-agent-name"');
    expect(html).toContain('researcher');
    expect(html).toContain('Research');
    expect(html).toContain('sess-42');
    expect(html).toContain('data-testid="swarm-open-agent"');
    expect(html).toContain('View sub-agent');
  });

  it('spawn card parses JSON string arguments', () => {
    const html = render(SwarmSpawnToolCard, {
      message: msg({
        toolName: 'spawn_subagent',
        arguments: JSON.stringify({ name: 'coder', role: 'Engineer', agent_id: 'a-7', session_id: 's-7' }),
      }),
    });
    expect(html).toContain('coder');
    expect(html).toContain('Engineer');
    expect(html).toContain('s-7');
    expect(html).toContain('data-agent-id="a-7"');
  });

  it('spawn card parses engine text payload { content } to resolve agentId and sessionId', () => {
    const html = render(SwarmSpawnToolCard, {
      message: msg({
        toolName: 'spawn_subagent',
        arguments: JSON.stringify({ name: 'researcher', prompt: 'Research topic A' }),
        result: { content: 'Spawned agent researcher (agent_x) session=sess_y' },
        status: 'completed',
      }),
    });
    expect(html).toContain('data-testid="swarm-open-agent"');
    expect(html).toContain('data-agent-id="agent_x"');
    expect(html).toContain('sess_y');
    expect(html).toContain('data-testid="swarm-tool-agent-name"');
    expect(html).toContain('researcher');
  });

  it('spawn card prefers metadata fields and accepts plain string results', () => {
    const withMetadata = render(SwarmSpawnToolCard, {
      message: msg({
        toolName: 'spawn_subagent',
        arguments: { name: 'coder' },
        result: { content: 'Spawned agent coder (agent_m) session=sess_m', metadata: { agentId: 'agent_m', sessionId: 'sess_m' } },
      }),
    });
    expect(withMetadata).toContain('data-agent-id="agent_m"');
    const stringResult = render(SwarmSpawnToolCard, {
      message: msg({
        toolName: 'spawn_subagent',
        arguments: { name: 'coder' },
        result: 'Spawned agent coder (agent_s) session=sess_s',
      }),
    });
    expect(stringResult).toContain('data-agent-id="agent_s"');
    expect(stringResult).toContain('sess_s');
  });

  it('spawn card degrades malformed JSON arguments to plain text', () => {
    const html = render(SwarmSpawnToolCard, {
      message: msg({ toolName: 'spawn_subagent', arguments: '{"name": "broken', content: '{"name": "broken' }),
    });
    expect(html).toContain('data-testid="swarm-tool-degraded"');
    expect(html).toContain('{&quot;name&quot;: &quot;broken');
    expect(html).not.toContain('data-testid="swarm-tool-agent-name"');
    expect(html).not.toContain('data-testid="swarm-open-agent"');
  });

  it('message card renders from → to and message preview', () => {
    const html = render(SwarmMessageToolCard, {
      message: msg({
        toolName: 'send_agent_message',
        arguments: JSON.stringify({ from_agent_id: 'main', to_agent_id: 'agent-2', message: 'Please finish the review' }),
      }),
    });
    expect(html).toContain('data-testid="swarm-tool-card"');
    expect(html).toContain('data-testid="swarm-tool-from"');
    expect(html).toContain('data-testid="swarm-tool-to"');
    expect(html).toContain('main');
    expect(html).toContain('agent-2');
    expect(html).toContain('Please finish the review');
    expect(html).toContain('data-testid="swarm-open-agent"');
  });

  it('message card degrades malformed JSON arguments to plain text', () => {
    const html = render(SwarmMessageToolCard, {
      message: msg({ toolName: 'send_agent_message', arguments: 'not json at all' }),
    });
    expect(html).toContain('data-testid="swarm-tool-degraded"');
    expect(html).toContain('not json at all');
    expect(html).not.toContain('data-testid="swarm-tool-route"');
  });

  it('list card renders agents table with name/role/status and open buttons', () => {
    const html = render(SwarmListToolCard, {
      message: msg({
        toolName: 'list_agents',
        arguments: {},
        result: JSON.stringify({
          agents: [
            { id: 'a1', name: 'researcher', role: 'Research', status: 'done', session_id: 's1' },
            { id: 'a2', name: 'coder', role: 'Engineer', status: 'running', session_id: 's2' },
          ],
        }),
      }),
    });
    expect(html).toContain('data-testid="swarm-tool-card"');
    expect(html).toContain('data-testid="swarm-agent-table"');
    expect(html).toContain('researcher');
    expect(html).toContain('Research');
    expect(html).toContain('done');
    expect(html).toContain('coder');
    expect(html).toContain('running');
    expect(html.match(/data-testid="swarm-open-agent"/g)?.length).toBe(2);
  });

  it('list card parses multi-line text content from the engine tool_result payload', () => {
    const html = render(SwarmListToolCard, {
      message: msg({
        toolName: 'list_agents',
        arguments: {},
        result: {
          content: [
            'researcher (agent_x) role=Research status=done session=sess_x',
            'worker (agent_y) role= status=running session=sess_y model=gpt-5',
            'main (agent_z) status=idle session=sess_z',
          ].join('\n'),
        },
      }),
    });
    expect(html).toContain('data-testid="swarm-agent-table"');
    expect(html.match(/data-testid="swarm-open-agent"/g)?.length).toBe(3);
    expect(html).toContain('researcher');
    expect(html).toContain('Research');
    expect(html).toContain('data-agent-id="agent_y"');
    expect(html).toContain('running');
    expect(html).toContain('data-agent-id="agent_z"');
  });

  it('list card parses plain string text content and falls back when nothing matches', () => {
    const parsed = render(SwarmListToolCard, {
      message: msg({
        toolName: 'list_agents',
        arguments: {},
        result: 'researcher (agent_x) role=Research status=done session=sess_x',
      }),
    });
    expect(parsed).toContain('data-testid="swarm-agent-table"');
    expect(parsed).toContain('data-agent-id="agent_x"');
    const empty = render(SwarmListToolCard, {
      message: msg({ toolName: 'list_agents', arguments: {}, result: { content: 'No agents.' } }),
    });
    expect(empty).toContain('data-testid="swarm-tool-empty"');
    expect(empty).toContain('No agents');
  });

  it('list card with no agents shows empty state', () => {
    const html = render(SwarmListToolCard, {
      message: msg({ toolName: 'list_agents', arguments: {}, result: { agents: [] } }),
    });
    expect(html).toContain('data-testid="swarm-tool-empty"');
    expect(html).toContain('No agents');
  });

  it('wait and cancel cards render titles and status', () => {
    const waitHtml = render(SwarmCancelToolCard, {
      message: msg({ toolName: 'cancel_agent', arguments: { agent_id: 'agent-9' }, status: 'completed' }),
    });
    expect(waitHtml).toContain('Cancel agent agent-9');
    expect(waitHtml).toContain('data-testid="swarm-tool-card"');
  });
});

describe('swarm tool registry routing', () => {
  it('maps every swarm tool name to its card component', () => {
    expect(resolveToolCard(msg({ toolName: 'spawn_subagent' }))).toBe(SwarmSpawnToolCard);
    expect(resolveToolCard(msg({ toolName: 'send_agent_message' }))).toBe(SwarmMessageToolCard);
    expect(resolveToolCard(msg({ toolName: 'list_agents' }))).toBe(SwarmListToolCard);
    expect(resolveToolCard(msg({ toolName: 'wait_agent' }))).toBeTruthy();
    expect(resolveToolCard(msg({ toolName: 'cancel_agent' }))).toBeTruthy();
  });

  it('keeps existing tool routing intact', () => {
    expect(resolveToolCard(msg({ toolName: 'bash' }))).toBeTruthy();
    expect(resolveToolCard(msg({ toolName: 'deploy_unknown' }))).toBeNull();
  });
});

describe('swarm tool titles', () => {
  it('produces labels and extracts agent names', () => {
    expect(describeToolCall('spawn_subagent', { name: 'researcher' }).label).toBe('Spawn agent researcher');
    expect(describeToolCall('spawn_subagent', {}).label).toBe('Spawn agent');
    expect(describeToolCall('send_agent_message', { agent_id: 'a1', message: 'hi' }).label).toBe('Send message to agent a1');
    expect(describeToolCall('list_agents', {}).label).toBe('List agents');
    expect(describeToolCall('wait_agent', { agent_id: 'a2' }).label).toBe('Wait for agent a2');
    expect(describeToolCall('cancel_agent', { name: 'coder' }).label).toBe('Cancel agent coder');
  });
});

import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
}

function exists(rel: string): boolean {
  return fs.existsSync(path.join(ROOT, rel));
}

function matches(rel: string, pattern: RegExp): boolean {
  return exists(rel) && pattern.test(read(rel));
}

const SLASH_COMMANDS_FILE = 'frontend/src/features/composer/slashCommands.ts';
const SLASH_PARSER_FILE = 'frontend/src/features/swarm/slashSwarm.ts';
const COMPOSER_FILE = 'frontend/src/features/composer/MessageComposer.tsx';
const SHARED_SWARM_FILE = 'shared/src/domain/swarm.ts';
const SHARED_INDEX_FILE = 'shared/src/index.ts';
const SHARED_COMMANDS_FILE = 'shared/src/commands.ts';
const AGENT_TOOLS_FILE = 'backend/src/agent/tools.ts';
const FALLBACK_TOOLS_FILE = 'backend/src/engine/toolsFallback.ts';
const SWARM_TOOLS_FILE = 'backend/src/engine/swarmTools.ts';
const SWARM_STORE_FILE = 'frontend/src/stores/swarmStore.ts';
const SWARM_API_FILE = 'frontend/src/features/swarm/api.ts';
const SWARM_PANEL_FILE = 'frontend/src/features/swarm/SwarmPanel.tsx';
const SWARM_AGENT_LIST_FILE = 'frontend/src/features/swarm/SwarmAgentList.tsx';
const SWARM_AGENT_STRIP_FILE = 'frontend/src/features/swarm/SwarmAgentStrip.tsx';
const SWARM_AGENT_CHAT_FILE = 'frontend/src/features/swarm/SwarmAgentChat.tsx';
const SWARM_GRAPH_FILE = 'frontend/src/features/swarm/SwarmGraph.tsx';
const SWARM_LAYOUT_FILE = 'frontend/src/features/swarm/swarmLayout.ts';
const SWARM_DRAWER_FILE = 'frontend/src/features/swarm/SwarmDrawer.tsx';
const SWARM_TOOL_CARDS_FILE = 'frontend/src/features/conversation/SwarmTools.tsx';
const TOOL_REGISTRY_FILE = 'frontend/src/features/conversation/toolRegistry.tsx';
const TOOL_TITLES_FILE = 'frontend/src/features/conversation/toolTitles.ts';
const SIDEBAR_TREE_FILE = 'frontend/src/shell/SessionWorkspaceTree.tsx';
const SESSION_ROW_FILE = 'frontend/src/features/chats/SessionRow.tsx';
const CHAT_DETAIL_FILE = 'frontend/src/pages/ChatDetailPage.tsx';
const RIGHT_PANEL_FILE = 'frontend/src/features/rightPanel/RightPanel.tsx';
const I18N_CATALOG_FILE = 'frontend/src/i18n/catalog.ts';
const RESEARCH_102_FILE = 'docs/research/102-swarm-orchestration.md';
const SUBSYSTEM_102_FILE = 'docs/subsystems/102-swarm-orchestration.md';
const AUDIT_COVERAGE_FILE = 'tools/audit-coverage.mjs';

const SWARM_TOOL_NAMES = ['spawn_subagent', 'send_agent_message', 'list_agents', 'wait_agent', 'cancel_agent'];

const slashReady = exists(SLASH_PARSER_FILE) && matches(SLASH_COMMANDS_FILE, /'\/swarm'/);
const sharedReady = exists(SHARED_SWARM_FILE);
const backendToolsReady =
  exists(SWARM_TOOLS_FILE) &&
  matches(AGENT_TOOLS_FILE, /spawn_subagent/) &&
  matches(FALLBACK_TOOLS_FILE, /spawn_subagent/);
const storeReady = exists(SWARM_STORE_FILE);
const panelReady = exists(SWARM_PANEL_FILE) && exists(SWARM_AGENT_LIST_FILE) && exists(SWARM_AGENT_CHAT_FILE);
const graphReady = exists(SWARM_GRAPH_FILE) && exists(SWARM_LAYOUT_FILE);
const drawerReady = exists(SWARM_DRAWER_FILE);
const wireReady = matches(CHAT_DETAIL_FILE, /onSwarmCommand/) && matches(CHAT_DETAIL_FILE, /SwarmWorkbench/);
const sidebarReady =
  matches(SESSION_ROW_FILE, /subagent/i) && matches(SIDEBAR_TREE_FILE, /subagent|sub-agent/i);
const toolCardsReady = exists(SWARM_TOOL_CARDS_FILE) && matches(TOOL_REGISTRY_FILE, /spawn_subagent/);
const docsReady = exists(RESEARCH_102_FILE) && exists(SUBSYSTEM_102_FILE);

describe.skipIf(!slashReady)('S15 ① /swarm slash command (owner: sw-slash / S06)', () => {
  it('registers /swarm and /swarm-stop in SLASH_COMMANDS with the expected labels', async () => {
    const { SLASH_COMMANDS } = await import('../frontend/src/features/composer/slashCommands');
    const commands = SLASH_COMMANDS.map((entry) => entry.command);
    expect(commands).toContain('/swarm');
    expect(commands).toContain('/swarm-stop');
    const swarm = SLASH_COMMANDS.find((entry) => entry.command === '/swarm');
    expect(swarm?.label).toBe('Start swarm');
    expect(swarm?.description).toContain('sub-agents');
    for (const surface of ['workspace', 'chat', 'home', 'draft']) {
      expect(swarm?.surfaces).toContain(surface);
    }
    expect(SLASH_COMMANDS.find((entry) => entry.command === '/swarm-stop')?.label).toBe('Stop swarm');
  });

  it('ranks /swarm first when filtering the slash menu by "swarm"', async () => {
    const { filterSlashCommands } = await import('../frontend/src/features/composer/slashCommands');
    expect(filterSlashCommands('swarm')[0]?.command).toBe('/swarm');
    expect(filterSlashCommands('swarm').map((entry) => entry.command)).toContain('/swarm-stop');
    expect(filterSlashCommands('swarm-stop')[0]?.command).toBe('/swarm-stop');
  });

  it('parses /swarm prompts, --name, leading count and /swarm-stop', async () => {
    const { parseSwarmCommand, isSwarmCommand } = await import('../frontend/src/features/swarm/slashSwarm');
    expect(parseSwarmCommand('/swarm 帮我重构项目')).toEqual({ command: '/swarm', prompt: '帮我重构项目' });
    expect(parseSwarmCommand('/swarm --name 调研 任务')).toEqual({ command: '/swarm', prompt: '任务', name: '调研' });
    expect(parseSwarmCommand('/swarm --name=调研 任务 细节')).toEqual({ command: '/swarm', prompt: '任务 细节', name: '调研' });
    expect(parseSwarmCommand('/swarm 3 分析这些文件')).toEqual({ command: '/swarm', prompt: '分析这些文件', count: 3 });
    expect(parseSwarmCommand('/swarm 4 --name 审计 审查代码')).toEqual({
      command: '/swarm',
      prompt: '审查代码',
      name: '审计',
      count: 4,
    });
    expect(parseSwarmCommand('  /swarm   ')).toEqual({ command: '/swarm', prompt: '' });
    expect(parseSwarmCommand('/swarm-stop')).toEqual({ command: '/swarm-stop', prompt: '' });
    expect(parseSwarmCommand('hello')).toEqual({ command: null, prompt: 'hello' });
    expect(parseSwarmCommand('/swarming stuff').command).toBeNull();
    expect(isSwarmCommand('/swarm build it')).toBe(true);
    expect(isSwarmCommand('/swarm-stop')).toBe(true);
    expect(isSwarmCommand('/swarmish')).toBe(false);
    expect(isSwarmCommand('/fleet build it')).toBe(false);
  });

  it('wires MessageComposer to onSwarmCommand instead of sending the raw /swarm text', () => {
    const composer = read(COMPOSER_FILE);
    expect(composer).toContain('onSwarmCommand');
    expect(composer).toContain('parseSwarmCommand');
    expect(composer).toMatch(/submitSwarmCommand\(\)/);
  });
});

describe.skipIf(!sharedReady)('S15 ② shared SWARM_COMMANDS contract (owner: sw-shared / S01)', () => {
  it('exports SWARM_COMMANDS, SWARM_EVENTS and SWARM_TOOL_NAMES', async () => {
    const shared = await import('../shared/src/domain/swarm');
    expect(shared.SWARM_COMMANDS).toEqual({
      start: 'swarm_start',
      spawn: 'swarm_spawn',
      send: 'swarm_send',
      list: 'swarm_list',
      get: 'swarm_get',
      status: 'swarm_status',
      abort: 'swarm_abort',
      graph: 'swarm_graph',
      deleteAgent: 'swarm_delete_agent',
    });
    expect(shared.SWARM_EVENTS.updated).toBe('swarm_updated');
    expect(shared.SWARM_EVENTS.agentEvent).toBe('swarm_agent_event');
    expect([...shared.SWARM_TOOL_NAMES]).toEqual(SWARM_TOOL_NAMES);
    for (const value of Object.values(shared.SWARM_COMMANDS)) {
      expect(read(SHARED_COMMANDS_FILE)).toContain(value);
    }
    expect(read(SHARED_INDEX_FILE)).toMatch(/domain\/swarm/);
  });

  it('builds the root-to-child graph from agent records', async () => {
    const shared = await import('../shared/src/domain/swarm');
    const base = { swarmId: 'sw1', sessionId: 's', title: 't', prompt: 'p', createdAt: '2027-01-01T00:00:00.000Z', updatedAt: '2027-01-01T00:00:00.000Z' };
    const agents = [
      { ...base, id: 'root', parentAgentId: null, name: 'Lead', role: 'orchestrator', status: 'running' as const, depth: 0 },
      { ...base, id: 'child', parentAgentId: 'root', name: 'Researcher', role: 'researcher', status: 'done' as const, depth: 1 },
    ];
    const graph = shared.buildSwarmGraph({ id: 'sw1', agentIds: ['root', 'child'] }, agents);
    expect(graph.nodes.map((node) => node.id)).toEqual(['root', 'child']);
    expect(graph.edges).toEqual([{ from: 'root', to: 'child' }]);
    expect(shared.deriveSwarmStatus(agents)).toBe('running');
    expect(shared.deriveSwarmStatus(agents.map((agent) => ({ ...agent, status: 'done' as const })))).toBe('done');
  });
});

describe.skipIf(!backendToolsReady)('S15 ③ backend swarm tools in TOOL_DEFINITIONS / FALLBACK_TOOL_DEFINITIONS (owner: sw-backend-tools / S04)', () => {
  it('exposes all five swarm tools to the LLM in both definition lists', async () => {
    const agentTools = await import('../backend/src/agent/tools');
    const openAiNames = agentTools.TOOL_DEFINITIONS.map((tool) => tool.function.name);
    const anthropicNames = agentTools.ANTHROPIC_TOOL_DEFINITIONS.map((tool) => tool.name);
    const fallback = await import('../backend/src/engine/toolsFallback');
    const fallbackNames = fallback.FALLBACK_TOOL_DEFINITIONS.map((tool) => tool.name);
    for (const name of SWARM_TOOL_NAMES) {
      expect(openAiNames, `TOOL_DEFINITIONS missing ${name}`).toContain(name);
      expect(anthropicNames, `ANTHROPIC_TOOL_DEFINITIONS missing ${name}`).toContain(name);
      expect(fallbackNames, `FALLBACK_TOOL_DEFINITIONS missing ${name}`).toContain(name);
    }
  });

  it('declares required parameters for spawn_subagent and send_agent_message', async () => {
    const agentTools = await import('../backend/src/agent/tools');
    const byName = new Map(agentTools.TOOL_DEFINITIONS.map((tool) => [tool.function.name, tool.function]));
    const spawn = byName.get('spawn_subagent') as { parameters: { required?: string[] } } | undefined;
    expect(spawn?.parameters.required).toEqual(expect.arrayContaining(['name', 'prompt']));
    const send = byName.get('send_agent_message') as { parameters: { required?: string[] } } | undefined;
    expect(send?.parameters.required).toEqual(expect.arrayContaining(['agent_id', 'message']));
  });

  it('ships the swarm tool executor module', async () => {
    const swarmTools = await import('../backend/src/engine/swarmTools');
    expect(typeof swarmTools.createSwarmToolExecutor).toBe('function');
    expect([...swarmTools.SWARM_TOOL_NAMES]).toEqual(SWARM_TOOL_NAMES);
  });
});

describe.skipIf(!storeReady)('S15 ④ frontend swarmStore and api (owner: sw-frontend-store / S07)', () => {
  it('exposes startSwarm, spawnAgent, sendMessage, handleServerEvent and selectors', async () => {
    const store = await import('../frontend/src/stores/swarmStore');
    expect(typeof store.useSwarmStore).toBe('function');
    for (const action of ['startSwarm', 'spawnAgent', 'sendMessage', 'handleServerEvent', 'abortSwarm', 'selectAgent', 'refreshSwarm', 'loadSwarms']) {
      expect(typeof store.swarmActions[action as keyof typeof store.swarmActions], action).toBe('function');
    }
    expect(typeof store.selectSwarmAgents).toBe('function');
    expect(typeof store.selectAgentMessages).toBe('function');
    const api = read(SWARM_API_FILE);
    for (const command of ['swarm_start', 'swarm_spawn', 'swarm_send', 'swarm_list', 'swarm_get', 'swarm_status', 'swarm_abort', 'swarm_graph', 'swarm_delete_agent']) {
      expect(api, `${SWARM_API_FILE} missing ${command}`).toContain(command);
    }
  });

  it('merges swarm_updated and swarm_agent_event payloads into state', async () => {
    const store = await import('../frontend/src/stores/swarmStore');
    store.swarmActions.resetSwarmStore();
    const now = '2027-01-01T00:00:00.000Z';
    store.swarmActions.handleServerEvent({
      type: 'swarm_updated',
      swarm: { id: 'sw-int', rootSessionId: 'root', title: 'Integration swarm', prompt: 'go', createdAt: now, updatedAt: now, status: 'running', agentIds: ['a1'] },
      agents: [
        { id: 'a1', swarmId: 'sw-int', parentAgentId: null, sessionId: 'sess-a1', name: 'Lead', role: 'orchestrator', title: 'Lead', prompt: 'go', status: 'running', createdAt: now, updatedAt: now, depth: 0 },
      ],
    } as never);
    const afterUpdate = store.swarmStore.getState();
    expect(afterUpdate.swarms['sw-int']?.title).toBe('Integration swarm');
    expect(afterUpdate.agents.a1?.status).toBe('running');
    expect(afterUpdate.activeSwarmId).toBe('sw-int');
    store.swarmActions.handleServerEvent({
      type: 'swarm_agent_event',
      swarmId: 'sw-int',
      agentId: 'a1',
      status: 'done',
      message: { id: 'm1', swarmId: 'sw-int', fromAgentId: 'a1', toAgentId: null, kind: 'assistant', content: 'finished', createdAt: now },
    } as never);
    const afterEvent = store.swarmStore.getState();
    expect(afterEvent.agents.a1?.status).toBe('done');
    expect(afterEvent.messagesByAgent.a1?.map((message) => message.content)).toContain('finished');
    store.swarmActions.resetSwarmStore();
  });
});

describe.skipIf(!panelReady)('S15 ⑤ SwarmPanel / SwarmAgentList / SwarmAgentChat components (owner: sw-frontend-panel / S08)', () => {
  const agents = [
    { id: 'a1', swarmId: 's1', parentAgentId: null, sessionId: 'sess-a1', name: 'Lead', role: 'orchestrator', title: 'Lead', prompt: 'do', status: 'running' as const, createdAt: '', updatedAt: '', depth: 0 },
    { id: 'a2', swarmId: 's1', parentAgentId: 'a1', sessionId: 'sess-a2', name: 'Researcher', role: 'researcher', title: 'Researcher', prompt: 'research', status: 'running' as const, createdAt: '', updatedAt: '', depth: 1 },
  ];

  it('exposes the swarm panel, agent strip, agent list and agent chat testids', () => {
    expect(read(SWARM_PANEL_FILE)).toContain('data-testid="swarm-panel"');
    expect(read(SWARM_AGENT_LIST_FILE)).toContain('data-testid="swarm-agent-list"');
    expect(read(SWARM_AGENT_LIST_FILE)).toContain('swarm-agent-item-');
    const strip = read(SWARM_AGENT_STRIP_FILE);
    expect(strip).toContain('data-testid="swarm-agent-strip"');
    expect(strip).toContain('data-testid={`swarm-agent-item-${agent.id}`}');
    const chat = read(SWARM_AGENT_CHAT_FILE);
    expect(chat).toContain('data-testid="swarm-agent-chat"');
    expect(chat).toContain('data-testid="swarm-agent-input"');
    expect(chat).toContain('data-testid="swarm-agent-send"');
    expect(chat).toContain('data-testid="swarm-agent-message"');
  });

  it('renders the empty state that points the user to /swarm', async () => {
    const { SwarmPanel } = await import('../frontend/src/features/swarm/SwarmPanel');
    const html = renderToStaticMarkup(React.createElement(SwarmPanel as never, {}));
    expect(html).toContain('data-testid="swarm-panel"');
    expect(html).toContain('No swarm yet');
    expect(html).toContain('/swarm');
  });

  it('renders the swarm overview without any agent chat and the agent strip above the composer', async () => {
    const { SwarmPanel } = await import('../frontend/src/features/swarm/SwarmPanel');
    const { SwarmAgentStrip } = await import('../frontend/src/features/swarm/SwarmAgentStrip');
    const html = renderToStaticMarkup(
      React.createElement(SwarmPanel as never, {
        swarmId: 's1',
        swarm: { id: 's1', title: 'My Swarm', status: 'running' },
        agents,
        activeAgentId: 'a2',
      }),
    );
    expect(html).toContain('data-testid="swarm-panel"');
    expect(html).toContain('data-testid="swarm-panel-summary"');
    expect(html).not.toContain('data-testid="swarm-agent-list"');
    expect(html).not.toContain('data-testid="swarm-agent-chat"');
    expect(html).not.toContain('data-testid="swarm-agent-input"');
    expect(html).not.toContain('data-testid="swarm-agent-send"');

    const strip = renderToStaticMarkup(
      React.createElement(SwarmAgentStrip as never, { agents, activeAgentId: 'a2' }),
    );
    expect(strip).toContain('data-testid="swarm-agent-strip"');
    expect(strip).toContain('data-testid="swarm-agent-item-a1"');
    expect(strip).toContain('data-testid="swarm-agent-item-a2"');
    expect(strip).toContain('data-agent-depth="1"');
    expect(strip).toContain('aria-selected="true"');
    const page = read(CHAT_DETAIL_FILE);
    expect(page).toContain('<SwarmWorkbench');
    expect(page).toContain('mainChat={conversationPane}');
    expect(page).not.toContain('<SwarmAgentStripHost');
    expect(page.match(/<MessageComposer\b/g)?.length).toBe(1);
    const workbench = read('frontend/src/features/swarm/SwarmWorkbench.tsx');
    expect(workbench).toContain('data-testid="swarm-overview-sidebar"');
    expect(workbench).toContain('data-testid="swarm-navbar"');
  });
});

describe.skipIf(!graphReady)('S15 ⑤ SwarmGraph components (owner: sw-frontend-graph / S09)', () => {
  it('renders nodes, edges and testids from a graph payload', async () => {
    const { SwarmGraph } = await import('../frontend/src/features/swarm/SwarmGraph');
    const graph = {
      nodes: [
        { id: 'a1', name: 'Lead', role: 'orchestrator', status: 'running', depth: 0, parentAgentId: null },
        { id: 'a2', name: 'Researcher', role: 'researcher', status: 'done', depth: 1, parentAgentId: 'a1' },
      ],
      edges: [{ from: 'a1', to: 'a2' }],
    };
    const html = renderToStaticMarkup(React.createElement(SwarmGraph as never, { graph, activeAgentId: 'a2' }));
    expect(html).toContain('data-testid="swarm-graph"');
    expect(html).toContain('data-testid="swarm-graph-node-a1"');
    expect(html).toContain('data-testid="swarm-graph-node-a2"');
    expect(html).toContain('data-testid="swarm-graph-edge-a1-a2"');
    expect(html).toContain('Lead');
    expect(html).toContain('Researcher');
  });

  it('lays out layered nodes without overlaps', async () => {
    const { layoutSwarmGraph, NODE_WIDTH, NODE_HEIGHT } = await import('../frontend/src/features/swarm/swarmLayout');
    const graph = {
      nodes: [
        { id: 'root', name: 'Lead', role: 'orchestrator', status: 'running' as const, depth: 0 },
        { id: 'c1', name: 'One', role: 'worker', status: 'idle' as const, depth: 1 },
        { id: 'c2', name: 'Two', role: 'worker', status: 'done' as const, depth: 1 },
        { id: 'g1', name: 'Grand', role: 'worker', status: 'done' as const, depth: 2 },
      ],
      edges: [{ from: 'root', to: 'c1' }, { from: 'root', to: 'c2' }, { from: 'c1', to: 'g1' }],
    };
    const layout = layoutSwarmGraph(graph, { width: 900, height: 500 });
    expect(layout.nodes).toHaveLength(4);
    expect(layout.edges).toHaveLength(3);
    for (let i = 0; i < layout.nodes.length; i += 1) {
      for (let j = i + 1; j < layout.nodes.length; j += 1) {
        const a = layout.nodes[i];
        const b = layout.nodes[j];
        const overlapX = Math.abs(a.x - b.x) < NODE_WIDTH;
        const overlapY = Math.abs(a.y - b.y) < NODE_HEIGHT;
        expect(overlapX && overlapY, `nodes ${a.id} and ${b.id} overlap`).toBe(false);
      }
    }
  });
});

describe.skipIf(!drawerReady)('S15 ⑤ SwarmDrawer component (owner: sw-frontend-wire / S10)', () => {
  it('exports SwarmDrawer and uses the drawer testid', () => {
    const drawer = read(SWARM_DRAWER_FILE);
    expect(drawer).toContain('export function SwarmDrawer');
    expect(drawer).toContain('swarm-drawer');
    expect(drawer).toContain('SwarmPanel');
    expect(drawer).toContain('SwarmGraph');
    expect(drawer).toMatch(/Escape/);
  });
});

describe.skipIf(!wireReady)('S15 ⑤ ChatDetailPage and RightPanel wiring (owner: sw-frontend-wire / S10)', () => {
  it('routes /swarm commands to the swarm store and opens the drawer / right-panel tab', () => {
    const page = read(CHAT_DETAIL_FILE);
    expect(page).toContain('onSwarmCommand');
    expect(page).toContain('startSwarm');
    expect(page).toContain('abortSwarm');
    expect(page).toContain('SwarmWorkbench');
    expect(page).not.toContain('<SwarmDrawer');
    const panel = read(RIGHT_PANEL_FILE);
    expect(panel).toMatch(/['"]swarm['"]/);
    expect(panel).toContain('SwarmTab');
    expect(panel).toContain('right-panel-swarm-tab');
    const drawer = read(SWARM_DRAWER_FILE);
    expect(drawer).toContain('SwarmPanel');
    expect(drawer).toContain('SwarmGraph');
    expect(drawer).toContain('swarm-drawer');
  });
});

describe.skipIf(!sidebarReady)('S15 ⑤ sidebar nested sub-agent sessions (owner: sw-sidebar / S13)', () => {
  it('supports a subagent prop on SessionRow and nests sub-agent rows under the root session', () => {
    const row = read(SESSION_ROW_FILE);
    expect(row).toMatch(/subagent\??\s*:/);
    const tree = read(SIDEBAR_TREE_FILE);
    expect(tree).toMatch(/swarmAgents|swarmStore|swarmAgentId/);
    expect(tree).toMatch(/subagent/i);
  });
});

describe.skipIf(!toolCardsReady)('S15 ⑤ swarm tool cards (owner: sw-toolcards / S12)', () => {
  it('maps all five swarm tools to cards with testids and titles', () => {
    const cards = read(SWARM_TOOL_CARDS_FILE);
    expect(cards).toContain('swarm-tool-card');
    expect(cards).toContain('swarm-open-agent');
    expect(cards).toContain('swarm-tool-agent-name');
    const registry = read(TOOL_REGISTRY_FILE);
    for (const name of SWARM_TOOL_NAMES) {
      expect(registry, `${TOOL_REGISTRY_FILE} missing ${name}`).toContain(name);
    }
    const titles = read(TOOL_TITLES_FILE);
    for (const label of ['Spawn agent', 'Send message to agent', 'List agents', 'Wait for agent', 'Cancel agent']) {
      expect(titles, `${TOOL_TITLES_FILE} missing "${label}"`).toContain(label);
    }
    expect(exists(I18N_CATALOG_FILE) && read(I18N_CATALOG_FILE)).toContain('Start swarm');
  });
});

describe.skipIf(!docsReady)('S15 ⑥ docs 102 registration (owner: sw-docs / S14)', () => {
  it('ships research and subsystem docs for S102 with the swarm contracts', () => {
    const research = read(RESEARCH_102_FILE);
    for (const marker of ['SWARM_COMMANDS', 'spawn_subagent', 'SwarmPanel', 'SwarmGraph', '/swarm']) {
      expect(research, `research 102 missing ${marker}`).toContain(marker);
    }
    const subsystem = read(SUBSYSTEM_102_FILE);
    for (const marker of ['swarm', 'SWARM_COMMANDS', 'SwarmPanel']) {
      expect(subsystem, `subsystem 102 missing ${marker}`).toContain(marker);
    }
    expect(exists('tests/s14-swarm-docs.test.ts')).toBe(true);
  });

  it('registers S102 in DOMAINS, docs INDEX and CHANGELOG 3.13.0', () => {
    expect(read(AUDIT_COVERAGE_FILE)).toMatch(/\[\s*102\s*,\s*['"]swarm-orchestration['"]/);
    expect(read('docs/INDEX.md')).toMatch(/\|\s*S102\s*\|/);
    expect(read('CHANGELOG.md')).toContain('3.13.0');
    expect(read('README.md')).toMatch(/swarm/i);
    expect(read('README-ZH.md')).toMatch(/swarm/i);
  });
});

describe('S15 coverage probe', () => {
  it('reports which swarm slices are present in this branch', () => {
    const slices = {
      slash: slashReady,
      shared: sharedReady,
      backendTools: backendToolsReady,
      store: storeReady,
      panel: panelReady,
      graph: graphReady,
      drawer: drawerReady,
      wire: wireReady,
      sidebar: sidebarReady,
      toolCards: toolCardsReady,
      docs: docsReady,
    };
    for (const [name, ready] of Object.entries(slices)) {
      expect(typeof ready, `${name} readiness must be boolean`).toBe('boolean');
    }
    const missing = Object.entries(slices).filter(([, ready]) => !ready).map(([name]) => name);
    if (missing.length > 0) {
      console.info(`[S15] swarm slices not merged in this branch (tests skipped): ${missing.join(', ')}`);
    }
    expect(Object.keys(slices).length).toBe(11);
  });
});

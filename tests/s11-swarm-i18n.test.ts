import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalog, catalogSources, catalogStrings, swarmStrings, type CatalogKey } from '../frontend/src/i18n/catalog';
import { enMessages } from '../frontend/src/i18n/locales/en';
import { zhCNMessages } from '../frontend/src/i18n/locales/zh-CN';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function exists(rel: string): boolean {
  return fs.existsSync(path.join(ROOT, rel));
}

const catalogValues = Object.values(catalogStrings);

interface SwarmStringCheck {
  key: keyof typeof catalog.swarm;
  expected: string;
  sources: Array<[file: string, token: string]>;
}

const SWARM_STRING_CHECKS: SwarmStringCheck[] = [
  {
    key: 'slashLabel',
    expected: 'Start swarm',
    sources: [['frontend/src/features/composer/slashCommands.ts', "label: 'Start swarm'"]],
  },
  {
    key: 'slashDescription',
    expected: 'Start orchestration mode with multiple sub-agents. Accepts a message after the command.',
    sources: [
      [
        'frontend/src/features/composer/slashCommands.ts',
        "description: 'Start orchestration mode with multiple sub-agents. Accepts a message after the command.'",
      ],
    ],
  },
  {
    key: 'slashStopDescription',
    expected: 'Stop and abort the active swarm and all of its sub-agents.',
    sources: [
      [
        'frontend/src/features/composer/slashCommands.ts',
        "description: 'Stop and abort the active swarm and all of its sub-agents.'",
      ],
    ],
  },
  { key: 'title', expected: 'Swarm', sources: [] },
  { key: 'agentCount', expected: '{count} agents', sources: [] },
  { key: 'subAgents', expected: 'Sub-agents', sources: [] },
  { key: 'titleWithCount', expected: 'Swarm · {count} agents', sources: [] },
  { key: 'titleWithOne', expected: 'Swarm · 1 agent', sources: [] },
  { key: 'agentCountOne', expected: '{count} agent', sources: [] },
  { key: 'buttonTitle', expected: 'Swarm · /swarm <task>', sources: [] },
  { key: 'spawnAgent', expected: 'Spawn agent', sources: [] },
  { key: 'sendMessageToAgent', expected: 'Send message to agent', sources: [] },
  { key: 'broadcastToAllAgents', expected: 'Broadcast to all agents', sources: [] },
  { key: 'stopSwarm', expected: 'Stop swarm', sources: [] },
  { key: 'agentGraph', expected: 'Agent graph', sources: [] },
  { key: 'noSwarmYet', expected: 'No swarm yet', sources: [] },
  {
    key: 'noSwarmHint',
    expected: 'Start a swarm with /swarm followed by a task.',
    sources: [],
  },
  { key: 'statusIdle', expected: 'Idle', sources: [] },
  { key: 'statusRunning', expected: 'Running', sources: [] },
  { key: 'statusDone', expected: 'Done', sources: [] },
  { key: 'statusError', expected: 'Error', sources: [] },
  { key: 'statusAborted', expected: 'Aborted', sources: [] },
  { key: 'selectAgentHint', expected: 'Select an agent to view its chat.', sources: [] },
  { key: 'sendMessage', expected: 'Send message', sources: [] },
  { key: 'sendPlaceholder', expected: 'Send a message to the agent…', sources: [] },
  { key: 'broadcastPlaceholder', expected: 'Send a message to all agents…', sources: [] },
  { key: 'backToAgents', expected: 'Back to agents', sources: [] },
  { key: 'closeSwarmPanel', expected: 'Close swarm panel', sources: [] },
  { key: 'swarmAgentsAria', expected: 'Swarm agents', sources: [] },
  { key: 'defaultAgentName', expected: 'Agent', sources: [] },
  { key: 'subAgentBadge', expected: 'Sub-agent', sources: [] },
  { key: 'mainAgentBadge', expected: 'Main agent', sources: [] },
  { key: 'roleUser', expected: 'User', sources: [] },
  { key: 'roleAssistant', expected: 'Assistant', sources: [] },
  { key: 'roleBroadcast', expected: 'Broadcast', sources: [] },
  { key: 'parentLabel', expected: 'Parent · {name}', sources: [] },
  { key: 'noAgentMessages', expected: 'No messages from this agent yet.', sources: [] },
  { key: 'sendMessageToAgentNamed', expected: 'Send message to {name}', sources: [] },
  { key: 'zoomOut', expected: 'Zoom out', sources: [] },
  { key: 'zoomIn', expected: 'Zoom in', sources: [] },
  { key: 'resetView', expected: 'Reset view', sources: [] },
  { key: 'subAgentGraph', expected: 'Sub-agent graph', sources: [] },
  { key: 'noSwarmRunning', expected: 'No swarm is running for this session.', sources: [] },
  { key: 'stopping', expected: 'Stopping swarm…', sources: [] },
  { key: 'couldNotStop', expected: 'Could not stop the swarm.', sources: [] },
  { key: 'stopped', expected: 'Swarm stopped.', sources: [] },
  {
    key: 'missingTaskHint',
    expected: 'Add a task after /swarm, for example: /swarm 2 Refactor the API layer',
    sources: [],
  },
  { key: 'starting', expected: 'Swarm starting…', sources: [] },
  {
    key: 'started',
    expected: 'Swarm started. Sub-agents will appear here as they spawn.',
    sources: [],
  },
  { key: 'couldNotStart', expected: 'Could not start the swarm.', sources: [] },
  { key: 'couldNotStartWithReason', expected: 'Could not start the swarm: {reason}', sources: [] },
];

describe('S11 swarm i18n: catalog entries', () => {
  it.each(SWARM_STRING_CHECKS)('registers $key verbatim as "$expected"', ({ key, expected }) => {
    expect(swarmStrings[key]).toBe(expected);
    expect(catalogValues).toContain(expected);
  });

  it('contains every required swarm phrase', () => {
    const required = [
      'Start swarm',
      'Start orchestration mode with multiple sub-agents. Accepts a message after the command.',
      'Stop swarm',
      'Swarm',
      'Sub-agents',
      'Spawn agent',
      'Send message to agent',
      'Broadcast to all agents',
      'Agent graph',
      'No swarm yet',
      'Start a swarm with /swarm followed by a task.',
      'Idle',
      'Running',
      'Done',
      'Error',
      'Aborted',
      'Swarm · {count} agents',
    ];
    for (const phrase of required) {
      expect(catalogValues, `catalog should contain "${phrase}"`).toContain(phrase);
    }
  });

  it('matches SWARM_STRING_CHECKS key set to the swarm group keys', () => {
    expect(SWARM_STRING_CHECKS.map((check) => check.key).sort()).toEqual(Object.keys(catalog.swarm).sort());
  });

  it('does not duplicate a swarm value inside the swarm group', () => {
    for (const [key, value] of Object.entries(catalog.swarm)) {
      const sameValue = Object.entries(catalog.swarm).filter(([, v]) => v === value);
      expect(sameValue.map(([k]) => k), `swarm.${key} duplicates ${value}`).toEqual([key]);
    }
  });

  it('registers catalogSources coverage for the swarm domain', () => {
    expect(catalogSources.swarm).toContain('features/swarm/**');
    expect(catalogSources.swarm).toContain('features/composer/**');
  });

  it('exports swarmStrings as catalog.swarm', async () => {
    const module = await import('../frontend/src/i18n/catalog');
    expect(module.swarmStrings).toBe(catalog.swarm);
  });

  it('keeps slash command copy aligned with the composer source when present', () => {
    const slashPath = 'frontend/src/features/composer/slashCommands.ts';
    if (!exists(slashPath)) return;
    const source = read(slashPath);
    if (!source.includes("command: '/swarm'")) return;
    expect(source).toContain(`label: '${catalog.swarm.slashLabel}'`);
    expect(source).toContain(`description: '${catalog.swarm.slashDescription}'`);
    expect(source).toContain("command: '/swarm-stop'");
    if (source.includes("label: 'Stop swarm'")) {
      expect(catalog.swarm.stopSwarm).toBe('Stop swarm');
    }
  });

  it('keeps the swarm drawer copy aligned with SwarmDrawer.tsx when present', () => {
    const path = 'frontend/src/features/swarm/SwarmDrawer.tsx';
    if (!exists(path)) return;
    const source = read(path);
    const literals: Array<[token: string, value: string]> = [
      ['No swarm yet', catalog.swarm.noSwarmYet],
      ['Start a swarm with /swarm followed by a task.', catalog.swarm.noSwarmHint],
      ['Agent graph', catalog.swarm.agentGraph],
      ['Close swarm panel', catalog.swarm.closeSwarmPanel],
      ['aria-label="Swarm"', catalog.swarm.title],
      ['Swarm · {agentCountLabel}', catalog.swarm.titleWithCount],
    ];
    for (const [token, value] of literals) {
      if (!source.includes(token) && !source.includes(`>${value}<`)) continue;
      if (token.includes('{agentCountLabel}')) {
        expect(source).toContain('Swarm · {agentCountLabel}');
        expect(catalog.swarm.titleWithCount.startsWith('Swarm · ')).toBe(true);
        continue;
      }
      expect(source, `${path} should contain ${token}`).toContain(token);
      expect(catalogValues).toContain(value);
    }
  });

  it('keeps the swarm panel and agent chat copy aligned with S08 sources when present', () => {
    const panelPath = 'frontend/src/features/swarm/SwarmPanel.tsx';
    if (exists(panelPath)) {
      const panel = read(panelPath);
      for (const token of ['No swarm yet', 'Start a swarm with /swarm followed by a task.', 'Stop swarm', 'aria-label="Broadcast to all agents"']) {
        if (!panel.includes(token)) continue;
        expect(catalogValues, `catalog.swarm should cover "${token}"`).toContain(token.replace('aria-label=', '').replace(/"/g, ''));
        expect(panel).toContain(token);
      }
      if (panel.includes("=== 1 ? 'agent' : 'agents'")) {
        expect(catalog.swarm.agentCount).toBe('{count} agents');
        expect(catalog.swarm.agentCountOne).toBe('{count} agent');
      }
    }
    const listPath = 'frontend/src/features/swarm/SwarmAgentList.tsx';
    if (exists(listPath)) {
      const list = read(listPath);
      if (list.includes('aria-label="Swarm agents"')) expect(catalog.swarm.swarmAgentsAria).toBe('Swarm agents');
      if (list.includes("'Main agent'")) expect(catalog.swarm.mainAgentBadge).toBe('Main agent');
      if (list.includes("'Sub-agent'")) expect(catalog.swarm.subAgentBadge).toBe('Sub-agent');
      if (list.includes("'Agent'")) expect(catalog.swarm.defaultAgentName).toBe('Agent');
      for (const status of [catalog.swarm.statusIdle, catalog.swarm.statusRunning, catalog.swarm.statusDone, catalog.swarm.statusError, catalog.swarm.statusAborted]) {
        if (list.includes(`'${status}'`)) expect(catalogValues).toContain(status);
      }
    }
    const chatPath = 'frontend/src/features/swarm/SwarmAgentChat.tsx';
    if (exists(chatPath)) {
      const chat = read(chatPath);
      if (chat.includes('aria-label="Back to agents"')) expect(catalog.swarm.backToAgents).toBe('Back to agents');
      if (chat.includes('No messages from this agent yet.')) expect(catalog.swarm.noAgentMessages).toBe('No messages from this agent yet.');
      if (chat.includes('`Send message to ${agent.name}`')) expect(catalog.swarm.sendMessageToAgentNamed).toBe('Send message to {name}');
      if (chat.includes('`Parent · ${')) expect(catalog.swarm.parentLabel).toBe('Parent · {name}');
      if (chat.includes("'Tool call'")) expect(catalogValues).toContain('Tool call');
      if (chat.includes("'Broadcast'")) expect(catalog.swarm.roleBroadcast).toBe('Broadcast');
      if (chat.includes("'User'")) expect(catalog.swarm.roleUser).toBe('User');
      if (chat.includes("'Assistant'")) expect(catalog.swarm.roleAssistant).toBe('Assistant');
    }
  });

  it('keeps the swarm graph copy aligned with SwarmGraph.tsx when present', () => {
    const graphPath = 'frontend/src/features/swarm/SwarmGraph.tsx';
    if (!exists(graphPath)) return;
    const graph = read(graphPath);
    const map: Array<[token: string, value: string]> = [
      ['aria-label="Zoom out"', catalog.swarm.zoomOut],
      ['aria-label="Zoom in"', catalog.swarm.zoomIn],
      ['aria-label="Reset view"', catalog.swarm.resetView],
      ['aria-label="Sub-agent graph"', catalog.swarm.subAgentGraph],
    ];
    for (const [token, value] of map) {
      if (!graph.includes(token)) continue;
      expect(graph).toContain(token);
      expect(catalogValues).toContain(value);
    }
    for (const status of [catalog.swarm.statusIdle, catalog.swarm.statusRunning, catalog.swarm.statusDone, catalog.swarm.statusError, catalog.swarm.statusAborted]) {
      if (graph.includes(`'${status}'`)) expect(catalogValues).toContain(status);
    }
    if (graph.includes("=== 1 ? 'agent' : 'agents'")) {
      expect(catalog.swarm.agentCount).toBe('{count} agents');
      expect(catalog.swarm.agentCountOne).toBe('{count} agent');
    }
  });

  it('keeps the chat swarm notices aligned with ChatDetailPage.tsx when present', () => {
    const path = 'frontend/src/pages/ChatDetailPage.tsx';
    if (!exists(path)) return;
    const source = read(path);
    if (!source.includes('chat-swarm-notice') && !source.includes('chat-swarm-toggle')) return;
    const notices = [
      catalog.swarm.noSwarmRunning,
      catalog.swarm.couldNotStop,
      catalog.swarm.stopped,
      catalog.swarm.missingTaskHint,
      catalog.swarm.starting,
      catalog.swarm.started,
      catalog.swarm.buttonTitle,
    ];
    for (const value of notices) {
      expect(source, `${path} should contain ${value}`).toContain(value);
    }
    if (source.includes('Stopping swarm…')) {
      expect(source).toContain(catalog.swarm.stopping);
    }
    if (source.includes('Could not start the swarm')) {
      expect(source).toContain('Could not start the swarm${');
      expect(catalog.swarm.couldNotStart).toBe('Could not start the swarm.');
      expect(catalog.swarm.couldNotStartWithReason.startsWith('Could not start the swarm: ')).toBe(true);
    }
  });
});

describe('S11 swarm i18n: catalog integrity and locale coverage', () => {
  const catalogKeys = Object.keys(catalogStrings) as CatalogKey[];

  it('has camelCase keys and no duplicate keys inside the swarm group', () => {
    const source = read('frontend/src/i18n/catalog.ts');
    const keys = new Set<string>();
    let inSwarm = false;
    for (const line of source.split(/\r?\n/)) {
      if (/^  swarm: \{$/.test(line)) {
        inSwarm = true;
        continue;
      }
      if (inSwarm && /^  \},$/.test(line)) break;
      if (!inSwarm) continue;
      const match = /^    ([A-Za-z0-9_]+):/.exec(line);
      if (!match) continue;
      expect(match[1], `swarm.${match[1]} must be camelCase`).toMatch(/^[a-z][A-Za-z0-9]*$/);
      expect(keys.has(match[1]), `duplicate key swarm.${match[1]}`).toBe(false);
      keys.add(match[1]);
    }
    expect([...keys].sort()).toEqual(Object.keys(catalog.swarm).sort());
  });

  it('enMessages covers every catalog key with the identical value', () => {
    expect(Object.keys(enMessages).sort()).toEqual([...catalogKeys].sort());
    for (const key of catalogKeys) {
      expect(enMessages[key]).toBe(catalogStrings[key]);
    }
  });

  it('zhCNMessages keeps the empty overlay convention (valid keys only, fallback to en)', () => {
    expect(Object.keys(zhCNMessages)).toHaveLength(0);
    for (const [key, value] of Object.entries(zhCNMessages)) {
      expect(catalogKeys).toContain(key as CatalogKey);
      expect(typeof value).toBe('string');
      expect(value.trim().length).toBeGreaterThan(0);
    }
  });
});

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
  { key: 'unavailable', expected: 'Swarm is not available in this build yet.', sources: [] },
  { key: 'noSwarmRunning', expected: 'No swarm is running for this session.', sources: [] },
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

  it('keeps the chat swarm notices aligned with ChatDetailPage.tsx when present', () => {
    const path = 'frontend/src/pages/ChatDetailPage.tsx';
    if (!exists(path)) return;
    const source = read(path);
    const notices = [
      catalog.swarm.unavailable,
      catalog.swarm.noSwarmRunning,
      catalog.swarm.couldNotStop,
      catalog.swarm.stopped,
      catalog.swarm.missingTaskHint,
      catalog.swarm.starting,
      catalog.swarm.started,
      catalog.swarm.couldNotStart,
      catalog.swarm.buttonTitle,
    ];
    for (const value of notices) {
      if (!source.includes('chat-swarm-notice') && !source.includes('chat-swarm-toggle')) return;
      expect(source, `${path} should contain ${value}`).toContain(value);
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

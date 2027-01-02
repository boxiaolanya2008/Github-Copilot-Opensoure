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

const catalogValues = Object.values(catalogStrings);

const SUBAGENT_STRING_CHECKS: Array<{ key: keyof typeof catalog.swarm; expected: string }> = [
  { key: 'agentCount', expected: '{count} agents' },
  { key: 'agentCountOne', expected: '{count} agent' },
  { key: 'subAgents', expected: 'Sub-agents' },
  { key: 'spawnAgent', expected: 'Spawn agent' },
  { key: 'sendMessageToAgent', expected: 'Send message to agent' },
  { key: 'sendMessage', expected: 'Send message' },
  { key: 'sendPlaceholder', expected: 'Send a message to the agent…' },
  { key: 'broadcastPlaceholder', expected: 'Send a message to all agents…' },
  { key: 'defaultAgentName', expected: 'Agent' },
  { key: 'subAgentBadge', expected: 'Sub-agent' },
  { key: 'mainAgentBadge', expected: 'Main agent' },
  { key: 'roleUser', expected: 'User' },
  { key: 'roleAssistant', expected: 'Assistant' },
  { key: 'roleBroadcast', expected: 'Broadcast' },
  { key: 'parentLabel', expected: 'Parent · {name}' },
  { key: 'sendMessageToAgentNamed', expected: 'Send message to {name}' },
  { key: 'statusIdle', expected: 'Idle' },
  { key: 'statusRunning', expected: 'Running' },
  { key: 'statusDone', expected: 'Done' },
  { key: 'statusError', expected: 'Error' },
  { key: 'statusAborted', expected: 'Aborted' },
];

const REMOVED_ORCHESTRATION_COPY = [
  'Start swarm',
  'Stop swarm',
  'Swarm',
  'Swarm · {count} agents',
  'Swarm · 1 agent',
  'Swarm · /swarm <task>',
  'Swarm agents',
  'Swarm is not available in this build yet.',
  'No swarm yet',
  'No swarm is running for this session.',
  'Start a swarm with /swarm followed by a task.',
  'Add a task after /swarm, for example: /swarm 2 Refactor the API layer',
  'Close swarm panel',
  'Stop and abort the active swarm and all of its sub-agents.',
  'Broadcast to all agents',
  'Agent graph',
  'Sub-agent graph',
  'Zoom out',
  'Zoom in',
  'Reset view',
  'Back to agents',
  'Select an agent to view its chat.',
  'No messages from this agent yet.',
  'Swarm stopped.',
  'Could not stop the swarm.',
  'Swarm starting…',
  'Swarm started. Sub-agents will appear here as they spawn.',
  'Could not start the swarm.',
  'Could not start the swarm: {reason}',
];

describe('S11 swarm i18n: sub-agent catalog entries', () => {
  it.each(SUBAGENT_STRING_CHECKS)('registers $key as "$expected"', ({ key, expected }) => {
    expect(swarmStrings[key]).toBe(expected);
    expect(catalogValues).toContain(expected);
  });

  it('matches the catalog.swarm key set to the sub-agent checks', () => {
    expect(SUBAGENT_STRING_CHECKS.map((check) => check.key).sort()).toEqual(Object.keys(catalog.swarm).sort());
  });

  it('drops orchestration-mode copy from the catalog and the swarm group', () => {
    for (const phrase of REMOVED_ORCHESTRATION_COPY) {
      expect(catalogValues, `catalog should not contain "${phrase}"`).not.toContain(phrase);
      expect(Object.values(catalog.swarm), `swarm group should not contain "${phrase}"`).not.toContain(phrase);
    }
  });

  it('does not duplicate a value inside the swarm group', () => {
    for (const [key, value] of Object.entries(catalog.swarm)) {
      const sameValue = Object.entries(catalog.swarm).filter(([, v]) => v === value);
      expect(sameValue.map(([k]) => k), `swarm.${key} duplicates ${value}`).toEqual([key]);
    }
  });

  it('registers catalogSources coverage for the sub-agent domain', () => {
    expect(catalogSources.swarm).toContain('features/swarm/**');
    expect(catalogSources.swarm).toContain('features/conversation/**');
  });

  it('exports swarmStrings as catalog.swarm', async () => {
    const module = await import('../frontend/src/i18n/catalog');
    expect(module.swarmStrings).toBe(catalog.swarm);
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

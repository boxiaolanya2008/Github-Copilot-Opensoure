import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '..');
const SWARM_DIR = path.join(ROOT, 'frontend/src/features/swarm');

const REMOVED_UI = [
  'SwarmWorkbench.tsx',
  'SwarmGraph.tsx',
  'SwarmDrawer.tsx',
  'SwarmPanel.tsx',
  'SwarmAgentChat.tsx',
  'SwarmAgentList.tsx',
  'SwarmAgentStrip.tsx',
  'SwarmArtifactPreview.tsx',
  'swarmLayout.ts',
];

describe('S08 removed orchestration UI', () => {
  it('ships no swarm workbench, graph, drawer or panel components', () => {
    for (const file of REMOVED_UI) {
      expect(fs.existsSync(path.join(SWARM_DIR, file)), file).toBe(false);
    }
  });

  it('keeps only the sub-agent data layer in features/swarm', () => {
    const entries = fs.readdirSync(SWARM_DIR).sort();
    expect(entries).toEqual(['README.md', 'api.ts', 'slashSwarm.ts']);
  });

  it('does not reference removed orchestration components from frontend source', () => {
    const offenders: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
          continue;
        }
        if (!/\.(ts|tsx)$/.test(entry.name)) continue;
        const source = fs.readFileSync(full, 'utf8');
        for (const file of REMOVED_UI) {
          const symbol = file.replace(/\.(ts|tsx)$/, '');
          if (new RegExp(`\\b${symbol}\\b`).test(source)) {
            offenders.push(`${path.relative(ROOT, full)} -> ${symbol}`);
          }
        }
      }
    };
    walk(path.join(ROOT, 'frontend/src'));
    expect(offenders).toEqual([]);
  });

  it('keeps the sub-agent api and compatibility slash parser intact', () => {
    const api = fs.readFileSync(path.join(SWARM_DIR, 'api.ts'), 'utf8');
    for (const name of ['spawnAgent', 'sendAgentMessage', 'listSwarms', 'getSwarm', 'abortSwarm', 'deleteAgent']) {
      expect(api).toContain(`export async function ${name}`);
    }
    const slash = fs.readFileSync(path.join(SWARM_DIR, 'slashSwarm.ts'), 'utf8');
    expect(slash).toContain('parseSwarmCommand');
  });

  it('keeps swarm API modules free of removed graph RPC usage in the store', () => {
    const store = fs.readFileSync(path.join(ROOT, 'frontend/src/stores/swarmStore.ts'), 'utf8');
    expect(store).not.toContain('getSwarmGraph');
  });
});

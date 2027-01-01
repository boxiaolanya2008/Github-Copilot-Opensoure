import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function row(index: string, id: string): string | undefined {
  return index.split('\n').find((line) => new RegExp(`^\\|\\s*${id}\\s*\\|`).test(line));
}

describe('S14 swarm documentation conventions', () => {
  it('ships research and subsystem docs for S102', () => {
    for (const rel of ['docs/research/102-swarm-orchestration.md', 'docs/subsystems/102-swarm-orchestration.md']) {
      expect(fs.existsSync(path.join(ROOT, rel)), rel).toBe(true);
    }
    const research = read('docs/research/102-swarm-orchestration.md');
    expect(research).toContain('swarm-orchestration');
    expect(research).toContain('/swarm');
    expect(research).toContain('parseSwarmCommand');
    expect(research).toContain('swarm_start');
    expect(research).toContain('swarm_abort');
    expect(research).toContain('SWARM_COMMANDS');
    expect(research).toContain('spawn_subagent');
    expect(research).toContain('send_agent_message');
    expect(research).toContain('list_agents');
    expect(research).toContain('wait_agent');
    expect(research).toContain('cancel_agent');
    expect(research).toContain('SwarmPanel');
    expect(research).toContain('SwarmGraph');
    expect(research).toContain('SwarmDrawer');
    expect(research).toContain('SessionWorkspaceTree');
    expect(research).toContain('swarmTools.ts');
    expect(research).toContain('swarm_updated');

    const subsystem = read('docs/subsystems/102-swarm-orchestration.md');
    expect(subsystem).toContain('swarm-orchestration');
    expect(subsystem).toContain('102-swarm-orchestration.md');
    expect(subsystem).toContain('SwarmManager');
    expect(subsystem).toContain('swarmStore');
    expect(subsystem).toContain('SWARM_COMMANDS');
  });

  it('registers S102 in tools/audit-coverage.mjs DOMAINS', () => {
    const audit = read('tools/audit-coverage.mjs');
    expect(audit).toContain("[102, 'swarm-orchestration', '多子代理编排模式（/swarm）']");
  });

  it('lists S102 as complete in docs/INDEX.md and docs/COVERAGE.md with no missing domain', () => {
    const index = read('docs/INDEX.md');
    const coverage = read('docs/COVERAGE.md');
    const indexRow = row(index, 'S102');
    expect(indexRow).toBeDefined();
    expect(indexRow).toContain('research/102-swarm-orchestration.md');
    expect(indexRow).toContain('subsystems/102-swarm-orchestration.md');
    expect(indexRow).toContain('| complete |');
    expect(row(coverage, 'R102')).toContain('complete');
    expect(index).toMatch(/领域登记表（S01–S\d+）/);
    expect(index).not.toMatch(/missing [1-9]/);
    expect(coverage).not.toMatch(/missing [1-9]/);
  });

  it('ships CHANGELOG 3.13.0 ahead of 3.12.0', () => {
    const changelog = read('CHANGELOG.md');
    expect(changelog).toContain('## [3.13.0] - 2027-01-01');
    expect(changelog).toContain('swarm-orchestration');
    expect(changelog).toContain('102-swarm-orchestration.md');
    expect(changelog).toContain('spawn_subagent');
    expect(changelog).toContain('SwarmPanel');
    expect(changelog.indexOf('## [3.13.0]')).toBeLessThan(changelog.indexOf('## [3.12.0]'));
  });

  it('documents swarm mode in README.md and README-ZH.md without reordering existing sections', () => {
    const en = read('README.md');
    expect(en).toContain('## Swarm mode');
    expect(en).toContain('/swarm');
    expect(en).toContain('docs/research/102-swarm-orchestration.md');
    expect(en.indexOf('## Swarm mode')).toBeLessThan(en.indexOf('## Round 18 changes'));
    const zh = read('README-ZH.md');
    expect(zh).toContain('## Swarm 模式');
    expect(zh).toContain('/swarm');
    expect(zh).toContain('docs/research/102-swarm-orchestration.md');
    expect(zh.indexOf('## Swarm 模式')).toBeLessThan(zh.indexOf('## 第十八轮变更'));
  });

  it('ships the unified features/swarm module README owned by S14', () => {
    const readme = read('frontend/src/features/swarm/README.md');
    for (const name of [
      'slashSwarm.ts',
      'api.ts',
      'SwarmAgentList.tsx',
      'SwarmAgentChat.tsx',
      'SwarmPanel.tsx',
      'swarmLayout.ts',
      'SwarmGraph.tsx',
      'SwarmDrawer.tsx',
      'swarmStore.ts',
      'SwarmTools.tsx',
      'SessionWorkspaceTree.tsx',
    ]) {
      expect(readme, name).toContain(name);
    }
    expect(read('docs/subsystems/102-swarm-orchestration.md')).toContain('frontend/src/features/swarm/README.md');
  });

  it('keeps required repository convention files', () => {
    for (const rel of [
      'LICENSE',
      'README.md',
      'README-ZH.md',
      'AGENTS.md',
      'CLAUDE.md',
      'CHANGELOG.md',
      'docs/INDEX.md',
      'docs/COVERAGE.md',
      'tools/audit-coverage.mjs',
    ]) {
      expect(fs.existsSync(path.join(ROOT, rel)), rel).toBe(true);
    }
    expect(read('CLAUDE.md').trim()).toBe('@../AGENTS.md');
  });
});

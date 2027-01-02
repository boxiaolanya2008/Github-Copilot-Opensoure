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

const TOOL_NAMES = ['spawn_subagent', 'send_agent_message', 'list_agents', 'wait_agent', 'cancel_agent'];

describe('S14 sub-agent documentation conventions', () => {
  it('ships research and subsystem docs for S102 describing automatic sub-agents', () => {
    for (const rel of ['docs/research/102-swarm-orchestration.md', 'docs/subsystems/102-swarm-orchestration.md']) {
      expect(fs.existsSync(path.join(ROOT, rel)), rel).toBe(true);
    }
    const research = read('docs/research/102-swarm-orchestration.md');
    for (const name of TOOL_NAMES) {
      expect(research, `research missing ${name}`).toContain(name);
    }
    expect(research).toContain('SWARM_MAIN_PROMPT');
    expect(research).toContain('SWARM_SUBAGENT_PROMPT');
    expect(research).toContain('swarmRole');

    const subsystem = read('docs/subsystems/102-swarm-orchestration.md');
    for (const name of TOOL_NAMES) {
      expect(subsystem, `subsystem missing ${name}`).toContain(name);
    }
    expect(subsystem).toContain('SWARM_MAIN_PROMPT');
    expect(subsystem).toContain('SWARM_SUBAGENT_PROMPT');
  });

  it('registers S102 in tools/audit-coverage.mjs DOMAINS', () => {
    const audit = read('tools/audit-coverage.mjs');
    expect(audit).toMatch(/\[102,\s*'swarm-orchestration',\s*'[^']+'\]/);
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

  it('records the sub-agent change in CHANGELOG without requiring old swarm UI copy', () => {
    const changelog = read('CHANGELOG.md');
    expect(changelog).toMatch(/^## \[3\.14\.0\]/m);
    expect(changelog).toContain('spawn_subagent');
    const latest = changelog.indexOf('## [3.14.0]');
    const previous = changelog.indexOf('## [3.13.0]');
    if (previous >= 0) expect(latest).toBeLessThan(previous);
  });

  it('documents sub-agents in README.md and README-ZH.md without reordering existing sections', () => {
    const en = read('README.md');
    expect(en).toContain('## Sub-agents');
    expect(en).toContain('docs/research/102-swarm-orchestration.md');
    const zh = read('README-ZH.md');
    expect(zh).toContain('## 子代理');
    expect(zh).toContain('docs/research/102-swarm-orchestration.md');
  });

  it('ships the sub-agent module README in features/swarm', () => {
    const readme = read('frontend/src/features/swarm/README.md');
    for (const name of ['api.ts', 'swarmStore.ts', 'SwarmTools.tsx']) {
      expect(readme, name).toContain(name);
    }
    expect(readme).not.toContain('SwarmWorkbench.tsx');
    expect(readme).not.toContain('SwarmArtifactPreview.tsx');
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

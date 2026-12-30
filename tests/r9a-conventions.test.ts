import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function listDocs(dir: string, prefix: string): string[] {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return [];
  return fs.readdirSync(abs).filter((file) => file.startsWith(`${prefix}-`) && file.endsWith('.md'));
}

const ROUND_NINE_DOMAINS = [
  {
    id: 94,
    slugs: ['auth-ui-redesign', 'login-redesign', 'model-providers-ui', 'settings-sidebar', 'session-status-bar'],
  },
  { id: 95, slugs: ['r9b-conversation-composer'] },
  { id: 96, slugs: ['r9c-pr-titlebar'] },
];

describe('round-9 documentation conventions', () => {
  it('registers S94, S95 and S96 in tools/audit-coverage.mjs DOMAINS', () => {
    const audit = read('tools/audit-coverage.mjs');
    for (const domain of ROUND_NINE_DOMAINS) {
      expect(audit).toContain(`[${domain.id},`);
      for (const slug of domain.slugs) expect(audit).toContain(`'${slug}'`);
    }
  });

  it('lists S94, S95 and S96 in docs/INDEX.md and docs/COVERAGE.md', () => {
    const index = read('docs/INDEX.md');
    expect(index).toMatch(/领域登记表（S01–S\d+）/);
    const coverage = read('docs/COVERAGE.md');
    for (const domain of ROUND_NINE_DOMAINS) {
      const code = String(domain.id).padStart(2, '0');
      expect(index).toContain(`| S${code} | redo-${code} |`);
      expect(coverage).toContain(`| R${code} | redo-${code} |`);
    }
    expect(index).toContain('S94 | redo-94 | 第九轮 A 域');
    expect(index).toContain('S95 | redo-95 | 第九轮 B 域');
    expect(index).toContain('S96 | redo-96 | 第九轮 C 域');
  });

  it('indexes round-9 research and subsystem docs whenever they are present', () => {
    const index = read('docs/INDEX.md');
    // Peer workers land the 94–96 documents on parallel branches; before merge there may be none.
    for (const domain of ROUND_NINE_DOMAINS) {
      const code = String(domain.id).padStart(2, '0');
      for (const dir of ['docs/research', 'docs/subsystems']) {
        for (const file of listDocs(dir, code)) {
          expect(index, `${dir}/${file}`).toContain(`${dir.replace('docs/', '')}/${file}`);
        }
      }
    }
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

  it('keeps module README files for the touched modules', () => {
    for (const rel of [
      'backend/README.md',
      'frontend/README.md',
      'shared/README.md',
      'desktop/README.md',
      'docs/README.md',
      'tests/README.md',
      'tools/README.md',
      'scripts/README.md',
    ]) {
      expect(fs.existsSync(path.join(ROOT, rel)), rel).toBe(true);
    }
  });
});

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

describe('round-8 documentation conventions', () => {
  it('registers domains S74–S89 in docs/INDEX.md', () => {
    const index = read('docs/INDEX.md');
    expect(index).toMatch(/领域登记表（S01–S\d+）/);
    for (let id = 74; id <= 89; id += 1) {
      const code = `S${id}`;
      expect(index).toContain(`| ${code} | redo-${id} |`);
    }
    expect(index).toContain('S74 | redo-74 | 流式工具参数增量');
    expect(index).toContain('S75 | redo-75 | 写入/编辑文件逐行实时 diff');
    expect(index).toContain('S76 | redo-76 | SSE 逐 token 平滑输出');
    expect(index).toContain('S77 | redo-77 | 工具调用分组头与折叠');
    expect(index).toContain('S78 | redo-78 | 时间线左侧连接线');
    expect(index).toContain('S79 | redo-79 | View 卡片');
    expect(index).toContain('S80 | redo-80 | Bash / PowerShell 卡片');
    expect(index).toContain('S81 | redo-81 | ToolCodeView 代码视图组件');
    expect(index).toContain('S82 | redo-82 | 工具卡片外壳 ToolCardShell');
    expect(index).toContain('S83 | redo-83 | 工具卡片标题与 Thought for 行');
    expect(index).toContain('S84 | redo-84 | 流式消息平滑渲染');
    expect(index).toContain('S85 | redo-85 | 第八轮视觉 QA');
    expect(index).toContain('S86 | redo-86 | 原版工具卡片 UI 调研');
    expect(index).toContain('S87 | redo-87 | 工具卡片折叠状态管理');
    expect(index).toContain('S88 | redo-88 | 行 diff 算法（lineDiff）');
    expect(index).toContain('S89 | redo-89 | 流式 UI 与第八轮流式测试');
  });

  it('records round-8 domains in tools/audit-coverage.mjs and docs/COVERAGE.md', () => {
    const audit = read('tools/audit-coverage.mjs');
    for (const slug of [
      'streaming-tool-args',
      'tool-stream-frontend',
      'write-diff-live',
      'sse-smooth',
      'tool-groups',
      'tree-line',
      'view-card',
      'bash-card',
      'tool-code-view',
      'tool-card-shell',
      'tool-titles',
      'smooth-render',
      'visual-qa-round8',
      'original-tool-ui',
      'tool-disclosure',
      'line-diff',
      'streaming-ui',
    ]) {
      expect(audit).toContain(`'${slug}'`);
    }
    const coverage = read('docs/COVERAGE.md');
    expect(coverage).toContain('R74');
    expect(coverage).toContain('R89');
  });

  it('keeps legacy round-5 docs under S56 after adding colliding round-8 slugs', () => {
    const index = read('docs/INDEX.md');
    const s56 = index.split('\n').find((line) => line.startsWith('| S56 |'));
    expect(s56).toBeDefined();
    expect(s56).toContain('research/56-bash-card.md');
    expect(s56).toContain('subsystems/56-tool-card-shell.md');
    const s80 = index.split('\n').find((line) => line.startsWith('| S80 |'));
    expect(s80).toBeDefined();
    expect(s80).not.toContain('56-bash-card.md');
  });

  it('ships CHANGELOG 3.8.0 with the round-8 summary', () => {
    const changelog = read('CHANGELOG.md');
    expect(changelog).toContain('## [3.8.0] - 2026-12-30');
    expect(changelog).toContain('写入/编辑文件逐行实时 diff');
    expect(changelog).toContain('流式工具参数增量');
    expect(changelog).toContain('SSE 逐 token 平滑输出');
    expect(changelog).toContain('工具调用分组头与折叠');
    expect(changelog).toContain('时间线左侧连接线');
    expect(changelog).toContain('Thought for');
    expect(changelog).toContain('ToolCodeView');
    expect(changelog).toContain('lineDiff');
    expect(changelog).toContain('ToolCardShell');
    expect(changelog).toContain('流式消息平滑渲染');
    expect(changelog).toContain('第八轮视觉 QA');
  });

  it('documents round-8 behavior in README.md and README-ZH.md', () => {
    const readme = read('README.md');
    expect(readme).toContain('## Round 8 changes');
    expect(readme).toContain('Live diff');
    expect(readme).toContain('Streaming tool arguments');
    expect(readme).toContain('Smooth SSE output');
    expect(readme).toContain('ToolCardShell');
    expect(readme).toContain('ToolCodeView');
    expect(readme).toContain('lineDiff');
    const readmeZh = read('README-ZH.md');
    expect(readmeZh).toContain('## 第八轮变更');
    expect(readmeZh).toContain('逐行实时 diff');
    expect(readmeZh).toContain('SSE 逐 token 平滑输出');
    expect(readmeZh).toContain('ToolCardShell');
    expect(readmeZh).toContain('ToolCodeView');
    expect(readmeZh).toContain('lineDiff');
  });

  it('keeps required repository convention files and version', () => {
    for (const rel of [
      'LICENSE',
      'README.md',
      'README-ZH.md',
      'AGENTS.md',
      'CHANGELOG.md',
      'docs/INDEX.md',
      'docs/COVERAGE.md',
      'docs/ISSUES.md',
      'docs/PR.md',
      'tools/audit-coverage.mjs',
      'package.json',
    ]) {
      expect(fs.existsSync(path.join(ROOT, rel)), rel).toBe(true);
    }
    expect(read('CLAUDE.md').trim()).toBe('@../AGENTS.md');
    expect(JSON.parse(read('package.json')).version).toBe('3.13.0');
  });

  it('logs the round-8 conventions task in ISSUES.md and PR.md', () => {
    expect(read('docs/ISSUES.md')).toContain('R8-16');
    expect(read('docs/PR.md')).toContain('R8-16');
  });
});

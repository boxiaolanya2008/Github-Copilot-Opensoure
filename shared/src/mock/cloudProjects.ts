import { daysAgo, hoursAgo } from './helpers';
import type { MockCloudProject } from './types';

export function createCloudProjectsMock(): MockCloudProject[] {
  return [
    {
      id: 'cp-1t-code-docs',
      name: '1t-code 文档校对',
      repoId: 'repo-1t-code',
      agent: 'docs-reviewer',
      status: 'running',
      environment: 'cloud',
      branch: 'docs/mock-seed',
      goals: [
        '检查 docs/subsystems 下所有文档的链接与章节完整性',
        '为缺少 README.md 的子模块生成占位说明',
        '汇总待办到 docs/ISSUES.md',
      ],
      settings: { autoMerge: false, maxParallelTasks: 2, notifyOnFailure: true },
      lastActivityAt: hoursAgo(0.5),
      createdAt: daysAgo(5, 3),
    },
    {
      id: 'cp-1t-code-tests',
      name: '1t-code 测试补齐',
      repoId: 'repo-1t-code',
      agent: 'test-engineer',
      status: 'needs-attention',
      environment: 'codespace',
      branch: 'test/mock-seed-coverage',
      goals: ['为 shared/src/mock 各工厂编写确定性测试', '运行 npm test 并修复失败用例'],
      settings: { autoMerge: true, maxParallelTasks: 3, notifyOnFailure: true },
      lastActivityAt: hoursAgo(3),
      createdAt: daysAgo(2, 1),
    },
    {
      id: 'cp-hello-world-refresh',
      name: 'hello-world README 更新',
      repoId: 'repo-hello-world',
      agent: 'doc-writer',
      status: 'completed',
      environment: 'cloud',
      branch: 'copilot/readme-refresh',
      goals: ['补充中文快速开始', '修正过期徽章链接'],
      settings: { autoMerge: false, maxParallelTasks: 1, notifyOnFailure: false },
      lastActivityAt: daysAgo(1, 6),
      createdAt: daysAgo(6, 2),
    },
    {
      id: 'cp-spoon-knife-pages',
      name: 'Spoon-Knife Pages 修复',
      repoId: 'repo-spoon-knife',
      agent: 'build-fixer',
      status: 'idle',
      environment: 'self-hosted',
      branch: 'pages-demo',
      goals: ['修复 GitHub Pages base path 配置'],
      settings: { autoMerge: true, maxParallelTasks: 1, notifyOnFailure: true },
      lastActivityAt: daysAgo(1, 4),
      createdAt: daysAgo(4, 5),
    },
  ];
}

import { daysAgo, hoursAgo } from './helpers';
import type { MockOfficeDocument } from './types';

export function createOfficeDocumentsMock(): MockOfficeDocument[] {
  return [
    {
      id: 'doc-release-notes',
      kind: 'word',
      title: 'Copilot Desktop 0.4.0 发布说明',
      fileName: 'release-0.4.0.docx',
      owner: 'octocat',
      icon: '/canvas-icons/word.svg',
      createdAt: daysAgo(4, 2),
      updatedAt: hoursAgo(9),
      sections: [
        {
          heading: '版本亮点',
          body: '新增 Spaces 画布与 MCP 工具面板；会话支持增量流式回复；空间小组件可直接引用 PR 与 Issue。',
        },
        {
          heading: '改进',
          body: '调整分栏时保留终端会话；扩展市场搜索不区分大小写；工作流日志补充时间戳与耗时。',
        },
        {
          heading: '修复',
          body: '修复窗口缩放后 Space 画布未重新布局的问题；修复 GitHub Pages 部署 base path 配置。',
        },
      ],
    },
    {
      id: 'sheet-weekly-metrics',
      kind: 'excel',
      title: '周度开发指标',
      fileName: 'weekly-metrics.xlsx',
      owner: 'octocat',
      icon: '/canvas-icons/excel.svg',
      createdAt: daysAgo(6, 2),
      updatedAt: hoursAgo(7),
      sheets: [
        {
          name: 'Weekly',
          columns: ['Date', 'Sessions', 'Messages', 'Additions', 'Deletions', 'Reviews', 'Net Lines'],
          rows: [
            ['2026-12-22', 6, 34, 280, 64, 2, 216],
            ['2026-12-23', 8, 52, 412, 120, 3, 292],
            ['2026-12-24', 4, 19, 155, 38, 1, 117],
            ['2026-12-25', 1, 4, 22, 6, 0, 16],
            ['2026-12-26', 0, 0, 0, 0, 0, 0],
            ['2026-12-27', 2, 9, 74, 16, 0, 58],
            ['2026-12-28', 7, 41, 336, 92, 3, 244],
          ],
          formulas: {
            'B9': '=SUM(B2:B8)',
            'C9': '=SUM(C2:C8)',
            'D9': '=SUM(D2:D8)',
            'E9': '=SUM(E2:E8)',
            'F9': '=SUM(F2:F8)',
            'G9': '=SUM(G2:G8)',
          },
        },
        {
          name: 'Targets',
          columns: ['Metric', 'Target', 'Actual'],
          rows: [
            ['Sessions', 25, 28],
            ['Reviews', 8, 9],
            ['Merged PRs', 3, 4],
          ],
          formulas: {},
        },
      ],
    },
    {
      id: 'deck-release-highlights',
      kind: 'powerpoint',
      title: '0.4.0 版本亮点',
      fileName: 'release-highlights.pptx',
      owner: 'octocat',
      icon: '/canvas-icons/powerpoint.svg',
      createdAt: daysAgo(3, 1),
      updatedAt: daysAgo(1, 3),
      slides: [
        {
          id: 'slide-1',
          title: 'Copilot Desktop 0.4.0',
          bullets: ['Spaces & 画布', 'MCP 工具面板', '流式会话回复'],
          notes: '开场 30 秒：介绍本季度三个核心主题。',
        },
        {
          id: 'slide-2',
          title: 'Spaces：把工作放在一个视图里',
          bullets: ['PR、Issue、贡献热力图小组件', 'Word / Excel / PowerPoint 文档画布', '一键从画布继续会话'],
          notes: '演示 Space 拖拽布局与画布切换。',
        },
        {
          id: 'slide-3',
          title: '下一步',
          bullets: ['云端项目代理', '工作流定时触发', '多账户切换'],
          notes: '收集反馈后确定 0.5 优先级。',
        },
      ],
    },
  ];
}

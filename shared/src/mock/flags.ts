import { daysAgo, hoursAgo } from './helpers';
import type { MockFeatureFlag } from './types';

export function createFeatureFlagsMock(): MockFeatureFlag[] {
  return [
    {
      key: 'sessions.streaming',
      value: true,
      rollout: 100,
      description: '以增量事件推送助手回复，而不是等待整条消息结束。',
      source: 'remote',
      updatedAt: daysAgo(8, 2),
    },
    {
      key: 'workspaces.terminal-persist',
      value: true,
      rollout: 75,
      description: '调整分栏时保留 PTY 句柄，避免终端重连。',
      source: 'remote',
      updatedAt: daysAgo(5, 4),
    },
    {
      key: 'spaces.canvas.office',
      value: true,
      rollout: 50,
      description: '启用 Word / Excel / PowerPoint 文档画布。',
      source: 'remote',
      updatedAt: daysAgo(3, 1),
    },
    {
      key: 'extensions.mcp.marketplace',
      value: true,
      rollout: 100,
      description: '在扩展视图中展示 MCP 服务器市场与一键安装。',
      source: 'remote',
      updatedAt: daysAgo(12, 6),
    },
    {
      key: 'workflows.cloud-projects',
      value: true,
      rollout: 60,
      description: '允许将 Workflow 绑定到云端项目与代理目标。',
      source: 'remote',
      updatedAt: daysAgo(6, 3),
    },
    {
      key: 'experiments.agent-merge-updates',
      value: false,
      rollout: 10,
      description: '实验性：会话合并后自动同步后续更新。',
      source: 'override',
      updatedAt: hoursAgo(9),
    },
    {
      key: 'telemetry.verbose-diagnostics',
      value: false,
      rollout: 0,
      description: '记录更详细的传输与性能诊断事件。',
      source: 'local',
      updatedAt: daysAgo(20, 5),
    },
  ];
}

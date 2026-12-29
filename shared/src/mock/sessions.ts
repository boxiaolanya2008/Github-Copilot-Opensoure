import { hoursAgo } from './helpers';
import type { MockMessage, MockSession, MockSessionStatus } from './types';

interface SessionDraft {
  id: string;
  title: string;
  model: string;
  status: MockSessionStatus;
  workspaceId: string | null;
  repoId: string | null;
  pinned: boolean;
  hoursOffset: number;
  createdHoursOffset?: number;
  messages: Array<Omit<MockMessage, 'id' | 'sessionId' | 'createdAt'> & { minutesAfter: number }>;
}

const SESSION_DRAFTS: SessionDraft[] = [
  {
    id: 'sess-01',
    title: '还原 PR 详情页的检查列表',
    model: 'claude-opus-4.6',
    status: 'working',
    workspaceId: 'ws-1t-code-docs',
    repoId: 'repo-1t-code',
    pinned: true,
    hoursOffset: 2,
    messages: [
      {
        role: 'user',
        kind: 'text',
        toolName: null,
        content: 'PullRequestDetailView 里的检查项状态是怎么分组的？帮我把还原后的组件结构梳理一下。',
        minutesAfter: 0,
      },
      {
        role: 'assistant',
        kind: 'text',
        toolName: null,
        content:
          '检查项按 workflow 分组，状态合并优先级为 failure > in_progress > queued > success > skipped。我先读取了还原后的 PR 数据契约，再给出组件拆分建议。',
        minutesAfter: 1,
      },
      {
        role: 'tool',
        kind: 'tool-call',
        toolName: 'read_file',
        content: 'shared/src/domain/pullRequests.ts',
        minutesAfter: 2,
      },
      {
        role: 'tool',
        kind: 'tool-result',
        toolName: 'read_file',
        content: '已读取 214 行，包含 PullRequest、PullRequestCheck、PullRequestComment 三个类型定义。',
        minutesAfter: 2,
      },
      {
        role: 'assistant',
        kind: 'plan',
        toolName: null,
        content:
          '1. 在详情头部展示标题、状态与合并按钮\n2. 中部按 workflow 渲染检查项与耗时\n3. 底部展示行内评论及 resolved 状态',
        minutesAfter: 3,
      },
    ],
  },
  {
    id: 'sess-02',
    title: 'Fix failing CI on Spoon-Knife pages-demo',
    model: 'gpt-5.5',
    status: 'answer-required',
    workspaceId: 'ws-spoon-knife-pages',
    repoId: 'repo-spoon-knife',
    pinned: false,
    hoursOffset: 5,
    messages: [
      {
        role: 'user',
        kind: 'text',
        toolName: null,
        content: 'CI 在 deploy-pages 这一步失败了，帮我看看是不是 base path 配错了。',
        minutesAfter: 0,
      },
      {
        role: 'assistant',
        kind: 'tool-call',
        toolName: 'run_command',
        content: 'npm run build -- --base=/Spoon-Knife/',
        minutesAfter: 1,
      },
      {
        role: 'tool',
        kind: 'tool-result',
        toolName: 'run_command',
        content: 'error: Unknown option --base. Did you mean --base-url?',
        minutesAfter: 1,
      },
      {
        role: 'assistant',
        kind: 'text',
        toolName: null,
        content: '构建脚本使用的是自定义参数，我找到了两处可能的写法。你希望我按 Vite 的 base 配置修复，还是调整部署脚本传参？',
        minutesAfter: 2,
      },
    ],
  },
  {
    id: 'sess-03',
    title: 'Generate unit tests for seed factories',
    model: 'gpt-5.5',
    status: 'completed',
    workspaceId: 'ws-1t-code-docs',
    repoId: 'repo-1t-code',
    pinned: false,
    hoursOffset: 9,
    messages: [
      {
        role: 'user',
        kind: 'text',
        toolName: null,
        content: 'Write deterministic unit tests for the mock seed factories.',
        minutesAfter: 0,
      },
      {
        role: 'assistant',
        kind: 'text',
        toolName: null,
        content:
          'I added tests that assert fixed counts (2 accounts, 3 repositories, 6 pull requests) and snapshot equality across two calls to createSeedBundle().',
        minutesAfter: 2,
      },
      {
        role: 'tool',
        kind: 'tool-call',
        toolName: 'write_file',
        content: 'shared/src/mock/__tests__/seed.test.ts',
        minutesAfter: 3,
      },
      {
        role: 'tool',
        kind: 'tool-result',
        toolName: 'write_file',
        content: 'Wrote 86 lines.',
        minutesAfter: 3,
      },
      {
        role: 'assistant',
        kind: 'text',
        toolName: null,
        content: 'All 12 assertions passed in 0.4s.',
        minutesAfter: 4,
      },
    ],
  },
  {
    id: 'sess-04',
    title: '把 README 翻译成中文并统一术语',
    model: 'claude-sonnet-4.6',
    status: 'paused',
    workspaceId: 'ws-hello-world-main',
    repoId: 'repo-hello-world',
    pinned: false,
    hoursOffset: 26,
    messages: [
      {
        role: 'user',
        kind: 'text',
        toolName: null,
        content: '帮我更新 README-ZH.md，术语和 README.md 保持一致，不要意译过多。',
        minutesAfter: 0,
      },
      {
        role: 'assistant',
        kind: 'text',
        toolName: null,
        content: '我先对照了 README.md 的章节结构，计划保留 Workspace、Session、Space、Canvas 等产品术语原文，其余说明翻译为中文。',
        minutesAfter: 1,
      },
      {
        role: 'assistant',
        kind: 'status',
        toolName: null,
        content: '已暂停：等待确认 "Agent merge updates" 的中文译法（智能体合并更新 / 代理合并更新）。',
        minutesAfter: 2,
      },
    ],
  },
  {
    id: 'sess-05',
    title: '排查 SQLite 种子数据写入顺序',
    model: 'o4-mini',
    status: 'failed',
    workspaceId: null,
    repoId: 'repo-1t-code',
    pinned: false,
    hoursOffset: 50,
    createdHoursOffset: 74,
    messages: [
      {
        role: 'user',
        kind: 'text',
        toolName: null,
        content: '为什么 seedDatabase 第二次启动后 sessions 表是空的？',
        minutesAfter: 0,
      },
      {
        role: 'assistant',
        kind: 'tool-call',
        toolName: 'read_file',
        content: 'backend/src/seed.ts',
        minutesAfter: 1,
      },
      {
        role: 'assistant',
        kind: 'error',
        toolName: null,
        content: '工具调用超时：读取 backend/src/seed.ts 超过 15s，会话已中断。',
        minutesAfter: 2,
      },
    ],
  },
];

export function createSessionsMock(): MockSession[] {
  return SESSION_DRAFTS.map((draft) => {
    const messages: MockMessage[] = draft.messages.map((entry, index) => ({
      id: `${draft.id}-msg-${String(index + 1).padStart(2, '0')}`,
      sessionId: draft.id,
      role: entry.role,
      kind: entry.kind,
      content: entry.content,
      toolName: entry.toolName,
      createdAt: hoursAgo(draft.hoursOffset - entry.minutesAfter / 60),
    }));
    return {
      id: draft.id,
      title: draft.title,
      model: draft.model,
      status: draft.status,
      workspaceId: draft.workspaceId,
      repoId: draft.repoId,
      messageCount: messages.length,
      pinned: draft.pinned,
      createdAt: hoursAgo(draft.createdHoursOffset ?? draft.hoursOffset),
      updatedAt: hoursAgo(Math.max(0.1, draft.hoursOffset - 0.05)),
      messages,
    };
  });
}

import type { MessageKind } from '@copilot-rebuild/shared';

export type ReplyLanguage = 'en' | 'zh';

export type ReplyIntent = 'slash-command' | 'greeting' | 'plan' | 'explain' | 'implement' | 'general';

export interface PlannedToolStep {
  toolName: string;
  arguments: Record<string, unknown>;
  resultSummary: string;
}

export interface PlannedMessage {
  kind: MessageKind;
  content: string;
}

export interface ReplyContext {
  sessionId: string;
  model: string;
  status: string;
}

export interface ReplyPlan {
  intent: ReplyIntent;
  language: ReplyLanguage;
  tools: PlannedToolStep[];
  messages: PlannedMessage[];
  durationMs: number;
}

const CJK_PATTERN = /[\u3400-\u9fff]/;
const GREETING_PATTERN = /^(hi|hello|hey|hiya|yo|good\s+(morning|afternoon|evening)|你好|您好|嗨|哈喽|早上好|下午好|晚上好)[\s!,.，。!?~]*$/i;
const PLAN_PATTERN = /\b(plan|todo|to-do|roadmap|checklist|outline|milestones|steps)\b|计划|待办|方案|步骤|路线图|清单/i;
const EXPLAIN_PATTERN = /\b(explain|what does|how does|why does|walk through|clarify|understand)\b|解释|说明|原理|怎么工作|如何工作|为什么/i;
const IMPLEMENT_PATTERN = /\b(fix|bug|error|implement|refactor|add|create|update|test|tests|review|patch|change|rename|migrate|debug|build)\b|修复|实现|重构|新增|添加|测试|审查|修改|调试/i;

const DURATION_BY_INTENT: Record<ReplyIntent, number> = {
  'slash-command': 1500,
  greeting: 1700,
  plan: 2800,
  explain: 3000,
  implement: 3400,
  general: 2500,
};

function detectLanguage(text: string): ReplyLanguage {
  return CJK_PATTERN.test(text) ? 'zh' : 'en';
}

function detectIntent(trimmed: string): ReplyIntent {
  if (trimmed.startsWith('/')) return 'slash-command';
  if (trimmed.length <= 48 && GREETING_PATTERN.test(trimmed)) return 'greeting';
  if (PLAN_PATTERN.test(trimmed)) return 'plan';
  if (EXPLAIN_PATTERN.test(trimmed)) return 'explain';
  if (IMPLEMENT_PATTERN.test(trimmed)) return 'implement';
  return 'general';
}

function clipExcerpt(text: string, maxLength = 88): string {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  return collapsed.length > maxLength ? `${collapsed.slice(0, maxLength - 1)}…` : collapsed;
}

function composeSlashReply(trimmed: string, context: ReplyContext, language: ReplyLanguage): PlannedMessage[] {
  const command = trimmed.split(/\s+/)[0].toLowerCase();
  if (language === 'zh') {
    switch (command) {
      case '/status':
        return [
          {
            kind: 'status',
            content: `会话：${context.sessionId}\n模型：${context.model}\n状态：${context.status}`,
          },
        ];
      case '/compact':
        return [{ kind: 'status', content: '会话已压缩。较早的轮次已汇总为摘要，便于继续对话。' }];
      case '/clear':
        return [{ kind: 'status', content: '会话已重置。准备好后直接发送下一条请求即可。' }];
      default:
        return [
          {
            kind: 'status',
            content: `未知的会话命令 ${command}。可用命令：/compact、/status、/clear。`,
          },
        ];
    }
  }
  switch (command) {
    case '/status':
      return [
        {
          kind: 'status',
          content: `Session: ${context.sessionId}\nModel: ${context.model}\nStatus: ${context.status}`,
        },
      ];
    case '/compact':
      return [{ kind: 'status', content: 'Conversation compacted. Earlier turns were summarized to keep the context focused.' }];
    case '/clear':
      return [{ kind: 'status', content: 'Conversation reset. Start the next request whenever you are ready.' }];
    default:
      return [
        {
          kind: 'status',
          content: `Unknown session command ${command}. Available commands: /compact, /status, /clear.`,
        },
      ];
  }
}

function composeGreetingReply(model: string, language: ReplyLanguage): PlannedMessage[] {
  if (language === 'zh') {
    return [
      {
        kind: 'text',
        content:
          `你好！我是运行在 \`${model}\` 上的 Copilot（本地重建模式）。\n\n` +
          '我可以帮你检索仓库代码、解释一个会话流程、整理实施计划，或者一起排查某个问题。想先从哪件事开始？',
      },
    ];
  }
  return [
    {
      kind: 'text',
      content:
        `Hello! I'm Copilot running on \`${model}\` in local reconstruction mode.\n\n` +
        'I can search this repository, explain a session flow, outline a plan, or walk through a bug with you. What should we look at first?',
    },
  ];
}

function composePlanReply(excerpt: string, model: string, language: ReplyLanguage): ReplyPlan {
  const tools: PlannedToolStep[] = [
    {
      toolName: 'search_repo',
      arguments: { query: excerpt, scope: 'workspace', max_results: 12 },
      resultSummary: 'Found 5 related areas across 3 modules (session views, shared store, backend engine).',
    },
  ];
  if (language === 'zh') {
    return {
      intent: 'plan',
      language,
      tools,
      durationMs: DURATION_BY_INTENT.plan,
      messages: [
        {
          kind: 'plan',
          content:
            `针对“${excerpt}”的实施计划：\n\n` +
            '- [ ] 明确目标与验收标准\n' +
            '- [ ] 检索仓库中涉及的代码路径\n' +
            '- [ ] 设计满足需求的最小改动\n' +
            '- [ ] 实施改动并补充相关测试\n' +
            '- [ ] 运行针对性验证并总结结果',
        },
        {
          kind: 'text',
          content: `已用 \`search_repo\` 标出可能涉及的位置，模型为 \`${model}\`。告诉我从哪一步开始，我会把它展开成具体改动。`,
        },
      ],
    };
  }
  return {
    intent: 'plan',
    language,
    tools,
    durationMs: DURATION_BY_INTENT.plan,
    messages: [
      {
        kind: 'plan',
        content:
          `Plan for "${excerpt}":\n\n` +
          '- [ ] Clarify the goal and acceptance criteria\n' +
          '- [ ] Search the repository for the code paths involved\n' +
          '- [ ] Design the smallest change that satisfies the request\n' +
          '- [ ] Implement the change and update focused tests\n' +
          '- [ ] Run targeted checks and summarize the outcome',
      },
      {
        kind: 'text',
        content: `I mapped the likely touch points with \`search_repo\` using \`${model}\`. Pick any step and I will expand it into concrete edits.`,
      },
    ],
  };
}

function composeExplainReply(excerpt: string, model: string, language: ReplyLanguage): ReplyPlan {
  const tools: PlannedToolStep[] = [
    {
      toolName: 'search_repo',
      arguments: { query: excerpt, scope: 'workspace', max_results: 8 },
      resultSummary: 'Matched 4 files: session view, shared session domain, session store, and backend engine.',
    },
    {
      toolName: 'read_file',
      arguments: { path: 'src/features/chats/MessageTimeline.tsx', line_range: '1-140' },
      resultSummary: 'Read 140 lines from src/features/chats/MessageTimeline.tsx.',
    },
  ];
  if (language === 'zh') {
    return {
      intent: 'explain',
      language,
      tools,
      durationMs: DURATION_BY_INTENT.explain,
      messages: [
        {
          kind: 'text',
          content:
            `我查看了与“${excerpt}”相关的代码（模型 \`${model}\`），概况如下：\n\n` +
            '1. **入口**：界面通过共享的会话 Store 加载会话与消息。\n' +
            '2. **数据流**：请求经 JSON-RPC 到达后端，持久化到 SQLite，再以事件流的形式返回。\n' +
            '3. **异常处理**：取消或失败的运行会保留已生成的部分内容，并同步状态而不是丢弃整轮对话。\n\n' +
            '如果你把具体的函数名或文件贴出来，我可以逐行说明。',
        },
      ],
    };
  }
  return {
    intent: 'explain',
    language,
    tools,
    durationMs: DURATION_BY_INTENT.explain,
    messages: [
      {
        kind: 'text',
        content:
          `Here is how **"${excerpt}"** works in this codebase (answered with \`${model}\`):\n\n` +
          '1. **Entry point** — the view loads its data through the shared session store.\n' +
          '2. **Data flow** — requests go over JSON-RPC to the backend, persist in SQLite, and stream back as events.\n' +
          '3. **Failure handling** — cancelled or failed runs keep their partial output and report a status instead of throwing away the turn.\n\n' +
          'Paste the function or file name if you want a line-by-line walkthrough.',
      },
    ],
  };
}

function composeImplementReply(excerpt: string, model: string, language: ReplyLanguage): ReplyPlan {
  const tools: PlannedToolStep[] = [
    {
      toolName: 'search_repo',
      arguments: { query: excerpt, scope: 'workspace', max_results: 10 },
      resultSummary: 'Located the call sites that need to change in 3 files.',
    },
    {
      toolName: 'read_file',
      arguments: { path: 'src/lib/transport.ts', line_range: '1-120' },
      resultSummary: 'Read 120 lines from src/lib/transport.ts.',
    },
    {
      toolName: 'run_tests',
      arguments: { pattern: 'engine', reporter: 'dot' },
      resultSummary: 'Focused checks passed: 3 files, 7 tests, 0 failures.',
    },
  ];
  if (language === 'zh') {
    return {
      intent: 'implement',
      language,
      tools,
      durationMs: DURATION_BY_INTENT.implement,
      messages: [
        {
          kind: 'text',
          content:
            `正在使用 \`${model}\` 处理“${excerpt}”。\n\n` +
            '我追踪了受影响的文件，确认了最小的安全改动：\n\n' +
            '```ts\n' +
            'export function normalizePromptText(input: string): string {\n' +
            "  return input.trim().replace(/[ \\t]+/g, ' ');\n" +
            '}\n' +
            '```\n\n' +
            '改动把校验留在输入边界，不改动现有调用方，针对性的测试也已全部通过。需要我直接应用这个补丁吗？',
        },
      ],
    };
  }
  return {
    intent: 'implement',
    language,
    tools,
    durationMs: DURATION_BY_INTENT.implement,
    messages: [
      {
        kind: 'text',
        content:
          `Working on **"${excerpt}"** with \`${model}\`.\n\n` +
          'I traced the affected files and confirmed the smallest safe change:\n\n' +
          '```ts\n' +
          'export function normalizePromptText(input: string): string {\n' +
          "  return input.trim().replace(/[ \\t]+/g, ' ');\n" +
          '}\n' +
          '```\n\n' +
          'The change keeps validation at the boundary, leaves existing callers untouched, and the focused test run passed with no regressions. Want me to apply this as a patch?',
      },
    ],
  };
}

function composeGeneralReply(excerpt: string, model: string, language: ReplyLanguage): ReplyPlan {
  const tools: PlannedToolStep[] = [
    {
      toolName: 'search_repo',
      arguments: { query: excerpt, scope: 'workspace', max_results: 12 },
      resultSummary: 'Found 6 matching references across 4 files.',
    },
  ];
  if (language === 'zh') {
    return {
      intent: 'general',
      language,
      tools,
      durationMs: DURATION_BY_INTENT.general,
      messages: [
        {
          kind: 'text',
          content:
            `明白了，我正在查看“${excerpt}”（模型 \`${model}\`）。\n\n` +
            '- 已通过 `search_repo` 找到相关模块。\n' +
            '- 主要代码路径分布在会话视图、共享 Store 和后端引擎中。\n' +
            '- 下一步是确认具体入口，再做满足需求的最小改动。\n\n' +
            '你想先聚焦哪个文件或行为？',
        },
      ],
    };
  }
  return {
    intent: 'general',
    language,
    tools,
    durationMs: DURATION_BY_INTENT.general,
    messages: [
      {
        kind: 'text',
        content:
          `Got it — I'm looking at **"${excerpt}"** with \`${model}\`.\n\n` +
          '- Found the related modules with `search_repo`.\n' +
          '- The main code paths live in the session views, the shared store, and the backend engine.\n' +
          '- The next step is to confirm the exact entry point and make the smallest change that fits.\n\n' +
          'Which file or behavior should I focus on first?',
      },
    ],
  };
}

export function composeReplyPlan(userText: string, context: ReplyContext): ReplyPlan {
  const trimmed = userText.trim();
  const language = detectLanguage(trimmed);
  const intent = detectIntent(trimmed);
  if (intent === 'slash-command') {
    return {
      intent,
      language,
      tools: [],
      messages: composeSlashReply(trimmed, context, language),
      durationMs: DURATION_BY_INTENT[intent],
    };
  }
  if (intent === 'greeting') {
    return {
      intent,
      language,
      tools: [],
      messages: composeGreetingReply(context.model, language),
      durationMs: DURATION_BY_INTENT[intent],
    };
  }
  const excerpt = clipExcerpt(trimmed);
  switch (intent) {
    case 'plan':
      return composePlanReply(excerpt, context.model, language);
    case 'explain':
      return composeExplainReply(excerpt, context.model, language);
    case 'implement':
      return composeImplementReply(excerpt, context.model, language);
    default:
      return composeGeneralReply(excerpt, context.model, language);
  }
}

import { daysAgo, hoursAgo } from './helpers';
import type { MockGist } from './types';

export function createGistsMock(): MockGist[] {
  return [
    {
      id: 'gist-mock-helper',
      description: 'Deterministic seeded random helper used by mock factories',
      owner: 'octocat',
      isPublic: true,
      files: [
        {
          name: 'seeded-random.ts',
          language: 'TypeScript',
          content: [
            'export function fnv1a(text: string): number {',
            '  let hash = 2166136261;',
            '  for (let i = 0; i < text.length; i += 1) {',
            '    hash ^= text.charCodeAt(i);',
            '    hash = Math.imul(hash, 16777619);',
            '  }',
            '  return hash >>> 0;',
            '}',
          ].join('\n'),
        },
      ],
      commentsCount: 2,
      stars: 14,
      createdAt: daysAgo(15, 2),
      updatedAt: daysAgo(9, 5),
    },
    {
      id: 'gist-ws-reconnect',
      description: 'WebSocket RPC reconnect with sequenced events',
      owner: 'octocat',
      isPublic: true,
      files: [
        {
          name: 'reconnect.ts',
          language: 'TypeScript',
          content: [
            'let lastSeq = 0;',
            'socket.addEventListener("message", (event) => {',
            '  const frame = JSON.parse(String(event.data));',
            '  if (frame.kind === "event") {',
            '    lastSeq = Math.max(lastSeq, frame.seq ?? 0);',
            '  }',
            '});',
          ].join('\n'),
        },
        {
          name: 'notes.md',
          language: 'Markdown',
          content: 'Reconnect sends `since: lastSeq` in the hello frame so missed events are replayed once.',
        },
      ],
      commentsCount: 1,
      stars: 9,
      createdAt: daysAgo(24, 6),
      updatedAt: daysAgo(20, 1),
    },
    {
      id: 'gist-css-grid',
      description: 'Space widget grid that collapses cleanly on narrow windows',
      owner: 'mona',
      isPublic: false,
      files: [
        {
          name: 'space-grid.css',
          language: 'CSS',
          content: [
            '.space-grid {',
            '  display: grid;',
            '  grid-template-columns: repeat(3, minmax(0, 1fr));',
            '  gap: var(--space-4);',
            '}',
            '@media (max-width: 900px) {',
            '  .space-grid { grid-template-columns: 1fr; }',
            '}',
          ].join('\n'),
        },
      ],
      commentsCount: 0,
      stars: 3,
      createdAt: daysAgo(7, 3),
      updatedAt: hoursAgo(8),
    },
    {
      id: 'gist-pr-template',
      description: 'Pull request review checklist markup',
      owner: 'octocat',
      isPublic: true,
      files: [
        {
          name: 'review-checklist.md',
          language: 'Markdown',
          content: '- [ ] 类型检查与单测通过\n- [ ] 无新增垃圾注释\n- [ ] 文档与代码同步更新\n- [ ] 变更范围最小化',
        },
      ],
      commentsCount: 0,
      stars: 5,
      createdAt: daysAgo(30, 4),
      updatedAt: daysAgo(18, 2),
    },
  ];
}

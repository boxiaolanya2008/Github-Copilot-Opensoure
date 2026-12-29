import type { GistSummary } from './types';

export const DEMO_GISTS: GistSummary[] = [
  {
    id: 'gist-canvas-snippets',
    description: 'Canvas snippets for the rebuild',
    public: false,
    owner: 'mona',
    htmlUrl: 'https://gist.github.com/gist-canvas-snippets',
    createdAt: '2026-09-12T09:20:00.000Z',
    updatedAt: '2026-10-04T16:42:00.000Z',
    files: [
      {
        filename: 'README.md',
        content: '# Canvas snippets\n\nSmall helpers shared between the workspace canvases.\n\n- `joinPath` resolves nested file names\n- `debounce` collapses rapid edits\n',
      },
      {
        filename: 'src/join-path.ts',
        content: `export function joinPath(...segments: string[]): string {
  return segments
    .flatMap((segment) => segment.split('/'))
    .filter((segment) => segment.length > 0 && segment !== '.')
    .join('/');
}
`,
      },
      {
        filename: 'src/debounce.ts',
        content: `export function debounce<T extends (...args: never[]) => void>(fn: T, delayMs: number) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return (...args: Parameters<T>) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delayMs);
  };
}
`,
      },
    ],
  },
  {
    id: 'gist-release-checklist',
    description: 'Release checklist',
    public: true,
    owner: 'mona',
    htmlUrl: 'https://gist.github.com/gist-release-checklist',
    createdAt: '2026-08-01T13:05:00.000Z',
    updatedAt: '2026-09-28T11:15:00.000Z',
    files: [
      {
        filename: 'releases/v1.2.md',
        content: `# v1.2 release checklist\n\n- [x] Freeze the branch\n- [x] Run the smoke tests\n- [ ] Publish the desktop build\n- [ ] Announce in #releases\n`,
      },
      {
        filename: 'notes.txt',
        content: 'Rollback plan: re-publish the previous signed build.\n',
      },
    ],
  },
  {
    id: 'gist-prompt-experiments',
    description: null,
    public: false,
    owner: 'mona',
    htmlUrl: 'https://gist.github.com/gist-prompt-experiments',
    createdAt: '2026-10-10T08:00:00.000Z',
    updatedAt: '2026-10-22T19:30:00.000Z',
    files: [
      {
        filename: 'prompts/review.md',
        content: `Review the diff for correctness first, then naming, then test coverage.\nKeep findings specific and skip praise.\n`,
      },
    ],
  },
];

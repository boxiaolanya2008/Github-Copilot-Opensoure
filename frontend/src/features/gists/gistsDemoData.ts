import type { Gist } from './types';

export function createDemoGists(): Gist[] {
  return [
    {
      id: 'gist-demo-office-snippets',
      description: 'Office canvas helper snippets',
      visibility: 'public',
      owner: 'octocat',
      htmlUrl: 'https://gist.github.com/octocat/gist-demo-office-snippets',
      createdAt: '2026-12-18T09:30:00.000Z',
      updatedAt: '2026-12-27T16:45:00.000Z',
      files: [
        {
          filename: 'spreadsheet-helpers.ts',
          language: 'TypeScript',
          content: `export function columnLabel(column: number): string {
  let remaining = column;
  let label = '';
  while (remaining >= 0) {
    label = String.fromCharCode(65 + (remaining % 26)) + label;
    remaining = Math.floor(remaining / 26) - 1;
  }
  return label;
}

export function isFormula(value: string): boolean {
  return value.startsWith('=');
}
`,
        },
        {
          filename: 'release-notes.md',
          language: 'Markdown',
          content: `# Release notes

- Spreadsheet canvas with SUM and AVERAGE formulas
- Slide deck canvas with thumbnails and text placeholders
- Document editors with block formatting
- Gist explorer with sorting and filtering
`,
        },
      ],
    },
    {
      id: 'gist-demo-terminal-setup',
      description: 'Terminal setup notes',
      visibility: 'secret',
      owner: 'octocat',
      htmlUrl: 'https://gist.github.com/octocat/gist-demo-terminal-setup',
      createdAt: '2026-12-05T14:10:00.000Z',
      updatedAt: '2026-12-22T11:05:00.000Z',
      files: [
        {
          filename: 'setup.sh',
          language: 'Shell',
          content: `#!/usr/bin/env bash
set -euo pipefail

npm install
npm run typecheck
npm run dev:frontend
`,
        },
        {
          filename: 'notes.txt',
          language: 'Text',
          content: 'Keep the working copy in session storage so original files are never modified.',
        },
      ],
    },
    {
      id: 'gist-demo-canvas-config',
      description: 'Canvas host configuration',
      visibility: 'public',
      owner: 'octocat',
      htmlUrl: 'https://gist.github.com/octocat/gist-demo-canvas-config',
      createdAt: '2026-11-28T08:00:00.000Z',
      updatedAt: '2026-12-10T19:20:00.000Z',
      files: [
        {
          filename: 'canvas-config.json',
          language: 'JSON',
          truncated: true,
          content: `{
  "office": {
    "kinds": ["spreadsheet", "pptx", "docx", "word"],
    "defaultRowHeight": 28,
    "defaultColumnWidth": 108,
    "slideAspectRatio": "16:9"
  },
  "gists": {
    "sortOrder": "updated",
    "explorerOpen": true
  }
}`,
        },
      ],
    },
  ];
}

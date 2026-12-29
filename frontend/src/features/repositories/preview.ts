export interface RepositoryPreviewCommit {
  sha: string;
  message: string;
  author: string;
  committedAt: string;
  additions: number;
  deletions: number;
}

export interface RepositoryPreview {
  name: string;
  owner: string;
  fullName: string;
  description: string;
  visibility: 'public' | 'private';
  language: string;
  stars: number;
  topics: string[];
  defaultBranch: string;
  branches: string[];
  files: Record<string, string>;
  commits: RepositoryPreviewCommit[];
}

function hashText(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function hexFrom(seed: number, salt: string, length: number): string {
  let value = hashText(`${seed}:${salt}`);
  let output = '';
  while (output.length < length) {
    value = Math.imul(value ^ (value >>> 13), 2654435761) >>> 0;
    output += value.toString(16).padStart(8, '0');
  }
  return output.slice(0, length);
}

function isoDaysAgo(days: number, hour: number): string {
  const date = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  date.setUTCHours(hour, 15, 0, 0);
  return date.toISOString();
}

function sanitizeName(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^A-Za-z0-9._-]/g, '');
  return cleaned.length > 0 ? cleaned : 'preview-repository';
}

function moduleName(value: string): string {
  const cleaned = value.replace(/[^A-Za-z0-9_]/g, '_').toLowerCase();
  return /^[a-z_]/.test(cleaned) ? cleaned : `repo_${cleaned}`;
}

function buildTypeScriptStarter(name: string, description: string): Record<string, string> {
  const packageName = name.toLowerCase();
  return {
    'README.md': `# ${name}

${description}

## Getting started

\`\`\`bash
npm install
npm run dev -- "hello copilot"
\`\`\`

## Scripts

- \`npm run dev\` — run the CLI
- \`npm test\` — run the test suite
`,
    'package.json': `{
  "name": "${packageName}",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx src/index.ts",
    "test": "vitest run"
  }
}
`,
    'tsconfig.json': `{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "noEmit": true
  },
  "include": ["src", "tests"]
}
`,
    'src/index.ts': `import { titleCase } from './text';

const input = process.argv.slice(2).join(' ') || '${name.replace(/'/g, '')} preview';
console.log(titleCase(input));
`,
    'src/text.ts': `export function titleCase(value: string): string {
  return value
    .split(/\\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}
`,
    'tests/text.test.ts': `import { describe, expect, it } from 'vitest';
import { titleCase } from '../src/text';

describe('titleCase', () => {
  it('capitalises each word', () => {
    expect(titleCase('hello copilot')).toBe('Hello Copilot');
  });
});
`,
    '.gitignore': `node_modules
dist
.DS_Store
`,
  };
}

function buildDocumentationSite(name: string, description: string): Record<string, string> {
  return {
    'README.md': `# ${name}

${description}

This preview contains a small documentation site.

## Structure

- \`docs/index.md\` — landing page
- \`docs/getting-started.md\` — setup guide
- \`docs/reference/configuration.md\` — configuration reference
- \`assets/site.css\` — shared styles
`,
    'docs/index.md': `# ${name} documentation

Welcome to the ${name} docs.

## Highlights

1. Quick setup in under five minutes
2. Practical examples for everyday tasks
3. A complete configuration reference

Start with the [getting started guide](getting-started.md).
`,
    'docs/getting-started.md': `# Getting started

## Install

\`\`\`bash
git clone https://example.invalid/${name}.git
cd ${name}
\`\`\`

## First run

Open \`docs/index.md\` and follow the highlights.
`,
    'docs/reference/configuration.md': `# Configuration reference

| Option | Default | Description |
| --- | --- | --- |
| \`title\` | ${name} | Site title |
| \`theme\` | light | Color theme |
| \`sidebar\` | true | Show the navigation sidebar |
`,
    'assets/site.css': `:root {
  color-scheme: light dark;
}

body {
  margin: 0;
  font-family: system-ui, sans-serif;
  line-height: 1.6;
}

main {
  max-width: 760px;
  margin: 0 auto;
  padding: 48px 24px;
}
`,
  };
}

function buildPythonToolkit(name: string, description: string): Record<string, string> {
  const module = moduleName(name);
  return {
    'README.md': `# ${name}

${description}

## Usage

\`\`\`python
from ${module} import summarize

print(summarize([3, 1, 2]))
\`\`\`
`,
    'pyproject.toml': `[project]
name = "${name.toLowerCase()}"
version = "0.1.0"
description = "${description.replace(/"/g, '')}"
requires-python = ">=3.11"
`,
    [`${module}/__init__.py`]: `from .pipeline import summarize

__all__ = ["summarize"]
`,
    [`${module}/pipeline.py`]: `def summarize(values: list[int]) -> dict[str, float]:
    if not values:
        return {"count": 0, "total": 0, "average": 0.0}
    total = sum(values)
    return {
        "count": len(values),
        "total": total,
        "average": total / len(values),
    }
`,
    'tests/test_pipeline.py': `from ${module} import summarize


def test_summarize_empty() -> None:
    assert summarize([]) == {"count": 0, "total": 0, "average": 0.0}


def test_summarize_values() -> None:
    assert summarize([1, 2, 3]) == {"count": 3, "total": 6, "average": 2.0}
`,
    '.gitignore': `__pycache__/
.venv/
dist/
`,
  };
}

export function buildRepositoryPreview(rawName: string): RepositoryPreview {
  const trimmed = rawName.trim();
  const segments = trimmed.split('/').filter(Boolean);
  const owner = segments.length >= 2 ? sanitizeName(segments[0]) : 'octocat';
  const name = sanitizeName(segments.length >= 2 ? segments.slice(1).join('-') : trimmed);
  const seed = hashText(`${owner}/${name}`);
  const template = seed % 3;

  const descriptors = [
    'A TypeScript command line starter generated from the repository preview.',
    'A lightweight documentation site generated from the repository preview.',
    'A small Python data toolkit generated from the repository preview.',
  ];
  const description = descriptors[template];
  const language = template === 1 ? 'Markdown' : template === 2 ? 'Python' : 'TypeScript';
  const files =
    template === 0
      ? buildTypeScriptStarter(name, description)
      : template === 1
        ? buildDocumentationSite(name, description)
        : buildPythonToolkit(name, description);

  const authorNames = ['The Octocat', 'Mona Lisa', 'Hubot'];
  const commitMessages = ['Initial commit', 'Add documentation', 'Refine implementation details'];
  const days = [8, 3, 1];
  const commits: RepositoryPreviewCommit[] = commitMessages.map((message, index) => ({
    sha: hexFrom(seed + index * 97, `${name}:${message}`, 40),
    message,
    author: authorNames[(seed + index) % authorNames.length],
    committedAt: isoDaysAgo(days[index], 10 + index * 2),
    additions: 12 + ((seed + index * 17) % 60),
    deletions: index === 0 ? 0 : (seed + index * 5) % 14,
  }));

  const topicPool = ['preview', 'starter', 'generated', language.toLowerCase()];
  const topics = topicPool.filter((_, index) => (seed >> index) % 2 === 0);

  return {
    name,
    owner,
    fullName: `${owner}/${name}`,
    description,
    visibility: seed % 5 === 0 ? 'private' : 'public',
    language,
    stars: seed % 240,
    topics: topics.length > 0 ? topics : ['preview'],
    defaultBranch: 'main',
    branches: template === 2 ? ['main', 'feat/cleaning'] : ['main', 'docs/refresh'],
    files,
    commits,
  };
}

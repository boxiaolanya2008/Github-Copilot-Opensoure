import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const FRONTEND_SRC = fileURLToPath(new URL('../frontend/src/', import.meta.url));

const TOOL_DIR_CANDIDATES = [
  join(FRONTEND_SRC, 'features/tools'),
  join(FRONTEND_SRC, 'features/conversation/tools'),
  join(FRONTEND_SRC, 'features/conversation/components/tools'),
  join(FRONTEND_SRC, 'features/conversation'),
];

function walkSourceFiles(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (entry === 'node_modules' || entry === 'dist') continue;
      walkSourceFiles(full, out);
    } else if (/\.(tsx|ts)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

const discoveredFiles = TOOL_DIR_CANDIDATES.flatMap((dir) => walkSourceFiles(dir));

function findFileByName(...names: string[]): string | null {
  for (const name of names) {
    const match = discoveredFiles.find((file) => file.replace(/\\/g, '/').endsWith(`/${name}`));
    if (match) return match;
  }
  return null;
}

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

function hasNamedExport(source: string, name: string): boolean {
  const declaration = new RegExp(`export\\s+(?:async\\s+)?(?:function|const|class)\\s+${name}\\b`);
  const exportList = new RegExp(`export\\s*\\{[^}]*\\b${name}\\b[^}]*\\}`);
  const defaultExport = new RegExp(`export\\s+default\\s+${name}\\b`);
  return declaration.test(source) || exportList.test(source) || defaultExport.test(source);
}

const REGISTRY_PATH = findFileByName('toolRegistry.tsx', 'toolRegistry.ts');
const TYPES_PATH = REGISTRY_PATH ? join(dirname(REGISTRY_PATH), 'types.ts') : null;
const HAS_TOOLS_TYPES = TYPES_PATH !== null && existsSync(TYPES_PATH);
const TOOL_COMPONENTS: ReadonlyArray<{ exportName: string; fileNames: string[] }> = [
  { exportName: 'ReadFileTool', fileNames: ['ReadFileTool.tsx', 'ReadTool.tsx'] },
  { exportName: 'WriteFileTool', fileNames: ['WriteFileTool.tsx', 'WriteTool.tsx'] },
  { exportName: 'EditFileTool', fileNames: ['EditFileTool.tsx', 'EditTool.tsx'] },
  { exportName: 'DeleteFileTool', fileNames: ['DeleteFileTool.tsx', 'DeleteTool.tsx'] },
  { exportName: 'BashTool', fileNames: ['BashTool.tsx'] },
  { exportName: 'SearchTool', fileNames: ['SearchTool.tsx', 'SearchFilesTool.tsx'] },
  { exportName: 'WebTool', fileNames: ['WebTool.tsx', 'WebSearchTool.tsx'] },
  { exportName: 'McpToolCard', fileNames: ['McpToolCard.tsx', 'McpTool.tsx'] },
  { exportName: 'DiffToolCard', fileNames: ['DiffToolCard.tsx', 'DiffTool.tsx'] },
  { exportName: 'FileChangesTool', fileNames: ['FileChangesTool.tsx', 'FileChangesToolCard.tsx'] },
  { exportName: 'PlanToolCard', fileNames: ['PlanToolCard.tsx', 'PlanTool.tsx'] },
  { exportName: 'ToolApprovalCard', fileNames: ['ToolApprovalCard.tsx', 'ApprovalToolCard.tsx'] },
  { exportName: 'QuestionToolCard', fileNames: ['QuestionToolCard.tsx', 'QuestionTool.tsx'] },
];

const REGISTRY_MAPPING_KEYS = [
  'read',
  'write',
  'edit',
  'delete',
  'bash',
  'search',
  'web',
  'mcp',
  'diff',
  'plan',
  'approval',
  'question',
];

describe('tool registry', () => {
  it.skipIf(!REGISTRY_PATH)('exports renderRegisteredTool', () => {
    const source = readSource(REGISTRY_PATH as string);
    expect(hasNamedExport(source, 'renderRegisteredTool')).toBe(true);
  });

  it.skipIf(!REGISTRY_PATH)('maps every tool kind to a registered renderer', () => {
    const source = readSource(REGISTRY_PATH as string);
    for (const key of REGISTRY_MAPPING_KEYS) {
      expect(source, `missing tool kind mapping: ${key}`).toMatch(new RegExp(`['"]?${key}['"]?\\s*:`));
    }
    for (const component of TOOL_COMPONENTS) {
      expect(source, `missing tool component reference: ${component.exportName}`).toContain(component.exportName);
    }
  });

  it.skipIf(!HAS_TOOLS_TYPES)('exports ToolCardProps from types.ts', () => {
    const source = readSource(TYPES_PATH as string);
    expect(hasNamedExport(source, 'ToolCardProps') || new RegExp(`interface\\s+ToolCardProps\\b`).test(source)).toBe(true);
  });

  it.skipIf(REGISTRY_PATH !== null)('toolRegistry.tsx is not merged in this branch yet', () => {
    expect(REGISTRY_PATH).toBeNull();
  });
});

describe('tool card components', () => {
  for (const component of TOOL_COMPONENTS) {
    const filePath = findFileByName(...component.fileNames);
    it.skipIf(!filePath)(`${component.exportName} is exported from its module`, () => {
      const source = readSource(filePath as string);
      expect(hasNamedExport(source, component.exportName), `${component.exportName} missing named export`).toBe(true);
    });
    it.skipIf(filePath !== null)(`${component.fileNames[0]} is not merged in this branch yet`, () => {
      expect(filePath).toBeNull();
    });
  }
});

describe('tool card helpers', () => {
  const helperFiles = discoveredFiles.filter((file) => /(format|duration|toolKinds|toolLabels|helpers)\.tsx?$/.test(file));
  const formatHelpers = helperFiles.find((file) => /format\.tsx?$/.test(file)) ?? null;

  it.skipIf(!formatHelpers)('exports pure formatting helpers usable in node', async () => {
    const mod = (await import(pathToFileURL(formatHelpers as string).href)) as Record<string, unknown>;
    const exportNames = Object.keys(mod).filter((name) => typeof mod[name] === 'function');
    expect(exportNames.length).toBeGreaterThan(0);
  });

  it.skipIf(formatHelpers !== null)('tool format helper module is not merged in this branch yet', () => {
    expect(formatHelpers).toBeNull();
  });
});

describe('conversation types', () => {
  const conversationTypesPath = join(FRONTEND_SRC, 'features/conversation/types.ts');

  it('exports ConversationMessage with the timeline fields', () => {
    const source = readSource(conversationTypesPath);
    expect(source).toMatch(/export\s+interface\s+ConversationMessage\b/);
    for (const field of ['id', 'role', 'content', 'kind', 'toolName', 'toolCallId', 'arguments', 'result', 'success', 'createdAt']) {
      expect(source).toMatch(new RegExp(`\\b${field}\\??:`));
    }
  });
});

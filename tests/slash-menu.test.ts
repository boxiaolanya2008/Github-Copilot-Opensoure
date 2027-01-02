import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SLASH_COMMANDS, filterSlashCommands } from '../frontend/src/features/composer/slashCommands';

// Original bundle evidence (github-app-no-soure/files/github-exe-extracted/assets):
// - useWebSocketTransport-B_zITPWP.js holds the slash command registry; the 14 commands asserted below
//   are all present there with the same command and label strings.
// - composer-DIv7Hazy.js renders menu entries through a Title + Description menu item (independent rows)
//   and uses `h-auto min-h-7 py-1` for the composer item.
// - The reconstructed ComposerMenuItem mirrors it with `text-body-ui leading-body-ui ... min-h-7`
//   and a separate `data-menu-description` span (`text-body-ui leading-body-ui text-muted truncate`).

const COMPOSER_DIR = fileURLToPath(new URL('../frontend/src/features/composer/', import.meta.url));
const CONVERSATION_DIR = fileURLToPath(new URL('../frontend/src/features/conversation/', import.meta.url));

const SLASH_MENU_PATH = join(COMPOSER_DIR, 'SlashCommandMenu.tsx');
const MESSAGE_COMPOSER_PATH = join(COMPOSER_DIR, 'MessageComposer.tsx');
const COMPOSER_MENU_PATH = join(COMPOSER_DIR, 'ComposerMenu.tsx');
const TOOL_CALL_ROW_PATH = join(CONVERSATION_DIR, 'ToolCallRow.tsx');
const TOOL_CARD_SHELL_PATH = join(CONVERSATION_DIR, 'ToolCardShell.tsx');

const HAS_SLASH_MENU = existsSync(SLASH_MENU_PATH);
const HAS_TOOL_CARD_SHELL = existsSync(TOOL_CARD_SHELL_PATH);

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

const REQUIRED_COMMANDS: ReadonlyArray<[string, string]> = [
  ['/review', 'Run code review'],
  ['/mcp', 'Manage MCP servers'],
  ['/pr-open', 'Open pull request'],
  ['/pr-merge', 'Merge pull request'],
  ['/pr-request-changes', 'Submit review: request changes'],
  ['/pr-approve', 'Submit review: approve'],
  ['/pr-review-comment', 'Submit review: comment'],
  ['/rubber-duck', 'Get an independent critique'],
  ['/clear', 'Clear session'],
  ['/reset', 'Reset session'],
  ['/new', 'New session'],
  ['/rename', 'Rename'],
  ['/fork', 'Fork session'],
  ['/merge-to-parent', 'Merge to parent'],
];

function extractStringLiterals(source: string): string[] {
  const literals: string[] = [];
  const pattern = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g;
  for (const match of source.matchAll(pattern)) {
    literals.push(match[1] ?? match[2] ?? match[3] ?? '');
  }
  return literals;
}

const NON_ZERO_LINE_HEIGHT = /\bleading-(?!none\b)[a-z0-9[\].-]+/;
const NON_ZERO_MIN_HEIGHT = /\bmin-h-(?!0\b)[a-z0-9[\].-]+/;

function hasAntiOverlapMetrics(source: string): boolean {
  const literals = extractStringLiterals(source);
  const classStringHasBoth = literals.some(
    (literal) => NON_ZERO_LINE_HEIGHT.test(literal) && NON_ZERO_MIN_HEIGHT.test(literal),
  );
  const inlineLineHeight = /lineHeight:\s*(?!0\b)(?:'[^']+'|"[^"]+"|`[^`]+`|[1-9]\d*(?:\.\d+)?)/;
  const inlineMinHeight = /minHeight:\s*(?!0\b)(?:'[^']+'|"[^"]+"|`[^`]+`|[1-9]\d*(?:\.\d+)?)/;
  const inlineHasBoth = inlineLineHeight.test(source) && inlineMinHeight.test(source);
  return classStringHasBoth || inlineHasBoth;
}

describe('slash command registry matches the original bundle', () => {
  it('defines the 14 key commands with their original labels and descriptions', () => {
    for (const [command, label] of REQUIRED_COMMANDS) {
      const entry = SLASH_COMMANDS.find((item) => item.command === command);
      expect(entry, `missing slash command: ${command}`).toBeDefined();
      expect(entry?.label, `label mismatch for ${command}`).toBe(label);
      expect((entry?.description ?? '').trim().length, `empty description for ${command}`).toBeGreaterThan(0);
      expect(Array.isArray(entry?.surfaces), `surfaces missing for ${command}`).toBe(true);
    }
  });

  it('keeps command names unique and each entry well formed', () => {
    const commands = SLASH_COMMANDS.map((entry) => entry.command);
    expect(new Set(commands).size).toBe(commands.length);
    for (const entry of SLASH_COMMANDS) {
      expect(entry.command.startsWith('/'), `command must start with slash: ${entry.command}`).toBe(true);
      expect(entry.label.trim().length).toBeGreaterThan(0);
      expect(entry.description.trim().length).toBeGreaterThan(0);
    }
  });
});

describe('filterSlashCommands', () => {
  it('returns every visible command for an empty query and hides restricted entries', () => {
    const restricted = SLASH_COMMANDS.filter((entry) => entry.hidden || entry.staffOnly);
    expect(SLASH_COMMANDS).toHaveLength(71);
    expect(restricted.map((entry) => entry.command).sort()).toEqual(['/blame', '/gist', '/pr-resolve-comment']);
    expect(filterSlashCommands('')).toHaveLength(SLASH_COMMANDS.length - restricted.length);
    expect(filterSlashCommands('   ')).toHaveLength(SLASH_COMMANDS.length - restricted.length);
    for (const entry of restricted) {
      expect(filterSlashCommands('', 'workspace').map((item) => item.command)).not.toContain(entry.command);
    }
  });

  it('matches commands by prefix or substring, trimmed and case-insensitive', () => {
    const results = filterSlashCommands('  /REVIEW  ');
    expect(results.map((entry) => entry.command)).toContain('/review');
    expect(filterSlashCommands('REVIEW').map((entry) => entry.command)).toEqual(
      filterSlashCommands('review').map((entry) => entry.command),
    );

    for (const entry of filterSlashCommands('review')) {
      expect(
        entry.command.toLowerCase().includes('review') ||
          entry.label.toLowerCase().includes('review') ||
          entry.description.toLowerCase().includes('review') ||
          entry.keywords.join(' ').toLowerCase().includes('review'),
        `${entry.command} does not match query "review"`,
      ).toBe(true);
    }
  });

  it('fuzzy matches the command name by subsequence', () => {
    expect(filterSlashCommands('rvw').map((entry) => entry.command)).toContain('/review');
    expect(filterSlashCommands('rubber-duck').map((entry) => entry.command)).toContain('/rubber-duck');
  });

  it('matches against the label text as well as the command name', () => {
    const critique = filterSlashCommands('independent critique');
    expect(critique.map((entry) => entry.command)).toContain('/rubber-duck');

    const merge = filterSlashCommands('merge pull');
    expect(merge.map((entry) => entry.command)).toContain('/pr-merge');
  });

  it('returns an empty list when nothing matches', () => {
    expect(filterSlashCommands('zzz-no-such-command')).toEqual([]);
    expect(filterSlashCommands('/definitely-missing', 'home')).toEqual([]);
  });

  it('hides commands that are restricted away from the home surface', () => {
    expect(filterSlashCommands('security-review', 'home').map((entry) => entry.command)).not.toContain(
      '/security-review',
    );
    expect(filterSlashCommands('security-review', 'workspace').map((entry) => entry.command)).toContain(
      '/security-review',
    );
    expect(filterSlashCommands('rubber-duck', 'home').map((entry) => entry.command)).toContain('/rubber-duck');
  });
});

describe('MessageComposer slash menu wiring', () => {
  const composer = readSource(MESSAGE_COMPOSER_PATH);

  it('filters slash commands for the command trigger and renders a slash menu', () => {
    expect(composer).toContain('filterSlashCommands(');
    const importsSlashMenu = /import\s*\{[^}]*\bSlashCommandMenu\b[^}]*\}\s*from\s*['"][^'"]*SlashCommandMenu['"]/.test(composer);
    const rendersSlashMenu = /<SlashCommandMenu\b/.test(composer);
    const rendersComposerListbox = composer.includes('Slash commands');
    expect(importsSlashMenu && rendersSlashMenu ? true : rendersComposerListbox).toBe(true);
  });

  it.skipIf(!HAS_SLASH_MENU)('renders the dedicated SlashCommandMenu component once merged', () => {
    expect(composer).toMatch(/import\s*\{[^}]*\bSlashCommandMenu\b[^}]*\}\s*from\s*['"][^'"]*SlashCommandMenu['"]/);
    expect(composer).toMatch(/<SlashCommandMenu\b/);
  });
});

describe.skipIf(!HAS_SLASH_MENU)('SlashCommandMenu source contract', () => {
  const source = HAS_SLASH_MENU ? readSource(SLASH_MENU_PATH) : '';

  it('exports SlashCommandMenu', () => {
    const namedExport = /export\s+(?:async\s+)?(?:function|const|class)\s+SlashCommandMenu\b/.test(source);
    const exportList = /export\s*\{[^}]*\bSlashCommandMenu\b[^}]*\}/.test(source);
    expect(namedExport || exportList).toBe(true);
  });

  it('renders the command name and the description on independent rows', () => {
    const descriptionRow = /<(?:span|div|p)\b[^>]*className=[^>]*>[^<{]*\{[^}]*description[^}]*\}\s*<\/(?:span|div|p)>/.test(source);
    expect(descriptionRow, 'description must render in its own element, not concatenated with the command name').toBe(true);

    const descriptionClass = /<(?:span|div|p)\b[^>]*className=["'`][^"'`]*(?:text-muted|text-body-small|text-caption|text-secondary)[^"'`]*["'`][^>]*>[^<{]*\{[^}]*description[^}]*\}/.test(
      source,
    );
    expect(descriptionClass, 'description row should use muted/small text styling').toBe(true);

    expect(source).toMatch(/\{[^}]*(?:command|name)[^}]*\}/);
  });

  it('gives rows non-zero line-height and min-height so name and description cannot overlap', () => {
    expect(source).toMatch(NON_ZERO_LINE_HEIGHT);
    expect(source).toMatch(NON_ZERO_MIN_HEIGHT);
    expect(hasAntiOverlapMetrics(source), 'row metrics must be combined on the same item or inline style').toBe(true);
    expect(source).not.toMatch(/lineHeight:\s*0\b/);
    expect(source).not.toMatch(/minHeight:\s*0\b/);
    expect(source).not.toMatch(/\bleading-none\b[^'"`\n]*\bmin-h-0\b/);
  });

  it('renders listbox options and handles arrow, Enter and Escape keys', () => {
    expect(source).toMatch(/role=["'`{][^"'`}]*(?:option)["'`}]?|role=["'`]option["'`]/);
    expect(source).toMatch(/ArrowDown/);
    expect(source).toMatch(/ArrowUp/);
    expect(source).toMatch(/['"`]Enter['"`]/);
    expect(source).toMatch(/['"`]Escape['"`]/);
  });
});

describe('composer menu item baseline anti-overlap styles', () => {
  const source = readSource(COMPOSER_MENU_PATH);

  it('keeps a non-zero line-height and min-height plus a dedicated description row', () => {
    expect(source).toMatch(/\bleading-body-ui\b/);
    expect(source).toMatch(/\bmin-h-7\b/);
    expect(source).toContain('data-menu-description');
    expect(source).toMatch(/data-menu-description=["'`]{2}[^>]*leading-body-ui/);
  });
});

describe('tool card shell contract', () => {
  it('ToolCallRow renders registered tools before the generic row', () => {
    const source = readSource(TOOL_CALL_ROW_PATH);
    expect(source).toContain('renderRegisteredTool');
  });

  it.skipIf(!HAS_TOOL_CARD_SHELL)('ToolCardShell exports a shared shell and ToolCallRow uses it', () => {
    const shell = readSource(TOOL_CARD_SHELL_PATH);
    const namedExport = /export\s+(?:async\s+)?(?:function|const|class)\s+ToolCardShell\b/.test(shell);
    const exportList = /export\s*\{[^}]*\bToolCardShell\b[^}]*\}/.test(shell);
    expect(namedExport || exportList).toBe(true);
    expect(shell).toMatch(/\bleading-body-ui\b/);
    expect(shell).not.toMatch(/\bleading-none\b/);
    expect(shell).not.toMatch(/lineHeight:\s*0\b/);

    const row = readSource(TOOL_CALL_ROW_PATH);
    expect(row).toMatch(/import\s*\{[^}]*\bToolCardShell\b[^}]*\}\s*from\s*['"]\.\/ToolCardShell['"]/);
    expect(row).toMatch(/<ToolCardShell\b/);
  });
});

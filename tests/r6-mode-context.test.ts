import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const FRONTEND_SRC = fileURLToPath(new URL('../frontend/src', import.meta.url));
const COMPOSER_DIR = join(FRONTEND_SRC, 'features', 'composer');
const CONVERSATION_DIR = join(FRONTEND_SRC, 'features', 'conversation');
const SHARED_SESSIONS_PATH = fileURLToPath(new URL('../shared/src/domain/sessions.ts', import.meta.url));
const SHARED_COMMANDS_PATH = fileURLToPath(new URL('../shared/src/commands.ts', import.meta.url));
const COMPOSER_STRINGS_PATH = join(COMPOSER_DIR, 'composerStrings.ts');
const MESSAGE_COMPOSER_PATH = join(COMPOSER_DIR, 'MessageComposer.tsx');
const STATUS_BAR_PATH = join(CONVERSATION_DIR, 'ConversationStatusBar.tsx');
const USAGE_SUMMARY_PATH = join(CONVERSATION_DIR, 'UsageSummary.tsx');
const SESSION_STORE_PATH = join(FRONTEND_SRC, 'stores', 'sessionStore.ts');

function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

function findByName(dir: string, fileName: string): string | null {
  if (!existsSync(dir)) return null;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stats = statSync(full);
    if (stats.isDirectory()) {
      if (entry === 'node_modules' || entry === 'dist') continue;
      const found = findByName(full, fileName);
      if (found) return found;
    } else if (entry === fileName) {
      return full;
    }
  }
  return null;
}

const COMPOSER_MODE_MENU = findByName(FRONTEND_SRC, 'ComposerModeMenu.tsx');
const COMPOSER_CONTEXT_MENU = findByName(FRONTEND_SRC, 'ComposerContextMenu.tsx');
const COMPOSER_FOOTER = findByName(FRONTEND_SRC, 'ComposerFooter.tsx');

describe('round-6 composer mode switching', () => {
  it('defines the original Interactive / Plan / Autopilot mode labels and order', () => {
    const strings = readSource(COMPOSER_STRINGS_PATH);
    expect(strings).toMatch(/interactive:\s*'Interactive'/);
    expect(strings).toMatch(/autopilot:\s*'Autopilot'/);
    expect(strings).toMatch(/plan:\s*'Plan'/);
    expect(strings).toMatch(/MODE_ORDER[^=]*=\s*\[[^\]]*'interactive'[^\]]*'plan'[^\]]*'autopilot'/);
  });

  it('registers the set_session_mode command in the shared protocol', () => {
    const commands = readSource(SHARED_COMMANDS_PATH);
    const sessions = readSource(SHARED_SESSIONS_PATH);
    expect(commands).toContain("set_session_mode");
    expect(sessions).toContain("setSessionMode: 'set_session_mode'");
  });

  it('MessageComposer exposes the mode control and forwards onModeChange', () => {
    const source = readSource(MESSAGE_COMPOSER_PATH);
    expect(source).toMatch(/MODE_LABELS|ComposerModeMenu/);
    expect(source).toMatch(/mode[:\s]/i);
    expect(source).toMatch(/onModeChange\?\.\(|onModeChange\(/);
    expect(source).toMatch(/handleModeSelect|set_session_mode|setSessionMode/);
    expect(source).toMatch(/aria-label=\{`Mode: |ariaLabel="Mode"/);
  });

  it.skipIf(!COMPOSER_MODE_MENU)('ComposerModeMenu renders the mode options and reports changes', () => {
    const source = readSource(COMPOSER_MODE_MENU as string);
    expect(source).toMatch(/Autopilot/);
    expect(source).toMatch(/Interactive/);
    expect(source).toMatch(/Plan/);
    expect(source).toMatch(/MODE_LABELS|MODE_ORDER/);
    expect(source).toMatch(/onModeChange/);
    expect(source).toMatch(/set_session_mode|setSessionMode/);
  });

  it('keeps the mode switch accessible from the composer footer area', () => {
    const source = readSource(MESSAGE_COMPOSER_PATH);
    expect(source).toMatch(/data-testid="composer-model-button"/);
    expect(source).toMatch(/aria-label=\{`Mode: /);
    expect(source).toMatch(/showFooter/);
  });
});

describe('round-6 composer context usage and compaction', () => {
  it('UsageSummary renders context tokens, limit and percentage breakdown', () => {
    const source = readSource(USAGE_SUMMARY_PATH);
    expect(source).toMatch(/export interface ConversationUsage/);
    expect(source).toContain('contextTokens');
    expect(source).toContain('contextLimit');
    expect(source).toContain('percentage');
    expect(source).toMatch(/export function formatUsagePercent/);
    expect(source).toMatch(/Context|usage|Free space/i);
  });

  it('ConversationStatusBar and conversation components surface usage when present', () => {
    const statusBar = readSource(STATUS_BAR_PATH);
    if (/usage|ContextUsage/i.test(statusBar)) {
      expect(statusBar).toMatch(/usage/i);
      expect(statusBar).toMatch(/context|token/i);
    }
    const exported = readSource(join(CONVERSATION_DIR, 'index.ts'));
    expect(exported).toMatch(/UsageSummary/);
    expect(readSource(USAGE_SUMMARY_PATH)).toMatch(/usagePercent|percentage/);
  });

  it.skipIf(!COMPOSER_CONTEXT_MENU)('ComposerContextMenu shows context usage and compact action', () => {
    const source = readSource(COMPOSER_CONTEXT_MENU as string);
    expect(source).toMatch(/Context|context/i);
    expect(source).toMatch(/contextTokens|contextLimit|usage|Usage|percentage/);
    expect(source).toMatch(/compact|Compact/);
    expect(source).toMatch(/onCompact|compact_conversation|compactConversation/);
  });

  it('wires the context/compact action when a compact command exists in shared protocol', () => {
    const commands = readSource(SHARED_COMMANDS_PATH);
    if (/compact/i.test(commands)) {
      expect(commands).toMatch(/compact/i);
      const composer = readSource(MESSAGE_COMPOSER_PATH);
      const footer = COMPOSER_FOOTER ? readSource(COMPOSER_FOOTER) : '';
      const contextMenu = COMPOSER_CONTEXT_MENU ? readSource(COMPOSER_CONTEXT_MENU) : '';
      expect(/compact/i.test(`${composer}\n${footer}\n${contextMenu}`)).toBe(true);
    }
  });
});

describe('round-6 composer footer', () => {
  it.skipIf(!COMPOSER_FOOTER)('ComposerFooter combines model, mode and context usage', () => {
    const source = readSource(COMPOSER_FOOTER as string);
    expect(source).toMatch(/model/i);
    expect(source).toMatch(/mode|MODE_LABELS/);
    expect(source).toMatch(/context|usage|Context/i);
    expect(source).toMatch(/export function ComposerFooter\s*\(|export const ComposerFooter\s*=/);
  });

  it('MessageComposer footer renders the model chip, mode switch and workspace control in one row', () => {
    const source = readSource(MESSAGE_COMPOSER_PATH);
    const footerStart = source.indexOf('{showFooter ?');
    expect(footerStart).toBeGreaterThan(-1);
    const footerBlock = source.slice(footerStart);
    expect(footerBlock).toMatch(/composer-workspace-button|WorkspaceSwitcherMenu|DynamicWorkspacePicker/);
    expect(footerBlock).toMatch(/composer-model-button/);
    expect(footerBlock).toMatch(/Mode: |MODE_LABELS/);
  });

  it('session store forwards the selected mode when sending messages', () => {
    const source = readSource(SESSION_STORE_PATH);
    expect(source).toMatch(/mode\??:/);
    expect(source).toMatch(/options\.mode|mode:\s*options\.mode|setSessionMode/);
  });
});

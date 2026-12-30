import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ConversationStatusBar } from '../frontend/src/features/conversation/ConversationStatusBar';
import { ModeMenuPanel } from '../frontend/src/features/composer/ComposerModeMenu';
import type { ComposerModelOption } from '../frontend/src/features/composer/types';

const STATUS_BAR_PATH = fileURLToPath(
  new URL('../frontend/src/features/conversation/ConversationStatusBar.tsx', import.meta.url),
);

function readSource(): string {
  return readFileSync(STATUS_BAR_PATH, 'utf8').replace(/\r\n/g, '\n');
}

const MODELS: ComposerModelOption[] = [
  { id: 'deepseek-v4', label: 'DeepSeek V4.1 Flash', providerName: 'DeepSeek' },
  { id: 'gpt-5', label: 'GPT-5', providerName: 'OpenAI', isDefault: true },
];

function renderStatusBar(extra: Record<string, unknown> = {}): string {
  return renderToStaticMarkup(
    createElement(ConversationStatusBar, {
      status: 'idle',
      sessionId: 'session-1',
      selectedModelId: 'gpt-5',
      models: MODELS,
      reasoningEffort: 'high',
      contextWindow: 200000,
      mode: 'interactive',
      onSelectModel: () => undefined,
      onSelectEffort: () => undefined,
      onSelectContextWindow: () => undefined,
      onModeChange: () => undefined,
      ...extra,
    }),
  );
}

describe('R12-01 status bar right-aligned layout', () => {
  it('splits the bar into a left status cluster and right-aligned controls', () => {
    const html = renderStatusBar();
    expect(html).toContain('data-testid="conversation-status-controls"');
    expect(html).toMatch(/class="[^"]*ml-auto[^"]*"/);
    const labelIndex = html.indexOf('data-testid="conversation-status-label"');
    const modelIndex = html.indexOf('data-testid="conversation-status-model-button"');
    const modeIndex = html.indexOf('data-testid="conversation-status-mode"');
    const ringIndex = html.indexOf('data-testid="status-context-ring"');
    expect(labelIndex).toBeGreaterThan(-1);
    expect(modelIndex).toBeGreaterThan(labelIndex);
    expect(modeIndex).toBeGreaterThan(modelIndex);
    expect(ringIndex).toBeGreaterThan(modeIndex);
  });

  it('stretches the root across the status bar row', () => {
    const source = readSource();
    expect(source).toMatch(/const ROOT_CLASS = '[^']*\bw-full\b/);
    expect(source).toMatch(/const ROOT_CLASS = '[^']*\bflex\b/);
  });

  it('keeps the status dot and idle/running label on the left', () => {
    const html = renderStatusBar({ status: 'idle' });
    expect(html).toContain('data-testid="conversation-status-dot"');
    expect(html).toContain('Idle');
    expect(html).not.toContain('data-testid="conversation-status-mode-menu"');
  });
});

describe('R12-01 mode button and Mode menu', () => {
  const source = readSource();

  it('renders the mode as a clickable menu trigger button with chevron', () => {
    const html = renderStatusBar({ mode: 'plan' });
    const button = html.match(/<button[^>]*data-testid="conversation-status-mode"[^>]*>/);
    expect(button).not.toBeNull();
    expect(button?.[0]).toContain('aria-haspopup="menu"');
    expect(button?.[0]).toContain('aria-expanded="false"');
    expect(button?.[0]).toContain('data-mode="plan"');
    expect(html).toMatch(/data-testid="conversation-status-mode"[\s\S]*?Plan[\s\S]*?<\/button>/);
    expect(source).toContain('onClick={toggleModeMenu}');
    expect(source).toContain('data-testid="conversation-status-mode"');
  });

  it('defaults unknown or missing modes to interactive', () => {
    expect(renderStatusBar({ mode: undefined })).toContain('data-mode="interactive"');
    expect(renderStatusBar({ mode: 'legacy-mode' })).toContain('data-mode="interactive"');
    expect(renderStatusBar({ mode: 'autopilot' })).toContain('data-mode="autopilot"');
  });

  it('reuses the shared ModeMenuPanel from ComposerModeMenu', () => {
    expect(source).toContain("import { ModeMenuPanel, persistSessionMode } from '@/features/composer/ComposerModeMenu';");
    expect(source).toContain('<ModeMenuPanel');
    expect(source).toContain('mode={activeMode}');
    expect(source).toContain('modes={modeOptions}');
    expect(source).toContain('onModeChange={handleSelectMode}');
    expect(source).toContain('onToolPermissionsClick={handleOpenToolPermissions}');
    expect(source).toContain('data-testid="conversation-status-mode-menu"');
    expect(source).toContain('const modeOptions = modes && modes.length > 0 ? modes : MODE_ORDER;');
    expect(source).toContain('const MODE_PANEL_INSET_STYLE: CSSProperties = { padding: \'8px 6px\' };');
  });

  it('renders the Mode menu content: title, three modes with descriptions, check, permissions footer', () => {
    const html = renderToStaticMarkup(
      createElement(ModeMenuPanel, {
        mode: 'plan',
        onModeChange: () => undefined,
      }),
    );
    for (const token of ['Mode', 'Interactive', 'Step-by-step collaboration', 'Plan', 'Plan first, execute when ready', 'Autopilot', 'End-to-end execution without interruption', 'Tool permissions', 'Approve all', '›']) {
      expect(html).toContain(token);
    }
    expect(html).toMatch(/data-testid="mode-option-plan"[\s\S]*?<svg/);
    for (const testId of [
      'mode-menu-panel',
      'mode-option-interactive',
      'mode-option-plan',
      'mode-option-autopilot',
      'mode-tool-permissions',
    ]) {
      expect(html).toContain(`data-testid="${testId}"`);
    }
    expect(html).toContain('role="menuitemradio"');
    expect(html).toMatch(/aria-checked="true"[^>]*data-testid="mode-option-plan"/);
    expect(html).toMatch(/aria-checked="false"[^>]*data-testid="mode-option-interactive"/);
    expect(html).toContain('role="menuitem"');
    expect(source).toContain('handleSelectMode');
    expect(source).toContain('handleOpenToolPermissions');
  });

  it('accepts optional mode props without breaking legacy callers', () => {
    for (const prop of [
      'onModeChange?: (mode: ComposerMode) => void;',
      'modes?: ComposerMode[];',
      'persistMode?: boolean;',
      'onOpenToolPermissions?: () => void;',
      'mode?: ComposerMode',
      'modeLabel?: string;',
      'onSelectModel?: (modelId: string) => void;',
    ]) {
      expect(source).toContain(prop);
    }
    const legacy = renderToStaticMarkup(
      createElement(ConversationStatusBar, { status: 'idle', mode: 'interactive' }),
    );
    expect(legacy).toContain('data-testid="conversation-status-mode"');
    expect(legacy).toContain('Interactive');
    expect(legacy).toContain('data-testid="conversation-status-bar"');
  });

  it('calls onModeChange and persists set_session_mode through persistSessionMode with rollback', () => {
    expect(source).toContain('persistSessionMode');
    expect(source).toContain('onModeChange?.(nextMode);');
    expect(source).toContain('if (!sessionId || persistMode === false) return;');
    expect(source).toContain('void persistSessionMode(sessionId, nextMode).catch(() => {');
    expect(source).toContain('setOptimisticMode(previousMode);');
    expect(source).toContain('onModeChange?.(previousMode);');
    expect(source).toContain('setOptimisticMode(nextMode);');
    expect(source).toContain('if (nextMode === activeMode) return;');
  });

  it('supports keyboard navigation, Escape, and focus return for the Mode menu', () => {
    expect(source).toContain('handleModeMenuKeyDown');
    expect(source).toContain("event.key === 'ArrowDown'");
    expect(source).toContain("event.key === 'ArrowUp'");
    expect(source).toContain("if (event.key === 'Escape')");
    expect(source).toContain('else if (wasModeMenuOpen) modeButtonRef.current?.focus();');
    expect(source).toContain('modeButtonRef.current?.focus();');
    expect(source).toContain('modeMenuRef.current');
  });
});

describe('R12-01 menu anchoring, sizing and hover', () => {
  const source = readSource();

  it('anchors every popup above its trigger aligned to the right edge', () => {
    expect(source).toMatch(/const MENU_CONTAINER_CLASS = '[^']*\bbottom-full\b[^']*\bright-0\b/);
    expect(source).toMatch(/const MODE_MENU_CONTAINER_CLASS = '[^']*\bbottom-full\b[^']*\bright-0\b/);
    expect(source).toMatch(/const CONTEXT_POPOVER_CLASS =\s*\n?\s*'[^']*\bbottom-full\b[^']*\bright-0\b/);
    expect(source).toMatch(/const MENU_CONTAINER_CLASS = '[^']*\bmb-2\b/);
    expect(source).toMatch(/const MODE_MENU_CONTAINER_CLASS = '[^']*\bmb-2\b/);
    expect(source).toContain("style={{ flexDirection: 'row-reverse' }}");
  });

  it('sizes panels to the figure 30 reference (430px wide, 16px radius, 20px inset, mode row/footer/title heights)', () => {
    expect(source).toMatch(/const MENU_PANEL_STYLE: CSSProperties = \{ width: 430, maxWidth: 'calc\(100vw - 16px\)', borderRadius: 16 \};/);
    expect(source).toMatch(/const MODE_PANEL_STYLE: CSSProperties = \{ width: 430, maxWidth: 'calc\(100vw - 16px\)', borderRadius: 16 \};/);
    expect(source).toMatch(/const SUBMENU_PANEL_STYLE: CSSProperties = \{ width: 360, maxWidth: 'calc\(100vw - 16px\)', borderRadius: 16 \};/);
    expect(source).toMatch(/const POPOVER_STYLE: CSSProperties = \{ borderRadius: 16 \};/);
    expect(source).toContain("const MODE_PANEL_INSET_STYLE: CSSProperties = { padding: '8px 6px' };");
    expect(source).toContain('style={MODE_PANEL_INSET_STYLE}');
    expect(source).toContain('style={MENU_PANEL_STYLE}');
    expect(source).toContain('style={MODE_PANEL_STYLE}');
    expect(source).toContain('style={SUBMENU_PANEL_STYLE}');
    expect(source).toContain('style={POPOVER_STYLE}');
  });

  it('keeps submenus horizontally adjacent to the primary menu with a 4px gap', () => {
    expect(source).toMatch(/const MENU_CONTAINER_CLASS = '[^']*\bgap-1\b/);
    expect(source).toContain('className={MENU_CONTAINER_CLASS}');
  });

  it('opens submenus on hover, keeps them open across the menu area, and closes after leaving', () => {
    expect(source).toContain("onMouseEnter={() => openSubmenuOnHover('model')}");
    expect(source).toContain("onMouseEnter={() => openSubmenuOnHover('effort')}");
    expect(source).toContain("onMouseEnter={() => openSubmenuOnHover('context')}");
    expect(source).toContain('onMouseEnter={cancelSubmenuClose}');
    expect(source).toContain('onMouseLeave={scheduleSubmenuClose}');
    expect(source).toContain('const SUBMENU_HOVER_CLOSE_DELAY_MS = 150;');
    expect(source).toContain('setSubmenu((current) => (current === next ? current : next));');
    expect(source).toContain('clearTimeout(submenuCloseTimerRef.current);');
    expect(source).toContain('closeModelMenu();');
  });

  it('keeps the existing status bar menu contract intact', () => {
    for (const testId of [
      'conversation-status-menu',
      'conversation-status-menu-model',
      'conversation-status-menu-effort',
      'conversation-status-menu-context',
      'conversation-status-model-menu',
      'conversation-status-model-submenu',
      'conversation-status-model-search',
      'conversation-status-effort-submenu',
      'conversation-status-context-submenu',
      'status-context-ring',
      'status-context-popover',
    ]) {
      expect(source).toContain(`data-testid="${testId}"`);
    }
    expect(source).toContain('onSelectModel?.(modelId)');
    expect(source).toContain('onSelectEffort?.(effort)');
    expect(source).toContain('onSelectContextWindow?.(value)');
    expect(source).toContain('<UsageSummary usage={normalizedUsage}');
  });
});

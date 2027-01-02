import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '..');
const CHAT_DETAIL_FILE = 'frontend/src/pages/ChatDetailPage.tsx';

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
}

describe('S10 sub-agent chat wiring contracts', () => {
  const page = read(CHAT_DETAIL_FILE);

  it('always renders the plain conversation pane without the Swarm workbench', () => {
    expect(page).not.toContain('SwarmWorkbench');
    expect(page).not.toContain('SwarmDrawer');
    expect(page).not.toContain('SwarmAgentStripHost');
    expect(page).not.toContain('showSwarmWorkbench');
    expect(page).not.toContain('swarm-navbar');
    expect(page).toContain('{conversationPane}');
  });

  it('removes the orchestration toggle, notice and slash command handling', () => {
    expect(page).not.toContain('chat-swarm-toggle');
    expect(page).not.toContain('chat-swarm-notice');
    expect(page).not.toContain('onSwarmCommand');
    expect(page).not.toContain('handleSwarmCommand');
    expect(page).not.toContain('startSwarm');
    expect(page).not.toContain('abortSwarm');
    expect(page).not.toMatch(/\/swarm\b/);
    expect(page).not.toContain('rightPanelStore');
  });

  it('keeps the compact header actions: Run button and right panel toggle', () => {
    expect(page).toContain('aria-label="Run"');
    expect(page).toContain('<RightPanelToggle tab="changes" testId="conversation-panel-toggle"');
    const headerStart = page.indexOf('data-testid="conversation-header-actions"');
    const headerEnd = page.indexOf('</header>', headerStart);
    const header = page.slice(headerStart, headerEnd);
    expect(header.match(/<button\b/g)?.length).toBe(1);
  });

  it('opens the target sub-agent conversation from tool card and context menu events', () => {
    expect(page).toContain("import { OPEN_SWARM_AGENT_EVENT } from '@/features/conversation'");
    expect(page).toContain("const SWARM_OPEN_EVENT = 'copilot:swarm-open'");
    expect(page).toContain('window.addEventListener(OPEN_SWARM_AGENT_EVENT, openAgent)');
    expect(page).toContain('window.addEventListener(SWARM_OPEN_EVENT, swarmOpen)');
    expect(page).toContain('window.removeEventListener(OPEN_SWARM_AGENT_EVENT, openAgent)');
    expect(page).toContain('window.removeEventListener(SWARM_OPEN_EVENT, swarmOpen)');
    expect(page).toContain('navigate(`/chats/${target}`)');
    expect(page).toContain('resolveAgentSessionId');
    expect(page).toContain('swarmActions.loadSwarms()');
    expect(page).not.toContain('swarmActions.selectAgent');
    expect(page).not.toContain('swarmActions.refreshSwarm');
    expect(page).not.toContain('setSwarmOpen');
    expect(page).not.toContain('setSwarmIdOverride');
  });

  it('keeps one MessageComposer in conversation-composer-area and no swarm strip above it', () => {
    const composerArea = page.indexOf('data-testid="conversation-composer-area"');
    const composer = page.indexOf('<MessageComposer');
    expect(composerArea).toBeGreaterThan(-1);
    expect(composer).toBeGreaterThan(composerArea);
    expect(page.match(/<MessageComposer\b/g)?.length).toBe(1);
    expect(page).not.toContain('Broadcast to all agents');
    expect(page).not.toContain("toAgentId: 'all'");
  });
});

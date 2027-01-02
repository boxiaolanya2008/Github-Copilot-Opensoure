import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '..');
const PAGE = 'frontend/src/pages/ChatDetailPage.tsx';

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
}

const page = read(PAGE);

describe('SW5 ChatDetailPage header entry', () => {
  it('drops the standalone text Swarm entry from the conversation header', () => {
    expect(page).not.toContain('chat-swarm-toggle');
    expect(page).not.toContain('aria-label="Swarm"');
    expect(page).not.toMatch(/>\s*Swarm\s*</);
  });

  it('keeps the compact Run icon button and the right panel toggle only', () => {
    const actions = page.slice(page.indexOf('data-testid="conversation-header-actions"'));
    const headerEnd = actions.indexOf('</header>');
    const header = actions.slice(0, headerEnd);
    expect(header).toContain('aria-label="Run"');
    expect(header).toContain('DEFAULT_SMALL_BUTTON_CLASS');
    expect(header).toContain('<PlayIcon size={16} />');
    expect(header).toContain('<RightPanelToggle tab="changes" testId="conversation-panel-toggle"');
    expect(header).not.toContain('Swarm');
    expect(header.match(/<button\b/g)?.length).toBe(1);
  });

  it('no longer touches the right panel store for swarm entry', () => {
    expect(page).not.toContain('rightPanelStore');
    expect(page).toContain('<RightPanel sessionId={sessionId} />');
  });
});

describe('SW5 ChatDetailPage sub-agent entry without orchestration mode', () => {
  it('renders the plain conversation pane and never mounts the workbench', () => {
    expect(page).not.toContain('SwarmWorkbench');
    expect(page).not.toContain('showSwarmWorkbench');
    expect(page).not.toContain('swarm-navbar');
    expect(page).not.toContain('swarmTab');
    expect(page).not.toContain('mainChat={conversationPane}');
    expect(page).toContain('{conversationPane}');
    expect(page.match(/<MessageComposer\b/g)?.length).toBe(1);
  });

  it('removes the /swarm command handling and the swarm notice banner', () => {
    expect(page).not.toContain('onSwarmCommand');
    expect(page).not.toContain('handleSwarmCommand');
    expect(page).not.toContain('startSwarm');
    expect(page).not.toContain('abortSwarm');
    expect(page).not.toContain('readSessionSwarmId');
    expect(page).not.toContain('chat-swarm-notice');
    expect(page).not.toContain('chat-swarm-notice-dismiss');
    expect(page).not.toMatch(/\/swarm\b/);
  });

  it('navigates to the sub-agent conversation on tool card and context menu events', () => {
    expect(page).toContain("import { OPEN_SWARM_AGENT_EVENT } from '@/features/conversation'");
    expect(page).toContain("const SWARM_OPEN_EVENT = 'copilot:swarm-open'");
    expect(page).toContain('window.addEventListener(OPEN_SWARM_AGENT_EVENT, openAgent)');
    expect(page).toContain('window.addEventListener(SWARM_OPEN_EVENT, swarmOpen)');
    expect(page).toContain('window.removeEventListener(OPEN_SWARM_AGENT_EVENT, openAgent)');
    expect(page).toContain('window.removeEventListener(SWARM_OPEN_EVENT, swarmOpen)');
    expect(page).toContain('navigate(`/chats/${target}`)');
    expect(page).toContain('resolveAgentSessionId');
    expect(page).not.toContain('setSwarmOpen(true)');
    expect(page).not.toContain('swarmActions.selectAgent');
    expect(page).not.toContain('swarmActions.refreshSwarm');
  });
});

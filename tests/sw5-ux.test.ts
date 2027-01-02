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

describe('SW5 ChatDetailPage swarm opening without a header entry', () => {
  it('still opens the workbench from /swarm, session swarmId and window events', () => {
    expect(page).toContain('onSwarmCommand={handleSwarmCommand}');
    expect(page).toContain('startSwarm');
    expect(page).toContain('abortSwarm');
    expect(page).toContain("parsed.command === '/swarm-stop'");
    expect(page).toContain('readSessionSwarmId');
    expect(page).toContain('setSwarmOpen(true)');
    expect(page).toContain('window.addEventListener(OPEN_SWARM_AGENT_EVENT, openAgent)');
    expect(page).toContain("window.addEventListener(SWARM_OPEN_EVENT, swarmOpen)");
    expect(page).toContain('data-testid="chat-swarm-notice"');
    expect(page).toContain('data-testid="chat-swarm-notice-dismiss"');
  });

  it('keeps the SwarmWorkbench prop contract compatible', () => {
    for (const prop of [
      'sessionId={sessionId}',
      'swarmId={activeSwarmId}',
      'tab={swarmTab}',
      'onTabChange={setSwarmTab}',
      'selectedAgentId={activeSwarmChatAgentId}',
      'onSelectAgent={handleSelectSwarmAgent}',
      'mainChat={conversationPane}',
      'showSwarmWorkbench',
    ]) {
      expect(page, prop).toContain(prop);
    }
    expect(page.match(/<MessageComposer\b/g)?.length).toBe(1);
  });
});

describe('SW5 ChatDetailPage interaction polish', () => {
  it('routes agent selection through a single handler that remembers the main chat scroll position', () => {
    expect(page).toContain('savedScrollTopRef');
    expect(page).toContain('setSwarmFocusRequest((count) => count + 1)');
    expect(page).toContain('setActiveSwarmChatAgentId(agent && !agent.parentAgentId ? null : agentId)');
    expect(page).toContain('swarmActions.selectAgent(targetSwarmId, agentId)');
    expect(page).toMatch(/element\.scrollTop = savedTop/);
    expect(page).toContain("composerAreaRef.current?.querySelector('textarea')?.focus()");
  });

  it('restores focus to the right input after selecting an agent or the main chat', () => {
    expect(page).toContain('swarmFocusRequest');
    expect(page).toContain("document.querySelector<HTMLElement>('[data-testid=\"swarm-workbench\"]')");
    expect(page).toContain('[data-testid="swarm-agent-chat"] textarea');
    expect(page).toContain('[data-testid="conversation-composer-area"] textarea');
    expect(page).toContain('target.focus()');
  });

  it('supports Escape to leave a sub-agent or the flow graph without hijacking typing', () => {
    expect(page).toContain("event.key !== 'Escape'");
    expect(page).toContain("tag === 'TEXTAREA'");
    expect(page).toContain('if (activeSwarmChatAgentId)');
    expect(page).toContain('handleSelectSwarmAgent(null)');
    expect(page).toContain("if (swarmTab === 'graph')");
    expect(page).toContain("setSwarmTab('chat')");
    expect(page).toContain("window.addEventListener('keydown', handleKeyDown)");
    expect(page).toContain("window.removeEventListener('keydown', handleKeyDown)");
  });

  it('switches Chat / Flow graph tabs with Left/Right arrows while focus is in the tab bar', () => {
    expect(page).toContain("(event.key === 'ArrowLeft' || event.key === 'ArrowRight')");
    expect(page).toContain('target?.closest(\'[data-testid="swarm-navbar"]\')');
    expect(page).toContain("const next: SwarmWorkbenchTab = swarmTab === 'chat' ? 'graph' : 'chat'");
    expect(page).toContain('[data-testid="swarm-nav-graph"]');
    expect(page).toContain('[data-testid="swarm-nav-chat"]');
  });

  it('requests composer focus after /swarm starts the workbench', () => {
    const start = page.slice(page.indexOf("if (typeof swarmActions.startSwarm !== 'function')"));
    expect(start).toContain('setSwarmOpen(true);');
    expect(start).toContain('setSwarmFocusRequest((count) => count + 1);');
  });

  it('remembers the main chat scroll position across Chat / Flow graph tab switches', () => {
    expect(page).toContain("previousSwarmTabRef.current = swarmTab");
    expect(page).toContain("if (previous === 'chat')");
    expect(page).toContain('savedScrollTopRef.current = scrollRef.current?.scrollTop ?? null');
    expect(page).toContain('previousSwarmTabRef.current = \'chat\'');
  });
});

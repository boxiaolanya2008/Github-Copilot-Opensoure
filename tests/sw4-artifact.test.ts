import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  SwarmArtifactPreview,
  extractLatestHtmlArtifact,
} from '../frontend/src/features/swarm/SwarmArtifactPreview';
import { SwarmAgentChat, type SwarmChatMessage } from '../frontend/src/features/swarm/SwarmAgentChat';
import type { SwarmAgentItem } from '../frontend/src/features/swarm/SwarmAgentList';

describe('SW4 extractLatestHtmlArtifact', () => {
  it('reads the path from object arguments for a successful write_file call', () => {
    const messages = [
      {
        role: 'tool',
        kind: 'tool_call',
        toolName: 'write_file',
        arguments: { path: 'site/index.html', content: '<h1>Hello</h1>' },
        success: true,
      },
    ];
    expect(extractLatestHtmlArtifact(messages)).toBe('site/index.html');
  });

  it('parses arguments given as a JSON string', () => {
    const messages = [
      {
        toolName: 'create_file',
        arguments: '{"file_path":"pages/landing.html","content":"<html></html>"}',
        success: true,
      },
    ];
    expect(extractLatestHtmlArtifact(messages)).toBe('pages/landing.html');
  });

  it('supports filePath/filename/name path keys across write tool variants', () => {
    expect(
      extractLatestHtmlArtifact([
        { toolName: 'write_to_file', arguments: { filePath: 'a/index.html' }, success: true },
      ]),
    ).toBe('a/index.html');
    expect(
      extractLatestHtmlArtifact([
        { toolName: 'write', arguments: { filename: 'b/out.htm' }, success: true },
      ]),
    ).toBe('b/out.htm');
    expect(
      extractLatestHtmlArtifact([
        { toolName: 'writefile', arguments: { name: 'c/page.HTML' }, success: true },
      ]),
    ).toBe('c/page.HTML');
  });

  it('returns the last html artifact in order and ignores non-html files', () => {
    const messages = [
      { toolName: 'write_file', arguments: { path: 'first.html' }, success: true },
      { toolName: 'write_file', arguments: { path: 'styles.css' }, success: true },
      { toolName: 'write_file', arguments: { path: 'notes.md' }, success: true },
      { toolName: 'write_file', arguments: { path: 'second.htm' }, success: true },
      { toolName: 'write_file', arguments: { path: 'script.js' }, success: true },
    ];
    expect(extractLatestHtmlArtifact(messages)).toBe('second.htm');
  });

  it('ignores failed results and failed tool statuses', () => {
    const messages = [
      { toolName: 'write_file', arguments: { path: 'ok.html' }, success: true },
      { toolName: 'write_file', arguments: { path: 'broken.html' }, result: { error: 'disk full' } },
      { toolName: 'write_file', arguments: { path: 'failed.html' }, status: 'failed' },
      { toolName: 'write_file', arguments: { path: 'flag.html' }, success: false },
      { toolName: 'write_file', arguments: { path: 'nested.html' }, result: { success: false, content: 'nested.html' } },
    ];
    expect(extractLatestHtmlArtifact(messages)).toBe('ok.html');
  });

  it('falls back to result content when arguments carry no path', () => {
    expect(
      extractLatestHtmlArtifact([
        { toolName: 'write_file', arguments: '{not valid json', result: { content: 'index.html' }, success: true },
      ]),
    ).toBe('index.html');
    expect(
      extractLatestHtmlArtifact([
        { toolName: 'write_file', arguments: {}, content: '{"path":"from-content.html"}', success: true },
      ]),
    ).toBe('from-content.html');
  });

  it('ignores non-write tools and returns null without html output', () => {
    expect(
      extractLatestHtmlArtifact([
        { toolName: 'read_file', arguments: { path: 'index.html' }, success: true },
        { toolName: 'list_dir', arguments: { path: '.' }, success: true },
        { toolName: 'write_file', arguments: { path: 'data.json' }, success: true },
        null,
        'garbage',
      ]),
    ).toBeNull();
    expect(extractLatestHtmlArtifact([])).toBeNull();
  });
});

describe('SW4 SwarmArtifactPreview rendering', () => {
  it('shows the empty state when no session is selected', () => {
    const html = renderToStaticMarkup(
      createElement(SwarmArtifactPreview, { sessionId: null, workspaceId: 'ws-1', agentName: 'Designer' }),
    );
    expect(html).toContain('data-testid="swarm-artifact-preview"');
    expect(html).toContain('data-testid="swarm-artifact-empty"');
    expect(html).toContain('No HTML output yet. Generated files appear here when the agent finishes.');
    expect(html).toContain('Designer');
    expect(html).toContain('data-testid="swarm-artifact-reload"');
  });

  it('shows the loading state while a session is being inspected', () => {
    const html = renderToStaticMarkup(
      createElement(SwarmArtifactPreview, { sessionId: 'sess-1', workspaceId: 'ws-1', agentName: 'Coder' }),
    );
    expect(html).toContain('Loading preview…');
    expect(html).not.toContain('data-testid="swarm-artifact-empty"');
    expect(html).not.toContain('data-testid="swarm-artifact-frame"');
  });
});

describe('SW4 SwarmAgentChat error banner and status badge', () => {
  const agent: SwarmAgentItem = {
    id: 'child-2',
    parentAgentId: 'root',
    name: 'Writer',
    role: 'Docs',
    status: 'error',
    lastMessage: 'Stopped after 12 tool rounds without a final answer.',
  };
  const messages: SwarmChatMessage[] = [
    { id: 'm1', fromAgentId: 'child-2', toAgentId: null, kind: 'assistant', content: 'Working on docs.' },
  ];

  it('renders a readable error strip when the agent failed with a message', () => {
    const html = renderToStaticMarkup(
      createElement(SwarmAgentChat, { agent, agents: [agent], messages, onBack: () => {} }),
    );
    expect(html).toContain('data-testid="swarm-agent-error"');
    expect(html).toContain('Stopped after 12 tool rounds without a final answer.');
    expect(html).toContain('data-testid="swarm-agent-chat-status"');
    expect(html).toContain('data-testid="swarm-agent-back"');
    expect(html).toContain('data-testid="conversation-message-row"');
    expect(html).toContain('data-role="assistant"');
    expect(html).toContain('Working on docs.');
  });

  it('hides the error strip when the agent has no lastMessage', () => {
    const quiet: SwarmAgentItem = { id: 'child-3', parentAgentId: 'root', name: 'Quiet', role: 'Docs', status: 'error' };
    const html = renderToStaticMarkup(
      createElement(SwarmAgentChat, { agent: quiet, agents: [quiet], messages: [] }),
    );
    expect(html).not.toContain('data-testid="swarm-agent-error"');
    expect(html).toContain('No messages from this agent yet.');
  });
});

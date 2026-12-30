import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveNewSessionWorkspaceId } from '../frontend/src/features/workspacePicker/sessionWorkspace';

const ROOT = path.resolve(__dirname, '..');

function readSource(...segments: string[]): string {
  return fs.readFileSync(path.join(ROOT, ...segments), 'utf8').replace(/\r\n/g, '\n');
}

describe('R15-03 new session workspace selection', () => {
  it('prefers the picker selection, then the route request, then the active workspace', () => {
    expect(
      resolveNewSessionWorkspaceId({
        selectedWorkspaceId: 'ws-picked',
        requestedWorkspaceId: 'ws-route',
        activeWorkspaceId: 'ws-active',
      }),
    ).toBe('ws-picked');
    expect(
      resolveNewSessionWorkspaceId({
        selectedWorkspaceId: null,
        requestedWorkspaceId: 'ws-route',
        activeWorkspaceId: 'ws-active',
      }),
    ).toBe('ws-route');
    expect(
      resolveNewSessionWorkspaceId({
        selectedWorkspaceId: '   ',
        requestedWorkspaceId: null,
        activeWorkspaceId: ' ws-active ',
      }),
    ).toBe('ws-active');
    expect(
      resolveNewSessionWorkspaceId({
        selectedWorkspaceId: null,
        requestedWorkspaceId: '',
        activeWorkspaceId: null,
      }),
    ).toBeNull();
  });

  it('passes the resolved workspace id to the home MessageComposer', () => {
    const page = readSource('frontend/src/pages/NewSessionPage.tsx');
    expect(page).toContain('resolveNewSessionWorkspaceId');
    expect(page).toContain('selectedWorkspaceId: workspaceId');
    expect(page).toContain('requestedWorkspaceId,');
    expect(page).toContain('activeWorkspaceId,');
    expect(page).toContain('workspaceId={composerWorkspaceId}');
    expect(page).toContain('value={workspaceId}');
    expect(page).toContain('onChange={handleWorkspaceChange}');
    expect(page).toContain('refreshWorkspace(nextId)');
    expect(page).toContain('...(workspaceId ? { workspaceId, workspace_id: workspaceId } : {}),');
  });

  it('keeps the composer Library wired to the explicit workspace id and reloads on change', () => {
    const composer = readSource('frontend/src/features/composer/MessageComposer.tsx');
    expect(composer).toContain('workspaceId: activeWorkspaceId ?? undefined');
    expect(composer).toContain('const activeWorkspaceId = workspaceId !== undefined ? workspaceId : internalWorkspaceId;');

    const hook = readSource('frontend/src/features/composer/useMentionItems.ts');
    expect(hook).toContain('explicitWorkspaceId: options.workspaceId');
    expect(hook).toContain('const requestKey = enabled && workspaceId ? `${workspaceId}\\u0000${maxDepth}\\u0000${reloadToken}` : \'\';');
    expect(hook).toContain('}, [enabled, workspaceId, maxDepth, reloadToken, requestKey]);');
  });

  it('emits both id and workspace payload from the picker selection', () => {
    const picker = readSource('frontend/src/features/workspacePicker/WorkspacePicker.tsx');
    expect(picker).toContain('onChange(workspace ? workspace.id : null, workspace);');
  });
});

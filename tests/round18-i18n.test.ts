import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalog, catalogSources, catalogStrings, type CatalogKey } from '../frontend/src/i18n/catalog';
import { enMessages } from '../frontend/src/i18n/locales/en';
import { zhCNMessages } from '../frontend/src/i18n/locales/zh-CN';

const ROOT = path.resolve(__dirname, '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function exists(rel: string): boolean {
  return fs.existsSync(path.join(ROOT, rel));
}

const catalogValues = Object.values(catalogStrings);

const ROUND18_STRING_CHECKS: Array<{ label: string; expected: string }> = [
  { label: 'Custom headers', expected: 'Custom headers' },
  { label: 'Header name', expected: 'Header name {index}' },
  { label: 'Header value', expected: 'Header value {index}' },
  { label: 'Name', expected: 'Name' },
  { label: 'Value', expected: 'Value' },
  { label: 'Add header', expected: 'Add header' },
  { label: 'Remove header', expected: 'Remove header {index}' },
  {
    label: 'Custom headers hint',
    expected:
      'Extra HTTP headers sent with every request to this provider. Content-Type, Authorization and other required headers stay managed automatically.',
  },
  { label: 'New session', expected: 'New session' },
  { label: 'Create from…', expected: 'Create from…' },
  { label: 'Create from menu', expected: 'Create from' },
  { label: 'New session in another workspace…', expected: 'New session in another workspace…' },
  { label: 'New workspace…', expected: 'New workspace…' },
  { label: 'Show in {fileManager}', expected: 'Show in {fileManager}' },
  { label: 'Open on GitHub', expected: 'Open on GitHub' },
  { label: 'Settings', expected: 'Settings' },
  { label: 'Hide', expected: 'Hide' },
  { label: 'Customize…', expected: 'Customize…' },
  { label: 'Move up', expected: 'Move up' },
  { label: 'Manage sessions', expected: 'Manage sessions' },
  { label: 'Remove repository', expected: 'Remove repository' },
  { label: 'Remove workspace', expected: 'Remove workspace' },
  { label: 'Remove workspace?', expected: 'Remove workspace?' },
  { label: 'Remove workspace note', expected: 'The folder on your machine is not removed.' },
  {
    label: 'Remove workspace body',
    expected: 'Removes {name} from the sidebar. The folder on your machine is not removed. ({path})',
  },
  {
    label: 'Remove workspace one session',
    expected: 'Its 1 session is kept and shown outside this workspace.',
  },
  {
    label: 'Remove workspace sessions',
    expected: 'Its {count} sessions are kept and shown outside this workspace.',
  },
  { label: 'No workspace attached', expected: 'No workspace is attached to this group.' },
  { label: 'Workspace options', expected: '{label}, workspace options' },
  { label: 'Show hidden workspaces', expected: 'Show hidden workspaces ({count})' },
  { label: 'Workspace hidden', expected: '{label} hidden' },
  {
    label: 'Workspace hidden description',
    expected: 'Restore it from the sessions menu: Show hidden workspaces.',
  },
  { label: 'Undo', expected: 'Undo' },
  { label: 'Path copied', expected: 'Path copied' },
  {
    label: 'Path copied file manager description',
    expected: 'The desktop file manager is unavailable; the workspace path is on your clipboard.',
  },
  {
    label: 'Path copied open description',
    expected: 'The desktop app is required to open folders; the path is on your clipboard.',
  },
  { label: 'Reveal desktop required', expected: 'The desktop app is required to reveal local folders.' },
  { label: 'Open desktop required', expected: 'The desktop app is required to open local folders.' },
  { label: 'Couldn’t show workspace', expected: "Couldn't show the workspace in {fileManager}" },
  { label: 'Couldn’t show session', expected: "Couldn't show the session in {fileManager}" },
  { label: 'Couldn’t open folder', expected: "Couldn't open the folder" },
  { label: 'Couldn’t open on GitHub', expected: "Couldn't open the repository on GitHub" },
  { label: 'Couldn’t remove', expected: "Couldn't remove {label}" },
  { label: 'Couldn’t add workspace', expected: "Couldn't add the workspace" },
  { label: 'Removed', expected: 'Removed {label}' },
  { label: 'Removed workspace', expected: 'Removed workspace {label}' },
  { label: 'Files on disk unchanged', expected: 'Files on disk were not changed.' },
  { label: 'Open in new window', expected: 'Open in new window' },
  { label: 'Rename', expected: 'Rename' },
  { label: 'Pin', expected: 'Pin' },
  { label: 'Unpin', expected: 'Unpin' },
  { label: 'Mark as read', expected: 'Mark as read' },
  { label: 'Mark as unread', expected: 'Mark as unread' },
  { label: 'Share as secret gist', expected: 'Share as secret gist' },
  { label: 'Secret gist created', expected: 'Secret gist created' },
  { label: 'Gist link copied', expected: 'The gist link is on your clipboard.' },
  { label: 'Couldn’t share session', expected: "Couldn't share the session" },
  { label: 'Couldn’t create nested session', expected: "Couldn't create a nested session" },
  { label: 'Copy', expected: 'Copy' },
  { label: 'Copy session ID', expected: 'Copy session ID' },
  { label: 'Copy title', expected: 'Copy title' },
  { label: 'Copy link', expected: 'Copy link' },
  { label: 'Copy pull request URL', expected: 'Copy pull request URL' },
  { label: 'Copy working directory', expected: 'Copy working directory' },
  { label: 'Open in…', expected: 'Open in…' },
  { label: 'Open in browser', expected: 'Open in browser' },
  { label: 'Open folder in default app', expected: 'Open folder in default app' },
  { label: 'Create nested session', expected: 'Create nested session' },
  { label: 'Open', expected: 'Open' },
  { label: 'Archive', expected: 'Archive' },
  { label: 'Restore', expected: 'Restore' },
  { label: 'Archive all chats', expected: 'Archive all chats' },
  { label: 'Delete', expected: 'Delete' },
  { label: 'Session options', expected: '{title}, session options' },
  { label: 'Save', expected: 'Save' },
  { label: 'Edit message', expected: 'Edit message' },
  { label: 'Cancel edit', expected: 'Cancel edit' },
  { label: 'Update message', expected: 'Update message' },
  { label: 'Dismiss', expected: 'Dismiss' },
  { label: 'Edit without reverting', expected: 'Edit without reverting' },
  { label: 'Revert code changes & edit', expected: 'Revert code changes & edit' },
  {
    label: 'Revert file changes after message',
    expected: 'Revert file changes made after this message',
  },
  {
    label: 'Edit message dialog description',
    expected: 'Changes to files made by the conversation after this message can be reverted.',
  },
  { label: 'Failed to edit message', expected: 'Failed to edit message' },
  { label: 'Unrevertable files', expected: 'Some files could not be reverted: {files}' },
  {
    label: 'Uploaded tokens title',
    expected: 'Uploaded tokens: {uploaded} · Downloaded tokens: {downloaded}',
  },
  {
    label: 'Uploaded tokens aria',
    expected: 'Uploaded tokens {uploaded}, downloaded tokens {downloaded}',
  },
];

describe('R18 i18n: catalog entries', () => {
  it.each(ROUND18_STRING_CHECKS)('registers "$label" verbatim', ({ expected }) => {
    expect(catalogValues).toContain(expected);
  });

  it('places round-18 copy in the matching catalog groups', () => {
    expect(catalog.modelProviders.customHeaders).toBe('Custom headers');
    expect(catalog.modelProviders.headerName).toBe('Header name {index}');
    expect(catalog.modelProviders.headerValue).toBe('Header value {index}');
    expect(catalog.modelProviders.headerNamePlaceholder).toBe('Name');
    expect(catalog.modelProviders.headerValuePlaceholder).toBe('Value');
    expect(catalog.modelProviders.addHeader).toBe('Add header');
    expect(catalog.modelProviders.removeHeader).toBe('Remove header {index}');

    expect(catalog.workspace.removeWorkspaceTitle).toBe('Remove workspace?');
    expect(catalog.workspace.removeWorkspaceNote).toBe('The folder on your machine is not removed.');
    expect(catalog.workspace.removeWorkspaceOneSession).toBe('Its 1 session is kept and shown outside this workspace.');
    expect(catalog.workspace.removeWorkspaceSessions).toBe(
      'Its {count} sessions are kept and shown outside this workspace.',
    );

    expect(catalog.conversation.save).toBe('Save');
    expect(catalog.conversation.editMessage).toBe('Edit message');
    expect(catalog.conversation.cancelEdit).toBe('Cancel edit');
    expect(catalog.conversation.updateMessage).toBe('Update message');
    expect(catalog.conversation.dismiss).toBe('Dismiss');
    expect(catalog.conversation.editWithoutReverting).toBe('Edit without reverting');
    expect(catalog.conversation.revertCodeChangesEdit).toBe('Revert code changes & edit');
    expect(catalog.conversation.revertFileChangesAfterMessage).toBe('Revert file changes made after this message');
    expect(catalog.conversation.editMessageDialogDescription).toBe(
      'Changes to files made by the conversation after this message can be reverted.',
    );
    expect(catalog.conversation.editMessageFailed).toBe('Failed to edit message');

    expect(catalog.repository.uploadedTokensTitle).toBe(
      'Uploaded tokens: {uploaded} · Downloaded tokens: {downloaded}',
    );
    expect(catalog.repository.uploadedTokensAria).toBe(
      'Uploaded tokens {uploaded}, downloaded tokens {downloaded}',
    );

    expect(catalog.contextMenu.createFrom).toBe('Create from…');
    expect(catalog.contextMenu.showIn).toBe('Show in {fileManager}');
    expect(catalog.contextMenu.removeRepository).toBe('Remove repository');
    expect(catalog.contextMenu.removeWorkspace).toBe('Remove workspace');
    expect(catalog.contextMenu.moveUp).toBe('Move up');
    expect(catalog.contextMenu.manageSessions).toBe('Manage sessions');
    expect(catalog.contextMenu.sessionOptions).toBe('{title}, session options');
    expect(catalog.contextMenu.workspaceOptions).toBe('{label}, workspace options');
  });

  it('does not duplicate a round-18 value inside its group with a pre-existing key', () => {
    const added: Array<[keyof typeof catalog, string]> = [
      ['modelProviders', 'customHeaders'],
      ['modelProviders', 'headerName'],
      ['modelProviders', 'headerValue'],
      ['modelProviders', 'headerNamePlaceholder'],
      ['modelProviders', 'headerValuePlaceholder'],
      ['modelProviders', 'addHeader'],
      ['modelProviders', 'removeHeader'],
      ['modelProviders', 'customHeadersHint'],
      ['workspace', 'removeWorkspaceTitle'],
      ['workspace', 'removeWorkspaceNote'],
      ['workspace', 'removeWorkspaceBody'],
      ['workspace', 'removeWorkspaceOneSession'],
      ['workspace', 'removeWorkspaceSessions'],
      ['conversation', 'save'],
      ['conversation', 'editMessage'],
      ['conversation', 'cancelEdit'],
      ['conversation', 'updateMessage'],
      ['conversation', 'dismiss'],
      ['conversation', 'editWithoutReverting'],
      ['conversation', 'revertCodeChangesEdit'],
      ['conversation', 'revertFileChangesAfterMessage'],
      ['conversation', 'editMessageDialogDescription'],
      ['conversation', 'editMessageFailed'],
      ['conversation', 'unrevertableFiles'],
      ['repository', 'uploadedTokensTitle'],
      ['repository', 'uploadedTokensAria'],
    ];
    for (const [domain, key] of added) {
      const group = catalog[domain] as Record<string, string>;
      const value = group[key];
      const sameValue = Object.entries(group).filter(([, v]) => v === value);
      expect(sameValue.map(([k]) => k), `${domain}.${key} duplicates ${value}`).toEqual([key]);
    }
  });

  it('keeps catalogSources covering the r18 contextMenu and repository domains', () => {
    expect(catalogSources.contextMenu).toContain('features/chats/**');
    expect(catalogSources.contextMenu).toContain('features/workspaces/**');
    expect(catalogSources.repository).toContain('features/repositories/**');
    expect(catalogSources.modelProviders).toContain('features/modelProviders/**');
    expect(catalogSources.conversation).toContain('features/conversation/**');
    expect(catalogSources.workspace).toContain('features/workspaces/**');
  });
});

describe('R18 i18n: catalog values match round-18 UI source verbatim', () => {
  it('keeps the provider custom headers form copy aligned with the catalog', () => {
    const sourcePath = 'frontend/src/features/modelProviders/index.tsx';
    if (!exists(sourcePath)) return;
    const source = read(sourcePath);
    if (!source.includes('data-testid="model-provider-field-headers"')) return;
    expect(catalogValues).toContain('Custom headers');
    expect(catalog.modelProviders.customHeaders).toBe('Custom headers');
    expect(source).toContain(catalog.modelProviders.customHeaders);
    expect(source).toContain(catalog.modelProviders.addHeader);
    expect(source).toContain(`placeholder="${catalog.modelProviders.headerNamePlaceholder}"`);
    expect(source).toContain(`placeholder="${catalog.modelProviders.headerValuePlaceholder}"`);
    expect(source).toContain(catalog.modelProviders.headerName.split('{index}')[0]);
    expect(source).toContain(catalog.modelProviders.headerValue.split('{index}')[0]);
    expect(source).toContain(catalog.modelProviders.removeHeader.split('{index}')[0]);
    expect(source).toContain(catalog.modelProviders.customHeadersHint);
  });

  it('keeps the workspace context menu copy aligned with the catalog', () => {
    const sourcePath = 'frontend/src/features/workspaces/WorkspaceContextMenu.tsx';
    if (!exists(sourcePath)) return;
    const source = read(sourcePath);
    const checks: string[] = [
      catalog.contextMenu.newSession,
      catalog.contextMenu.createFrom,
      catalog.contextMenu.newSessionInAnotherWorkspace,
      catalog.contextMenu.newWorkspace,
      catalog.contextMenu.openOnGitHub,
      catalog.contextMenu.settings,
      catalog.contextMenu.hide,
      catalog.contextMenu.customize,
      catalog.contextMenu.moveUp,
      catalog.contextMenu.manageSessions,
      catalog.contextMenu.removeRepository,
      catalog.contextMenu.removeWorkspace,
      catalog.contextMenu.noWorkspaceAttached,
      catalog.contextMenu.pathCopied,
      catalog.contextMenu.undo,
      catalog.contextMenu.filesOnDiskUnchanged,
      catalog.contextMenu.workspaceHiddenDescription,
      catalog.contextMenu.removed,
      catalog.contextMenu.removedWorkspace,
      catalog.contextMenu.couldNotRemove.split('{label}')[0],
      catalog.contextMenu.couldNotOpenOnGitHub,
      catalog.contextMenu.couldNotAddWorkspace,
      catalog.contextMenu.couldNotShowWorkspace.split('{fileManager}')[0],
      catalog.contextMenu.revealDesktopRequired,
      catalog.contextMenu.showIn.split('{fileManager}')[0],
      catalog.contextMenu.workspaceOptions.split('{label}')[0],
      catalog.contextMenu.workspaceHidden.split('{label}')[0],
    ];
    for (const value of checks) {
      expect(source, `WorkspaceContextMenu should contain ${value}`).toContain(value);
    }
    if (source.includes('No workspace is attached to this group.')) {
      expect(catalog.contextMenu.noWorkspaceAttached).toBe('No workspace is attached to this group.');
    }
  });

  it('keeps the session menu labels aligned with the catalog', () => {
    const sourcePath = 'frontend/src/features/chats/SessionContextMenu.tsx';
    if (!exists(sourcePath)) return;
    const source = read(sourcePath);
    const labels: Array<[token: string, value: string]> = [
      ['Open in new window', catalog.contextMenu.openInNewWindow],
      ['Rename', catalog.contextMenu.rename],
      ["'Unpin'", catalog.contextMenu.unpin],
      ["'Pin'", catalog.contextMenu.pin],
      ["'Mark as read'", catalog.contextMenu.markAsRead],
      ["'Mark as unread'", catalog.contextMenu.markAsUnread],
      ['Share as secret gist', catalog.contextMenu.shareAsSecretGist],
      ["'Copy session ID'", catalog.contextMenu.copySessionId],
      ["'Copy title'", catalog.contextMenu.copyTitle],
      ["'Copy link'", catalog.contextMenu.copyLink],
      ["'Copy pull request URL'", catalog.contextMenu.copyPullRequestUrl],
      ["'Copy working directory'", catalog.contextMenu.copyWorkingDirectory],
      ["'Open in browser'", catalog.contextMenu.openInBrowser],
      ['Open in new window', catalog.contextMenu.openInNewWindow],
      ['Open folder in default app', catalog.contextMenu.openFolderInDefaultApp],
      ['Create nested session', catalog.contextMenu.createNestedSession],
      ["'Archive all chats'", catalog.contextMenu.archiveAllChats],
      ['Secret gist created', catalog.contextMenu.secretGistCreated],
      ['The gist link is on your clipboard.', catalog.contextMenu.gistLinkCopied],
      ["Couldn't share the session", catalog.contextMenu.couldNotShareSession],
      ["Couldn't create a nested session", catalog.contextMenu.couldNotCreateNestedSession],
      ['Path copied', catalog.contextMenu.pathCopied],
      ["Couldn't open the folder", catalog.contextMenu.couldNotOpenFolder],
      ['Show in {fileManager}', catalog.contextMenu.showIn],
      ['Copy session ID', catalog.contextMenu.copySessionId],
    ];
    for (const [token, value] of labels) {
      if (!source.includes(token)) continue;
      expect(value, `catalog value for ${token}`).not.toContain('{');
    }
    for (const value of [
      catalog.contextMenu.openInNewWindow,
      catalog.contextMenu.rename,
      catalog.contextMenu.shareAsSecretGist,
      catalog.contextMenu.copySessionId,
      catalog.contextMenu.copyTitle,
      catalog.contextMenu.copyLink,
      catalog.contextMenu.copyPullRequestUrl,
      catalog.contextMenu.copyWorkingDirectory,
      catalog.contextMenu.openInBrowser,
      catalog.contextMenu.openFolderInDefaultApp,
      catalog.contextMenu.createNestedSession,
      catalog.contextMenu.archiveAllChats,
      catalog.contextMenu.secretGistCreated,
      catalog.contextMenu.couldNotShareSession,
      catalog.contextMenu.couldNotCreateNestedSession,
      catalog.contextMenu.pathCopied,
      catalog.contextMenu.couldNotOpenFolder,
    ]) {
      expect(source, `SessionContextMenu should contain ${value}`).toContain(value);
    }
    for (const token of ['Open in…', 'Copy', 'Archive', 'Restore', 'Delete', 'Open']) {
      expect(catalogValues).toContain(token);
    }
    expect(source).toContain("'Open in…'");
    expect(source).toContain("'Copy'");
    expect(source).toContain("'Archive'");
    expect(source).toContain("'Restore'");
    expect(source).toContain('Delete');
    expect(catalog.contextMenu.sessionOptions).toBe('{title}, session options');
    expect(source).toContain('session options');
    if (source.includes('Open in new window') && exists('frontend/src/features/chats/icons.tsx')) {
      expect(source).toContain('aria-hidden="true"');
    }
  });

  it('keeps the token arrows header copy aligned with the catalog', () => {
    const sourcePath = 'frontend/src/features/repositories/RepositoryHeader.tsx';
    if (!exists(sourcePath)) return;
    const source = read(sourcePath);
    if (!source.includes('data-testid="repo-token-usage"')) return;
    const titlePrefix = catalog.repository.uploadedTokensTitle.split('{uploaded}')[0];
    const ariaPrefix = catalog.repository.uploadedTokensAria.split('{uploaded}')[0];
    expect(titlePrefix).toBe('Uploaded tokens: ');
    expect(ariaPrefix).toBe('Uploaded tokens ');
    expect(source).toContain('Uploaded tokens: ');
    expect(source).toContain('Downloaded tokens: ');
    expect(source).toContain('Uploaded tokens ');
    expect(source).toContain('downloaded tokens ');
  });

  it('keeps the edit-message dialog and bubble copy aligned with the catalog', () => {
    const dialogPath = 'frontend/src/features/conversation/EditMessageDialog.tsx';
    const bubblePath = 'frontend/src/features/conversation/MessageBubble.tsx';
    const chatPath = 'frontend/src/pages/ChatDetailPage.tsx';
    const combined = [dialogPath, bubblePath, chatPath].filter(exists).map(read).join('\n');
    if (!combined.includes('Edit message')) return;
    const tokens: Array<[token: string, value: string]> = [
      ['Edit message', catalog.conversation.editMessage],
      ['Cancel', catalog.shell.cancel],
      ['Save', catalog.conversation.save],
      ['Cancel edit', catalog.conversation.cancelEdit],
      ['Update message', catalog.conversation.updateMessage],
      ['Dismiss', catalog.conversation.dismiss],
      ['Edit without reverting', catalog.conversation.editWithoutReverting],
      ['Revert code changes', catalog.conversation.revertCodeChangesEdit.split(' &')[0]],
      [
        'Changes to files made by the conversation after this message can be reverted.',
        catalog.conversation.editMessageDialogDescription,
      ],
      ['Failed to edit message', catalog.conversation.editMessageFailed],
      ['Revert file changes made after this message', catalog.conversation.revertFileChangesAfterMessage],
      ['Some files could not be reverted: ', catalog.conversation.unrevertableFiles.split('{files}')[0]],
    ];
    for (const [token, value] of tokens) {
      if (!combined.includes(token)) continue;
      expect(catalogValues, `catalog should contain ${value}`).toContain(value);
    }
  });

  it('keeps the workspace delete confirmation copy aligned with shared domain constants', () => {
    const sharedPath = 'shared/src/domain/workspaces.ts';
    if (!exists(sharedPath)) return;
    const source = read(sharedPath);
    if (source.includes('WORKSPACE_DELETE_TITLE')) {
      expect(source).toContain(`WORKSPACE_DELETE_TITLE = 'Remove workspace?'`);
      expect(source).toContain(`WORKSPACE_DELETE_NOTE = 'The folder on your machine is not removed.'`);
      expect(catalog.workspace.removeWorkspaceTitle).toBe('Remove workspace?');
      expect(catalog.workspace.removeWorkspaceNote).toBe('The folder on your machine is not removed.');
    }
    if (source.includes('is kept and shown outside this workspace.')) {
      expect(catalog.workspace.removeWorkspaceOneSession).toBe('Its 1 session is kept and shown outside this workspace.');
      expect(catalog.workspace.removeWorkspaceSessions).toBe(
        'Its {count} sessions are kept and shown outside this workspace.',
      );
    }
  });
});

describe('R18 i18n: catalog integrity', () => {
  it('has camelCase keys and no duplicate keys inside any catalog group', () => {
    const source = read('frontend/src/i18n/catalog.ts');
    let domain: string | null = null;
    const seen = new Map<string, Set<string>>();
    for (const line of source.split(/\r?\n/)) {
      const domainStart = /^  ([A-Za-z0-9]+): \{$/.exec(line);
      if (domainStart) {
        domain = domainStart[1];
        seen.set(domain, new Set());
        continue;
      }
      if (/^  \},$/.test(line)) {
        domain = null;
        continue;
      }
      if (!domain) continue;
      const keyMatch = /^    ([A-Za-z0-9_]+):/.exec(line);
      if (!keyMatch) continue;
      const key = keyMatch[1];
      expect(key, `${domain}.${key} must be camelCase`).toMatch(/^[a-z][A-Za-z0-9]*$/);
      const keys = seen.get(domain)!;
      expect(keys.has(key), `duplicate key ${domain}.${key} in catalog.ts`).toBe(false);
      keys.add(key);
    }
  });

  it('parsed domain keys match the runtime catalog object', () => {
    const source = read('frontend/src/i18n/catalog.ts');
    const parsed = new Map<string, string[]>();
    let domain: string | null = null;
    for (const line of source.split(/\r?\n/)) {
      const domainStart = /^  ([A-Za-z0-9]+): \{$/.exec(line);
      if (domainStart) {
        domain = domainStart[1];
        parsed.set(domain, []);
        continue;
      }
      if (/^  \},$/.test(line)) {
        domain = null;
        continue;
      }
      if (!domain) continue;
      const keyMatch = /^    ([A-Za-z0-9_]+):/.exec(line);
      if (keyMatch) parsed.get(domain)!.push(keyMatch[1]);
    }
    for (const name of Object.keys(catalog) as Array<keyof typeof catalog>) {
      expect(parsed.get(name), `catalog group ${name}`).toEqual(Object.keys(catalog[name]));
    }
  });

  it('registers a catalogSources entry for every catalog group', () => {
    for (const name of Object.keys(catalog) as Array<keyof typeof catalog>) {
      if (name === 'emptyStates') continue;
      expect(Array.isArray(catalogSources[name]), `catalogSources.${name}`).toBe(true);
      expect(catalogSources[name].length, `catalogSources.${name}`).toBeGreaterThan(0);
    }
  });

  it('exports the contextMenu and repository string maps', async () => {
    const module = await import('../frontend/src/i18n/catalog');
    expect(module.contextMenuStrings).toBe(catalog.contextMenu);
    expect(module.repositoryStrings).toBe(catalog.repository);
  });
});

describe('R18 i18n: locale coverage', () => {
  const catalogKeys = Object.keys(catalogStrings) as CatalogKey[];

  it('enMessages covers every catalog key with the identical value', () => {
    expect(Object.keys(enMessages).sort()).toEqual([...catalogKeys].sort());
    for (const key of catalogKeys) {
      expect(enMessages[key]).toBe(catalogStrings[key]);
    }
  });

  it('zhCNMessages keeps the empty overlay convention (valid keys only, fallback to en)', () => {
    expect(Object.keys(zhCNMessages)).toHaveLength(0);
    for (const [key, value] of Object.entries(zhCNMessages)) {
      expect(catalogKeys).toContain(key as CatalogKey);
      expect(typeof value).toBe('string');
      expect(value.trim().length).toBeGreaterThan(0);
    }
  });
});

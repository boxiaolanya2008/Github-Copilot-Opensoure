import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Account } from '@shared/domain/accounts';

const mocks = vi.hoisted(() => ({
  wsInvoke: vi.fn(),
  eventHandlers: new Set<(event: Record<string, unknown>) => void>(),
  statusHandlers: new Set<(status: string) => void>(),
}));

vi.mock('@/protocol/client', () => ({
  wsInvoke: mocks.wsInvoke,
  onServerEvent: (handler: (event: Record<string, unknown>) => void) => {
    mocks.eventHandlers.add(handler);
    return () => {
      mocks.eventHandlers.delete(handler);
    };
  },
  onSocketStatus: (handler: (status: string) => void) => {
    mocks.statusHandlers.add(handler);
    return () => {
      mocks.statusHandlers.delete(handler);
    };
  },
}));

import {
  AUTH_STATE_CHANGED_EVENT,
  accountStore,
  bindAccountEvents,
  requestAccountsList,
  requestGithubOAuthStart,
  requestGithubOAuthStatus,
  selectAuthState,
  signOutAll,
} from '@/stores/accountStore';

const globalScope = globalThis as unknown as { window?: unknown; CustomEvent?: unknown };

const octocat: Account = {
  id: 'acc-1',
  kind: 'github',
  login: 'octocat',
  name: 'The Octocat',
  host: 'github.com',
  avatarUrl: 'https://github.com/octocat.png',
  isDefault: true,
};

let dispatchEvent: ReturnType<typeof vi.fn>;

function emitServerEvent(event: Record<string, unknown>): void {
  for (const handler of mocks.eventHandlers) handler(event);
}

async function loadAccounts(accounts: Account[]): Promise<void> {
  mocks.wsInvoke.mockResolvedValueOnce({ accounts });
  await requestAccountsList();
}

beforeEach(() => {
  accountStore.getState().reset();
  mocks.wsInvoke.mockReset();
  mocks.eventHandlers.clear();
  mocks.statusHandlers.clear();
  dispatchEvent = vi.fn();
  globalScope.window = { dispatchEvent };
});

afterEach(() => {
  accountStore.getState().reset();
  delete globalScope.window;
});

describe('accountStore auth state derivation', () => {
  it('starts unauthenticated with no accounts loaded', () => {
    const state = accountStore.getState();
    expect(state.isAuthenticated).toBe(false);
    expect(state.accountsLoaded).toBe(false);
    expect(state.authRequired).toBe(false);
    expect(state.activeAccount).toBeNull();
    expect(selectAuthState(state)).toEqual({
      isAuthenticated: false,
      accountsLoaded: false,
      authRequired: false,
      activeAccount: null,
      user: null,
    });
  });

  it('is authenticated after accounts load with a default account', async () => {
    await loadAccounts([octocat]);
    const state = accountStore.getState();
    expect(mocks.wsInvoke).toHaveBeenCalledWith('list_accounts', {}, { queueIfDisconnected: true });
    expect(state.accountsLoaded).toBe(true);
    expect(state.isAuthenticated).toBe(true);
    expect(state.authRequired).toBe(false);
    expect(state.activeAccount?.id).toBe('acc-1');
    expect(state.defaultAccountId).toBe('acc-1');
    expect(state.user?.login).toBe('octocat');
  });

  it('requires auth once an empty account list has loaded', async () => {
    await loadAccounts([]);
    const state = accountStore.getState();
    expect(state.accountsLoaded).toBe(true);
    expect(state.isAuthenticated).toBe(false);
    expect(state.authRequired).toBe(true);
    expect(state.activeAccount).toBeNull();
    expect(state.user).toBeNull();
    expect(state.authIssue?.reason).toBe('missing_token');
  });

  it('refreshes accounts on account_login_succeeded', async () => {
    await loadAccounts([]);
    const unbind = bindAccountEvents();
    try {
      mocks.wsInvoke.mockResolvedValueOnce({ accounts: [octocat] });
      emitServerEvent({ type: 'account_login_succeeded', account_id: 'acc-1', kind: 'github' });
      expect(mocks.wsInvoke).toHaveBeenCalledWith('list_accounts', {}, { queueIfDisconnected: true });
      await vi.waitFor(() => {
        expect(accountStore.getState().isAuthenticated).toBe(true);
      });
      const state = accountStore.getState();
      expect(state.accounts.map((account) => account.id)).toEqual(['acc-1']);
      expect(state.activeAccount?.id).toBe('acc-1');
      expect(state.user?.login).toBe('octocat');
      expect(state.authRequired).toBe(false);
      expect(state.accountAuthorizationGenerations['acc-1']).toBe(1);
    } finally {
      unbind();
    }
  });

  it('records login failure messages from account_login_failed', async () => {
    const unbind = bindAccountEvents();
    try {
      emitServerEvent({ type: 'account_login_failed', kind: 'github', message: 'Authorization denied' });
      expect(accountStore.getState().authError).toBe('Authorization denied');
      expect(accountStore.getState().isAuthenticating).toBe(false);
    } finally {
      unbind();
    }
  });

  it('clears auth state and notifies on github_logout_success', async () => {
    await loadAccounts([octocat]);
    dispatchEvent.mockClear();
    const unbind = bindAccountEvents();
    try {
      emitServerEvent({ type: 'github_logout_success' });
      const state = accountStore.getState();
      expect(state.isAuthenticated).toBe(false);
      expect(state.accounts).toEqual([]);
      expect(state.accountsLoaded).toBe(false);
      expect(state.authRequired).toBe(false);
      expect(state.activeAccount).toBeNull();
      expect(state.user).toBeNull();
      expect(dispatchEvent).toHaveBeenCalledTimes(1);
      const event = dispatchEvent.mock.calls[0][0] as CustomEvent;
      expect(event.type).toBe(AUTH_STATE_CHANGED_EVENT);
      expect(event.detail.isAuthenticated).toBe(false);
      expect(event.detail.accountsLoaded).toBe(false);
    } finally {
      unbind();
    }
  });

  it('signOutAll invokes logout_github, clears state and notifies', async () => {
    await loadAccounts([octocat]);
    dispatchEvent.mockClear();
    mocks.wsInvoke.mockResolvedValueOnce({ ok: true });
    await signOutAll();
    expect(mocks.wsInvoke).toHaveBeenCalledWith('logout_github', {}, { queueIfDisconnected: false });
    const state = accountStore.getState();
    expect(state.isAuthenticated).toBe(false);
    expect(state.accounts).toEqual([]);
    expect(state.user).toBeNull();
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
    const event = dispatchEvent.mock.calls[0][0] as CustomEvent;
    expect(event.type).toBe(AUTH_STATE_CHANGED_EVENT);
    expect(event.detail.isAuthenticated).toBe(false);
  });

  it('does not crash when window is unavailable', async () => {
    delete globalScope.window;
    await expect(loadAccounts([octocat])).resolves.toBeUndefined();
    expect(accountStore.getState().isAuthenticated).toBe(true);
  });
});

describe('GitHub OAuth command wrappers', () => {
  it('starts OAuth with the optional host', async () => {
    const payload = {
      started: true,
      authorizeUrl: 'https://github.com/login/oauth/authorize?client_id=x',
      state: 'state-1',
      redirectUri: 'http://127.0.0.1:53682/oauth/github/callback',
      opened: true,
      host: 'ghe.example.com',
    };
    mocks.wsInvoke.mockResolvedValueOnce(payload);
    await expect(requestGithubOAuthStart('ghe.example.com')).resolves.toEqual(payload);
    expect(mocks.wsInvoke).toHaveBeenCalledWith(
      'github_oauth_start',
      { host: 'ghe.example.com' },
      { timeoutMs: 15000, queueIfDisconnected: false },
    );
  });

  it('starts OAuth without host parameters by default', async () => {
    mocks.wsInvoke.mockResolvedValueOnce({ started: true, authorizeUrl: 'https://github.com/x', state: 's', redirectUri: 'r', opened: false });
    await requestGithubOAuthStart();
    expect(mocks.wsInvoke).toHaveBeenCalledWith('github_oauth_start', {}, { timeoutMs: 15000, queueIfDisconnected: false });
  });

  it('polls OAuth status', async () => {
    const payload = { status: 'authorized', account: octocat, host: 'github.com' };
    mocks.wsInvoke.mockResolvedValueOnce(payload);
    await expect(requestGithubOAuthStatus()).resolves.toEqual(payload);
    expect(mocks.wsInvoke).toHaveBeenCalledWith('github_oauth_status', {}, { timeoutMs: 5000, queueIfDisconnected: false });
  });

  it('propagates backend errors from both OAuth commands', async () => {
    mocks.wsInvoke.mockRejectedValueOnce(new Error('github_oauth_not_configured'));
    await expect(requestGithubOAuthStart()).rejects.toThrow('github_oauth_not_configured');
    mocks.wsInvoke.mockRejectedValueOnce(new Error('transport lost'));
    await expect(requestGithubOAuthStatus()).rejects.toThrow('transport lost');
  });
});

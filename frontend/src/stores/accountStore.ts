import { createStore, useStore } from '@/lib/store';
import { clearPersistedAuth, readPersistedAuth, writePersistedAuth } from '@/lib/authPersistence';
import { onServerEvent, onSocketStatus, wsInvoke } from '@/protocol/client';
import {
  ACCOUNT_COMMANDS,
  ACCOUNT_EVENTS,
  pickDefaultGitHubAccount,
  supportsGenericAuthRecovery,
  type Account,
  type AccountAuthIssue,
  type AccountsListPayload,
  type PollLoginPayload,
  type RefreshAccountAuthPayload,
  type SignInPayload,
  type StartLoginPayload,
} from '@shared/domain/accounts';

export interface AccountUser {
  login: string;
  name: string | null;
  avatarUrl: string | null;
}

export interface CopilotAppPolicy {
  copilotApp: string | null;
  copilotPlan: string | null;
  accessTypeSku: string | null;
}

export interface CopilotQuotaSnapshot {
  canUpgradePlan: boolean | null;
  quotaHasQuota: boolean | null;
  quotaOverageEntitlement: number | null;
  quotaOverageCount: number | null;
}

export interface SetAuthenticatedMetadata {
  accountId?: string;
  hasCopilotAccess?: boolean | null;
  copilotPlan?: string | null;
  canUpgradePlan?: boolean | null;
  accessTypeSku?: string | null;
  copilotTrackingId?: string | null;
  tokenBasedBilling?: boolean | null;
  copilotApp?: string | null;
  isStaff?: boolean | null;
  isGithubStaff?: boolean;
  quotaHasQuota?: boolean | null;
  quotaOverageEntitlement?: number | null;
  quotaOverageCount?: number | null;
}

export interface GithubOAuthStartPayload {
  started: boolean;
  authorizeUrl: string;
  state: string;
  redirectUri: string;
  opened: boolean;
  host?: string;
}

export interface GithubOAuthStatusPayload {
  status: 'idle' | 'pending' | 'authorized' | 'error';
  account?: Account;
  message?: string;
  host?: string;
}

export interface AuthStateSnapshot {
  isAuthenticated: boolean;
  accountsLoaded: boolean;
  authRequired: boolean;
  activeAccount: Account | null;
  user: AccountUser | null;
}

export const AUTH_STATE_CHANGED_EVENT = 'copilot:auth-changed';

export interface AccountStoreState {
  isAuthenticated: boolean;
  isAuthenticating: boolean;
  isLoadingAuth: boolean;
  hasAuthStartupError: boolean;
  authError: string | null;
  user: AccountUser | null;
  authIssue: AccountAuthIssue | null;
  accountAuthIssues: Record<string, AccountAuthIssue>;
  permissionAuthIssues: AccountAuthIssue[];
  permissionPromptConsumed: boolean;
  isReauthDialogOpen: boolean;
  reauthDialogIssue: AccountAuthIssue | null;
  lastReauthorizedAccountId: string | null;
  lastReauthorizedRequestId: string | null;
  accountAuthorizationGenerations: Record<string, number>;
  authenticatingAccountId: string | null;
  authenticatingRequestId: string | null;
  hasCopilotAccess: boolean | null;
  copilotPlan: string | null;
  canUpgradePlan: boolean | null;
  accessTypeSku: string | null;
  copilotTrackingId: string | null;
  tokenBasedBilling: boolean | null;
  copilotApp: string | null;
  copilotAppPolicyByAccountId: Record<string, CopilotAppPolicy>;
  isStaff: boolean | null;
  githubStaffByAccountId: Record<string, boolean>;
  quotaHasQuota: boolean | null;
  quotaOverageEntitlement: number | null;
  quotaOverageCount: number | null;
  copilotQuotaByAccountId: Record<string, CopilotQuotaSnapshot>;
  copilotMetadataLoading: boolean;
  userCode: string | null;
  verificationUri: string | null;
  loginExpiresAt: number | null;
  accounts: Account[];
  accountsLoaded: boolean;
  activeAccount: Account | null;
  authRequired: boolean;
  staffAggregateResolved: boolean;
  gistSharingUnavailableReason: string | null | undefined;
  defaultAccountId: string | null;
  persistedAccountId: string | null;
  viewerVerifiedEmails: string[];
  startAuthenticating: () => void;
  startAccountAuthenticating: (accountId?: string | null, requestId?: string | null) => void;
  setDeviceCode: (userCode: string, verificationUri: string, expiresAt?: number | null) => void;
  setAuthenticated: (user?: AccountUser | null, metadata?: SetAuthenticatedMetadata | null) => void;
  setPermissionAuthIssue: (issue: AccountAuthIssue) => void;
  setAuthRequired: (issue: AccountAuthIssue) => void;
  clearAuthIssue: () => void;
  clearValidatedAccountAuthIssue: (accountIds: string[]) => void;
  setAuthLoaded: () => void;
  setAuthStartupError: () => void;
  setAuthError: (message: string) => void;
  interruptAuthFlow: () => void;
  setAccountAuthRefreshed: (accountId: string, requestId?: string | null, force?: boolean) => void;
  openReauthDialog: () => void;
  setViewerVerifiedEmails: (emails: string[] | null | undefined) => void;
  clearAuthFlow: () => void;
  reset: () => void;
  setAccounts: (accounts: Account[], gistSharingUnavailableReason?: string | null) => void;
  applyAccountsPayload: (accounts: Account[], gistSharingUnavailableReason?: string | null) => void;
}

function githubUserFromAccounts(accounts: Account[], preferredAccountId?: string | null): AccountUser | null {
  const githubAccounts = accounts.filter((account) => account.kind === 'github');
  const account =
    githubAccounts.find((item) => item.isDefault) ??
    (preferredAccountId ? githubAccounts.find((item) => item.id === preferredAccountId) : undefined) ??
    githubAccounts[0];
  if (!account) return null;
  return { login: account.login, name: account.name, avatarUrl: account.avatarUrl };
}

function currentAuthIssue(state: AccountStoreState): AccountAuthIssue | null {
  return (
    state.authIssue ??
    Object.values(state.accountAuthIssues).at(-1) ??
    state.permissionAuthIssues[0] ??
    null
  );
}

function isAuthIssueForOtherAccount(issue: AccountAuthIssue | null, defaultAccountId: string | null): boolean {
  return issue?.reason === 'github_account_token_unavailable' && issue.accountId != null && defaultAccountId != null && issue.accountId !== defaultAccountId;
}

function removeIssuesFor(issues: Record<string, AccountAuthIssue>, accountIds: string[]): Record<string, AccountAuthIssue> {
  if (!accountIds.some((accountId) => accountId in issues)) return issues;
  return Object.fromEntries(Object.entries(issues).filter(([accountId]) => !accountIds.includes(accountId)));
}

function resolveIssueAccount(state: AccountStoreState, issue: AccountAuthIssue): Account | null {
  if (issue.reason === 'github_insufficient_scopes') {
    return state.accounts.find((account) => account.id === issue.accountId && supportsGenericAuthRecovery(account)) ?? null;
  }
  if (issue.accountId) {
    const byId = state.accounts.find((account) => account.id === issue.accountId);
    if (byId) return byId;
  }
  if (issue.accountLogin) {
    const byLogin = state.accounts.find((account) => account.login === issue.accountLogin);
    if (byLogin) return byLogin;
  }
  return (
    state.accounts.find((account) => account.isDefault && supportsGenericAuthRecovery(account)) ??
    state.accounts.find((account) => supportsGenericAuthRecovery(account)) ??
    null
  );
}

function issueWithAccount(state: AccountStoreState, issue: AccountAuthIssue): AccountAuthIssue | null {
  const resolved = resolveIssueAccount(state, issue);
  if (!resolved) return null;
  return { ...issue, accountId: resolved.id };
}

function latestIssue(state: AccountStoreState): AccountAuthIssue | null {
  const issue = currentAuthIssue(state);
  return issue ? issueWithAccount(state, issue) : null;
}

function latestReauthSource(state: AccountStoreState): AccountAuthIssue | null {
  return state.reauthDialogIssue ?? latestIssue(state);
}

const INITIAL_ACCOUNT_STATE: Omit<AccountStoreState, keyof AccountStoreActions> = {
  isAuthenticated: false,
  isAuthenticating: false,
  isLoadingAuth: true,
  hasAuthStartupError: false,
  authError: null,
  user: null,
  authIssue: null,
  accountAuthIssues: {},
  permissionAuthIssues: [],
  permissionPromptConsumed: false,
  isReauthDialogOpen: false,
  reauthDialogIssue: null,
  lastReauthorizedAccountId: null,
  lastReauthorizedRequestId: null,
  accountAuthorizationGenerations: {},
  authenticatingAccountId: null,
  authenticatingRequestId: null,
  hasCopilotAccess: null,
  copilotPlan: null,
  canUpgradePlan: null,
  accessTypeSku: null,
  copilotTrackingId: null,
  tokenBasedBilling: null,
  copilotApp: null,
  copilotAppPolicyByAccountId: {},
  isStaff: null,
  githubStaffByAccountId: {},
  quotaHasQuota: null,
  quotaOverageEntitlement: null,
  quotaOverageCount: null,
  copilotQuotaByAccountId: {},
  copilotMetadataLoading: false,
  userCode: null,
  verificationUri: null,
  loginExpiresAt: null,
  accounts: [],
  accountsLoaded: false,
  activeAccount: null,
  authRequired: false,
  staffAggregateResolved: false,
  gistSharingUnavailableReason: undefined,
  defaultAccountId: null,
  persistedAccountId: null,
  viewerVerifiedEmails: [],
};

type AccountStoreActions = Pick<
  AccountStoreState,
  | 'startAuthenticating'
  | 'startAccountAuthenticating'
  | 'setDeviceCode'
  | 'setAuthenticated'
  | 'setPermissionAuthIssue'
  | 'setAuthRequired'
  | 'clearAuthIssue'
  | 'clearValidatedAccountAuthIssue'
  | 'setAuthLoaded'
  | 'setAuthStartupError'
  | 'setAuthError'
  | 'interruptAuthFlow'
  | 'setAccountAuthRefreshed'
  | 'openReauthDialog'
  | 'setViewerVerifiedEmails'
  | 'clearAuthFlow'
  | 'reset'
  | 'setAccounts'
  | 'applyAccountsPayload'
>;

function createInitialState(): AccountStoreState {
  const persisted = readPersistedAuth();
  return {
    ...INITIAL_ACCOUNT_STATE,
    persistedAccountId: persisted?.accountId ?? null,
    startAuthenticating: () =>
      accountStore.setState({
        isAuthenticating: true,
        hasAuthStartupError: false,
        authError: null,
        userCode: null,
        verificationUri: null,
        loginExpiresAt: null,
        isReauthDialogOpen: true,
        reauthDialogIssue: null,
        lastReauthorizedAccountId: null,
        lastReauthorizedRequestId: null,
        authenticatingAccountId: null,
        authenticatingRequestId: null,
      }),
    startAccountAuthenticating: (accountId, requestId) =>
      accountStore.setState((state) => {
        const source = state.isReauthDialogOpen ? state.reauthDialogIssue ?? latestIssue(state) : null;
        const keepDialog = !source || source.accountId === accountId;
        return {
          isAuthenticating: true,
          hasAuthStartupError: false,
          authError: null,
          userCode: null,
          verificationUri: null,
          loginExpiresAt: null,
          lastReauthorizedAccountId: null,
          lastReauthorizedRequestId: null,
          authenticatingAccountId: accountId ?? null,
          authenticatingRequestId: requestId ?? null,
          isReauthDialogOpen: keepDialog ? state.isReauthDialogOpen : false,
          reauthDialogIssue: keepDialog ? source : null,
        };
      }),
    setDeviceCode: (userCode, verificationUri, expiresAt) =>
      accountStore.setState((state) =>
        state.isAuthenticating
          ? {
              userCode,
              verificationUri,
              loginExpiresAt: expiresAt ?? null,
              authError: null,
              lastReauthorizedAccountId: null,
              lastReauthorizedRequestId: null,
            }
          : {},
      ),
    setAuthenticated: (user, metadata) =>
      accountStore.setState((state) => {
        const reauthDialogAccount = state.reauthDialogIssue;
        const pendingAuth =
          !(reauthDialogAccount !== null && reauthDialogAccount.accountId == null) &&
          (state.authenticatingAccountId !== null || state.authenticatingRequestId !== null);
        const keepDialog =
          reauthDialogAccount?.accountId != null &&
          (state.isAuthenticating || state.authError !== null || reauthDialogAccount.accountId !== state.defaultAccountId);
        return {
          isAuthenticated: true,
          isAuthenticating: pendingAuth ? state.isAuthenticating : false,
          isLoadingAuth: false,
          hasAuthStartupError: false,
          authError: keepDialog || pendingAuth ? state.authError : null,
          authIssue: null,
          isReauthDialogOpen: keepDialog ? state.isReauthDialogOpen : false,
          reauthDialogIssue: keepDialog ? state.reauthDialogIssue : null,
          userCode: pendingAuth ? state.userCode : null,
          verificationUri: pendingAuth ? state.verificationUri : null,
          loginExpiresAt: pendingAuth ? state.loginExpiresAt : null,
          hasCopilotAccess: metadata?.hasCopilotAccess ?? null,
          copilotPlan: metadata?.copilotPlan ?? null,
          canUpgradePlan: metadata?.canUpgradePlan ?? null,
          accessTypeSku: metadata?.accessTypeSku ?? null,
          copilotTrackingId: metadata?.copilotTrackingId ?? null,
          tokenBasedBilling: metadata?.tokenBasedBilling ?? null,
          copilotApp: metadata?.copilotApp ?? null,
          copilotAppPolicyByAccountId: metadata?.accountId
            ? {
                ...state.copilotAppPolicyByAccountId,
                [metadata.accountId]: {
                  copilotApp: metadata.copilotApp ?? null,
                  copilotPlan: metadata.copilotPlan ?? null,
                  accessTypeSku: metadata.accessTypeSku ?? null,
                },
              }
            : state.copilotAppPolicyByAccountId,
          isStaff: metadata?.isStaff ?? null,
          githubStaffByAccountId: metadata?.accountId
            ? { ...state.githubStaffByAccountId, [metadata.accountId]: metadata.isGithubStaff === true }
            : state.githubStaffByAccountId,
          quotaHasQuota: metadata?.quotaHasQuota ?? null,
          quotaOverageEntitlement: metadata?.quotaOverageEntitlement ?? null,
          quotaOverageCount: metadata?.quotaOverageCount ?? null,
          copilotQuotaByAccountId: metadata?.accountId
            ? {
                ...state.copilotQuotaByAccountId,
                [metadata.accountId]: {
                  canUpgradePlan: metadata.canUpgradePlan ?? null,
                  quotaHasQuota: metadata.quotaHasQuota ?? null,
                  quotaOverageEntitlement: metadata.quotaOverageEntitlement ?? null,
                  quotaOverageCount: metadata.quotaOverageCount ?? null,
                },
              }
            : state.copilotQuotaByAccountId,
          copilotMetadataLoading: false,
          lastReauthorizedAccountId: state.authenticatingAccountId === null ? null : state.lastReauthorizedAccountId,
          lastReauthorizedRequestId: state.authenticatingAccountId === null ? null : state.lastReauthorizedRequestId,
          authenticatingAccountId: pendingAuth ? state.authenticatingAccountId : null,
          authenticatingRequestId: pendingAuth ? state.authenticatingRequestId : null,
          user: user ?? githubUserFromAccounts(state.accounts, state.persistedAccountId),
        };
      }),
    setPermissionAuthIssue: (issue) =>
      accountStore.setState((state) => {
        if (
          issue.reason !== 'github_insufficient_scopes' ||
          !issue.accountId ||
          !state.accounts.some((account) => account.id === issue.accountId && supportsGenericAuthRecovery(account)) ||
          state.permissionAuthIssues.some((existing) => existing.accountId === issue.accountId)
        ) {
          return {};
        }
        const shouldOpen =
          state.isAuthenticated &&
          !state.isAuthenticating &&
          !state.isReauthDialogOpen &&
          !state.authIssue &&
          Object.keys(state.accountAuthIssues).length === 0 &&
          !state.permissionPromptConsumed;
        return {
          permissionAuthIssues: [...state.permissionAuthIssues, issue],
          permissionPromptConsumed: true,
          isReauthDialogOpen: state.isReauthDialogOpen || shouldOpen,
          reauthDialogIssue: shouldOpen ? issue : state.reauthDialogIssue,
        };
      }),
    setAuthRequired: (issue) =>
      accountStore.setState((state) => {
        if (isAuthIssueForOtherAccount(issue, state.defaultAccountId)) {
          return { accountAuthIssues: { ...removeIssuesFor(state.accountAuthIssues, [issue.accountId!]), [issue.accountId!]: issue } };
        }
        return {
          isAuthenticated: false,
          isAuthenticating: state.isAuthenticating,
          isLoadingAuth: false,
          hasAuthStartupError: false,
          authError: state.reauthDialogIssue ? state.authError : null,
          authIssue: issue,
          userCode: state.isAuthenticating ? state.userCode : null,
          verificationUri: state.isAuthenticating ? state.verificationUri : null,
          isReauthDialogOpen: state.isReauthDialogOpen,
          lastReauthorizedAccountId: state.isAuthenticating ? state.lastReauthorizedAccountId : null,
          lastReauthorizedRequestId: state.isAuthenticating ? state.lastReauthorizedRequestId : null,
        };
      }),
    clearAuthIssue: () =>
      accountStore.setState((state) => {
        const keepIssue = isAuthIssueForOtherAccount(state.authIssue, state.defaultAccountId);
        const closeDialog =
          state.isReauthDialogOpen &&
          !state.isAuthenticating &&
          state.reauthDialogIssue?.reason !== 'github_insufficient_scopes' &&
          state.authIssue !== null &&
          (state.reauthDialogIssue?.accountId ?? state.defaultAccountId) === (state.authIssue.accountId ?? state.defaultAccountId);
        const resetFlow = closeDialog || (state.authenticatingAccountId === null && state.authenticatingRequestId === null && !state.isReauthDialogOpen);
        return {
          isAuthenticated: true,
          authIssue: null,
          ...(keepIssue ? { user: githubUserFromAccounts(state.accounts, state.persistedAccountId), viewerVerifiedEmails: [] } : {}),
          isReauthDialogOpen: !closeDialog && state.isReauthDialogOpen,
          reauthDialogIssue: closeDialog ? null : state.reauthDialogIssue,
          ...(resetFlow
            ? {
                isAuthenticating: false,
                authError: null,
                userCode: null,
                verificationUri: null,
                lastReauthorizedAccountId: null,
                lastReauthorizedRequestId: null,
                authenticatingAccountId: null,
                authenticatingRequestId: null,
              }
            : {}),
        };
      }),
    clearValidatedAccountAuthIssue: (accountIds) =>
      accountStore.setState((state) => {
        const issue = state.reauthDialogIssue ?? currentAuthIssue(state);
        const clearDialog =
          state.isReauthDialogOpen &&
          !state.isAuthenticating &&
          issue?.reason === 'github_account_token_unavailable' &&
          issue.accountId != null &&
          accountIds.includes(issue.accountId);
        return {
          accountAuthIssues: removeIssuesFor(state.accountAuthIssues, accountIds),
          isReauthDialogOpen: !clearDialog && state.isReauthDialogOpen,
          reauthDialogIssue: clearDialog ? null : state.reauthDialogIssue,
          ...(clearDialog
            ? {
                authError: null,
                userCode: null,
                verificationUri: null,
                lastReauthorizedAccountId: null,
                lastReauthorizedRequestId: null,
                authenticatingAccountId: null,
                authenticatingRequestId: null,
              }
            : {}),
        };
      }),
    setAuthLoaded: () => accountStore.setState({ isLoadingAuth: false, accountsLoaded: true }),
    setAuthStartupError: () =>
      accountStore.setState((state) => (state.isLoadingAuth ? { isLoadingAuth: false, hasAuthStartupError: true } : {})),
    setAuthError: (message) =>
      accountStore.setState({
        isAuthenticating: false,
        authError: message,
        userCode: null,
        verificationUri: null,
        loginExpiresAt: null,
        lastReauthorizedAccountId: null,
        lastReauthorizedRequestId: null,
        authenticatingAccountId: null,
      }),
    interruptAuthFlow: () =>
      accountStore.setState((state) =>
        state.isAuthenticating
          ? {
              isAuthenticating: false,
              authError: 'Authorization was interrupted by a lost connection. Reconnect, then authorize again.',
              userCode: null,
              verificationUri: null,
              loginExpiresAt: null,
              lastReauthorizedAccountId: null,
              lastReauthorizedRequestId: null,
            }
          : {},
      ),
    setAccountAuthRefreshed: (accountId, requestId, force = false) =>
      accountStore.setState((state) => {
        const clearedAuthIssue = state.authIssue !== null && (state.authIssue.accountId ?? state.defaultAccountId) === accountId;
        const matchesAuth =
          state.authenticatingAccountId === accountId && (force || state.authenticatingRequestId === (requestId ?? null));
        const isCurrentAuth = state.isAuthenticating && state.authenticatingAccountId === accountId;
        const reauthSource = state.reauthDialogIssue ?? latestIssue(state);
        const reauthTarget = reauthSource?.accountId ?? state.defaultAccountId;
        const clearDialog = reauthTarget === accountId && (!isCurrentAuth || matchesAuth);
        return {
          accountAuthorizationGenerations: {
            ...state.accountAuthorizationGenerations,
            [accountId]: (state.accountAuthorizationGenerations[accountId] ?? 0) + 1,
          },
          isAuthenticated: clearedAuthIssue ? true : state.isAuthenticated,
          isAuthenticating: !matchesAuth && state.isAuthenticating,
          authError: matchesAuth ? null : state.authError,
          authIssue: clearedAuthIssue ? null : state.authIssue,
          accountAuthIssues: removeIssuesFor(state.accountAuthIssues, [accountId]),
          permissionAuthIssues: state.permissionAuthIssues.filter((issue) => issue.accountId !== accountId),
          isReauthDialogOpen: !clearDialog && state.isReauthDialogOpen,
          reauthDialogIssue: clearDialog ? null : state.reauthDialogIssue,
          userCode: matchesAuth ? null : state.userCode,
          verificationUri: matchesAuth ? null : state.verificationUri,
          loginExpiresAt: matchesAuth ? null : state.loginExpiresAt,
          lastReauthorizedAccountId: matchesAuth ? accountId : state.lastReauthorizedAccountId,
          lastReauthorizedRequestId: matchesAuth ? state.authenticatingRequestId : state.lastReauthorizedRequestId,
          authenticatingAccountId: matchesAuth ? null : state.authenticatingAccountId,
          authenticatingRequestId: matchesAuth ? null : state.authenticatingRequestId,
        };
      }),
    openReauthDialog: () =>
      accountStore.setState((state) => ({
        isReauthDialogOpen: true,
        reauthDialogIssue: state.isReauthDialogOpen ? state.reauthDialogIssue : latestIssue(state),
      })),
    setViewerVerifiedEmails: (emails) => accountStore.setState({ viewerVerifiedEmails: emails ?? [] }),
    clearAuthFlow: () =>
      accountStore.setState({
        isAuthenticating: false,
        authError: null,
        userCode: null,
        verificationUri: null,
        loginExpiresAt: null,
        isReauthDialogOpen: false,
        reauthDialogIssue: null,
        lastReauthorizedAccountId: null,
        lastReauthorizedRequestId: null,
        authenticatingAccountId: null,
        authenticatingRequestId: null,
      }),
    reset: () => {
      clearPersistedAuth();
      accountStore.setState({ ...INITIAL_ACCOUNT_STATE, isLoadingAuth: false });
    },
    setAccounts: (accounts, gistSharingUnavailableReason = null) =>
      accountStore.setState((state) => {
        const preferredAccount = state.persistedAccountId
          ? accounts.find((account) => account.id === state.persistedAccountId)
          : undefined;
        const defaultAccount = pickDefaultGitHubAccount(accounts);
        const persistedAccount = defaultAccount ?? preferredAccount ?? null;
        if (persistedAccount) {
          writePersistedAuth(persistedAccount);
        } else if (accounts.length === 0) {
          clearPersistedAuth();
        }
        const user = githubUserFromAccounts(accounts, state.persistedAccountId);
        const ids = new Set(accounts.map((account) => account.id));
        const reauthAccountId = state.reauthDialogIssue?.accountId ?? latestReauthSource(state)?.accountId;
        const dropDialog = reauthAccountId != null && !ids.has(reauthAccountId);
        const keptPolicies = Object.entries(state.copilotAppPolicyByAccountId).filter(([id]) => ids.has(id));
        const keptStaff = Object.entries(state.githubStaffByAccountId).filter(([id]) => ids.has(id));
        const keptQuotas = Object.entries(state.copilotQuotaByAccountId).filter(([id]) => ids.has(id));
        const removedAuth = state.authenticatingAccountId !== null && !ids.has(state.authenticatingAccountId);
        return {
          accounts,
          accountsLoaded: true,
          gistSharingUnavailableReason,
          defaultAccountId: defaultAccount?.id ?? preferredAccount?.id ?? null,
          persistedAccountId: persistedAccount?.id ?? null,
          copilotAppPolicyByAccountId:
            keptPolicies.length !== Object.keys(state.copilotAppPolicyByAccountId).length
              ? Object.fromEntries(keptPolicies)
              : state.copilotAppPolicyByAccountId,
          githubStaffByAccountId:
            keptStaff.length !== Object.keys(state.githubStaffByAccountId).length
              ? Object.fromEntries(keptStaff)
              : state.githubStaffByAccountId,
          copilotQuotaByAccountId:
            keptQuotas.length !== Object.keys(state.copilotQuotaByAccountId).length
              ? Object.fromEntries(keptQuotas)
              : state.copilotQuotaByAccountId,
          accountAuthIssues: removeIssuesFor(
            state.accountAuthIssues,
            Object.keys(state.accountAuthIssues).filter((id) => !ids.has(id)),
          ),
          permissionAuthIssues: state.permissionAuthIssues.filter((issue) => ids.has(issue.accountId ?? '')),
          isReauthDialogOpen: !dropDialog && state.isReauthDialogOpen,
          reauthDialogIssue: dropDialog ? null : state.reauthDialogIssue,
          ...(removedAuth
            ? {
                isAuthenticating: false,
                authenticatingAccountId: null,
                authError: null,
                userCode: null,
                verificationUri: null,
                loginExpiresAt: null,
              }
            : {}),
          ...(state.isAuthenticated && user ? { user } : {}),
        };
      }),
    applyAccountsPayload: (accounts, gistSharingUnavailableReason = null) => {
      accountStore.getState().setAccounts(accounts, gistSharingUnavailableReason);
      const state = accountStore.getState();
      const defaultAccount = pickDefaultGitHubAccount(state.accounts);
      if (defaultAccount) {
        if (!state.isAuthenticated || state.authIssue || !state.user) {
          accountStore.getState().setAuthenticated(undefined, {
            accountId: defaultAccount.id,
            hasCopilotAccess: defaultAccount.copilotAccess ?? true,
          });
        }
      } else {
        accountStore.setState({
          isAuthenticated: false,
          isLoadingAuth: false,
          user: null,
          authIssue: state.authIssue ?? { reason: 'missing_token' },
        });
      }
    },
  };
}

function deriveAuthFlags(
  state: AccountStoreState,
): Pick<AccountStoreState, 'activeAccount' | 'isAuthenticated' | 'authRequired'> {
  const activeAccount =
    state.accounts.find((account) => account.id === state.defaultAccountId) ??
    (state.user ? state.accounts.find((account) => account.login === state.user?.login) : undefined) ??
    state.accounts[0] ??
    null;
  const isAuthenticated = Boolean(state.user || activeAccount) && state.authIssue === null;
  return { activeAccount, isAuthenticated, authRequired: state.accountsLoaded && !isAuthenticated };
}

function dispatchAuthStateChanged(state: AccountStoreState): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  if (typeof CustomEvent !== 'function') return;
  const detail: AuthStateSnapshot = {
    isAuthenticated: state.isAuthenticated,
    accountsLoaded: state.accountsLoaded,
    authRequired: state.authRequired,
    activeAccount: state.activeAccount,
    user: state.user,
  };
  window.dispatchEvent(new CustomEvent(AUTH_STATE_CHANGED_EVENT, { detail }));
}

export const accountStore = createStore<AccountStoreState>(createInitialState());

const setAccountState = accountStore.setState.bind(accountStore);

accountStore.setState = (patch) => {
  const previous = accountStore.getState();
  setAccountState(patch);
  setAccountState(deriveAuthFlags(accountStore.getState()));
  const next = accountStore.getState();
  if (
    previous.isAuthenticated !== next.isAuthenticated ||
    previous.accountsLoaded !== next.accountsLoaded ||
    previous.authRequired !== next.authRequired
  ) {
    dispatchAuthStateChanged(next);
  }
};

export function useAccountStore<T>(selector: (state: AccountStoreState) => T): T {
  return useStore(accountStore, selector);
}

export function selectAuthState(state: AccountStoreState = accountStore.getState()): AuthStateSnapshot {
  return {
    isAuthenticated: state.isAuthenticated,
    accountsLoaded: state.accountsLoaded,
    authRequired: state.authRequired,
    activeAccount: state.activeAccount,
    user: state.user,
  };
}

export async function requestAccountsList(): Promise<AccountsListPayload> {
  const payload = await wsInvoke<AccountsListPayload>(ACCOUNT_COMMANDS.listAccounts, {}, { queueIfDisconnected: true });
  accountStore.getState().applyAccountsPayload(payload.accounts ?? [], payload.gist_sharing_unavailable_reason ?? null);
  return payload;
}

let socketRefreshInFlight = false;

onSocketStatus((status) => {
  if (status !== 'open' || socketRefreshInFlight) return;
  socketRefreshInFlight = true;
  void requestAccountsList()
    .catch(() => {})
    .finally(() => {
      socketRefreshInFlight = false;
    });
});

export async function requestAccountLogin(kind: string, host?: string): Promise<StartLoginPayload> {
  const payload = await wsInvoke<StartLoginPayload>(
    ACCOUNT_COMMANDS.startLogin,
    host ? { kind, host } : { kind },
    { queueIfDisconnected: false },
  );
  if (payload && typeof payload.userCode === 'string' && typeof payload.verificationUri === 'string') {
    const expiresAt = typeof payload.expiresIn === 'number' ? Date.now() + payload.expiresIn * 1000 : null;
    accountStore.getState().setDeviceCode(payload.userCode, payload.verificationUri, expiresAt);
  }
  return payload;
}

export async function requestSignInWithToken(host: string | undefined, token: string): Promise<SignInPayload> {
  const payload = await wsInvoke<SignInPayload>(
    ACCOUNT_COMMANDS.signIn,
    { host: host && host.trim().length > 0 ? host.trim() : 'github.com', token },
    { queueIfDisconnected: false },
  );
  accountStore.getState().applyAccountsPayload(payload.accounts ?? [], payload.gist_sharing_unavailable_reason ?? null);
  return payload;
}

export function requestPollLogin(deviceCode?: string, host?: string): Promise<PollLoginPayload> {
  const params: Record<string, unknown> = {};
  if (deviceCode) params.device_code = deviceCode;
  if (host) params.host = host;
  return wsInvoke<PollLoginPayload>(ACCOUNT_COMMANDS.pollLogin, params, { queueIfDisconnected: false });
}

export function requestCancelLogin(): Promise<{ cancelled: boolean }> {
  return wsInvoke<{ cancelled: boolean }>(ACCOUNT_COMMANDS.cancelGithubAuth, {}, { queueIfDisconnected: false });
}

export function requestRemoveAccount(accountId: string): Promise<{ removed: boolean }> {
  return wsInvoke<{ removed: boolean }>(ACCOUNT_COMMANDS.removeAccount, { account_id: accountId }, { queueIfDisconnected: false });
}

export function requestSetDefaultAccount(accountId: string): Promise<AccountsListPayload> {
  return wsInvoke<AccountsListPayload>(ACCOUNT_COMMANDS.setDefaultGithubAccount, { account_id: accountId }, { queueIfDisconnected: false });
}

export function requestRefreshAccountAuth(accountId: string, requestId: string): Promise<RefreshAccountAuthPayload> {
  return wsInvoke<RefreshAccountAuthPayload>(
    ACCOUNT_COMMANDS.refreshAccountAuth,
    { account_id: accountId, request_id: requestId },
    { queueIfDisconnected: false },
  );
}

export async function requestLogoutGithub(): Promise<{ ok: boolean }> {
  const result = await wsInvoke<{ ok: boolean }>(ACCOUNT_COMMANDS.logoutGithub, {}, { queueIfDisconnected: false });
  accountStore.getState().reset();
  return result;
}

export function signOutAll(): Promise<{ ok: boolean }> {
  return requestLogoutGithub();
}

export function requestGithubOAuthStart(host?: string): Promise<GithubOAuthStartPayload> {
  return wsInvoke<GithubOAuthStartPayload>(
    ACCOUNT_COMMANDS.githubOAuthStart,
    host ? { host } : {},
    { timeoutMs: 15000, queueIfDisconnected: false },
  );
}

export function requestGithubOAuthStatus(): Promise<GithubOAuthStatusPayload> {
  return wsInvoke<GithubOAuthStatusPayload>(ACCOUNT_COMMANDS.githubOAuthStatus, {}, { timeoutMs: 5000, queueIfDisconnected: false });
}

export function bindAccountEvents(): () => void {
  return onServerEvent((event) => {
    const state = accountStore.getState();
    switch (event.type) {
      case ACCOUNT_EVENTS.accountsList:
      case ACCOUNT_EVENTS.accountsChanged: {
        const accounts = Array.isArray(event.accounts) ? (event.accounts as Account[]) : [];
        const reason = typeof event.gist_sharing_unavailable_reason === 'string' ? event.gist_sharing_unavailable_reason : null;
        state.applyAccountsPayload(accounts, reason);
        break;
      }
      case ACCOUNT_EVENTS.loginProgress: {
        if (typeof event.user_code === 'string' && typeof event.verification_uri === 'string') {
          const expiresIn = typeof event.expires_in === 'number' ? event.expires_in : undefined;
          state.setDeviceCode(event.user_code, event.verification_uri, expiresIn !== undefined ? Date.now() + expiresIn * 1000 : null);
        }
        break;
      }
      case ACCOUNT_EVENTS.loginSucceeded: {
        const accountId = typeof event.account_id === 'string' ? event.account_id : '';
        if (accountId) state.setAccountAuthRefreshed(accountId, undefined, true);
        void requestAccountsList().catch(() => {});
        break;
      }
      case ACCOUNT_EVENTS.loginFailed: {
        const message = typeof event.message === 'string' ? event.message : 'Authorization failed';
        state.setAuthError(message);
        break;
      }
      case ACCOUNT_EVENTS.authRefreshed: {
        if (typeof event.account_id === 'string') {
          state.setAccountAuthRefreshed(event.account_id, typeof event.request_id === 'string' ? event.request_id : null);
        }
        break;
      }
      case ACCOUNT_EVENTS.logoutSuccess: {
        state.reset();
        break;
      }
      case ACCOUNT_EVENTS.removalFailed: {
        if (typeof event.account_id === 'string' && typeof event.message === 'string') {
          state.setAuthError(event.message);
        }
        break;
      }
      case ACCOUNT_EVENTS.profileUpdated: {
        const updated = event.account as Account | undefined;
        if (updated && state.accounts.some((account) => account.id === updated.id)) {
          state.setAccounts(
            state.accounts.map((account) =>
              account.id === updated.id
                ? { ...account, login: updated.login, name: updated.name, avatarUrl: updated.avatarUrl, secondaryLabel: updated.secondaryLabel }
                : account,
            ),
            state.gistSharingUnavailableReason ?? null,
          );
        }
        break;
      }
      default:
        break;
    }
  });
}

import {
  DEVICE_CODE_POLL_INTERVAL_SECONDS,
  buildDeviceVerificationUri,
  type Account,
  type AccountAddParams,
  type AccountAddResult,
  type AccountListResult,
  type AccountProvider,
  type AccountRemoveResult,
  type AccountSetDefaultResult,
  type AccountSignInMethod,
  type AccountSignInResult,
  type AccountSignInParams,
  type AccountSwitchResult,
} from '@shared/domain/accounts';
import { createStore, useStore } from '@/lib/store';
import { invoke, rpcErrorMessage, subscribe } from '@/lib/transport';

export type SignInPhase = 'requesting' | 'awaiting-authorization' | 'authorizing' | 'succeeded' | 'failed' | 'expired';

export interface SignInFlow {
  requestId: string | null;
  host: string;
  method: AccountSignInMethod;
  provider: AccountProvider;
  userCode: string;
  deviceCode: string;
  verificationUri: string;
  expiresAt: number;
  intervalSeconds: number;
  phase: SignInPhase;
  error: string | null;
  account: Account | null;
}

export interface AccountState {
  accounts: Account[];
  activeAccountId: string | null;
  defaultAccountId: string | null;
  loaded: boolean;
  loading: boolean;
  error: string | null;
  switching: boolean;
  signIn: SignInFlow | null;
}

const initialState: AccountState = {
  accounts: [],
  activeAccountId: null,
  defaultAccountId: null,
  loaded: false,
  loading: false,
  error: null,
  switching: false,
  signIn: null,
};

const store = createStore<AccountState>(initialState);

export const accountStore = store;

export function useAccountStore<U>(selector: (state: AccountState) => U): U {
  return useStore(store, selector);
}

function isAccountListResult(value: unknown): value is AccountListResult {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<AccountListResult>;
  return Array.isArray(candidate.accounts);
}

function applyAccountSnapshot(snapshot: AccountListResult): void {
  store.setState({
    accounts: snapshot.accounts,
    activeAccountId: snapshot.activeAccountId,
    defaultAccountId: snapshot.defaultAccountId,
    loaded: true,
  });
}

function errorMessage(err: unknown): string {
  return rpcErrorMessage(err);
}

let eventSubscription: (() => void) | null = null;

function ensureAccountEvents(): void {
  if (eventSubscription) return;
  eventSubscription = subscribe('accounts.changed', (payload) => {
    if (isAccountListResult(payload)) applyAccountSnapshot(payload);
  });
}

ensureAccountEvents();

function createSignInFlow(params: AccountSignInParams): SignInFlow {
  return {
    requestId: null,
    host: params.host ?? 'github.com',
    method: params.method ?? 'device-code',
    provider: 'github',
    userCode: '',
    deviceCode: '',
    verificationUri: buildDeviceVerificationUri(params.host ?? 'github.com'),
    expiresAt: 0,
    intervalSeconds: DEVICE_CODE_POLL_INTERVAL_SECONDS,
    phase: 'requesting',
    error: null,
    account: null,
  };
}

export async function loadAccounts(): Promise<void> {
  ensureAccountEvents();
  store.setState({ loading: true, error: null });
  try {
    const result = await invoke<AccountListResult>('accounts.list');
    applyAccountSnapshot(result);
    store.setState({ loading: false });
  } catch (err) {
    store.setState({ loading: false, error: errorMessage(err) });
  }
}

export async function addAccount(params: AccountAddParams): Promise<Account | null> {
  store.setState({ error: null });
  try {
    const result = await invoke<AccountAddResult>('accounts.add', params);
    applyAccountSnapshot(result);
    return result.account;
  } catch (err) {
    store.setState({ error: errorMessage(err) });
    return null;
  }
}

export async function removeAccount(id: string): Promise<boolean> {
  store.setState({ error: null });
  try {
    const result = await invoke<AccountRemoveResult>('accounts.remove', { id });
    applyAccountSnapshot(result);
    return true;
  } catch (err) {
    store.setState({ error: errorMessage(err) });
    return false;
  }
}

export async function switchAccount(id: string): Promise<boolean> {
  store.setState({ switching: true, error: null });
  try {
    const result = await invoke<AccountSwitchResult>('accounts.switch', { id });
    applyAccountSnapshot(result);
    store.setState({ switching: false });
    return true;
  } catch (err) {
    store.setState({ switching: false, error: errorMessage(err) });
    return false;
  }
}

export async function setDefaultAccount(id: string): Promise<boolean> {
  store.setState({ error: null });
  try {
    const result = await invoke<AccountSetDefaultResult>('accounts.setDefault', { id });
    applyAccountSnapshot(result);
    return true;
  } catch (err) {
    store.setState({ error: errorMessage(err) });
    return false;
  }
}

export async function startSignIn(params: AccountSignInParams): Promise<AccountSignInResult | null> {
  const flow = createSignInFlow(params);
  store.setState({ signIn: flow, error: null });
  try {
    const result = await invoke<AccountSignInResult>('accounts.signIn', {
      host: params.host,
      method: params.method,
      login: params.login,
    });
    store.setState({
      signIn: {
        requestId: result.requestId,
        host: result.host,
        method: result.method,
        provider: result.provider,
        userCode: result.userCode,
        deviceCode: result.deviceCode,
        verificationUri: result.verificationUri,
        expiresAt: Date.now() + result.expiresInSeconds * 1000,
        intervalSeconds: result.intervalSeconds,
        phase: 'awaiting-authorization',
        error: null,
        account: result.account,
      },
    });
    applyAccountSnapshot(result);
    return result;
  } catch (err) {
    const message = errorMessage(err);
    store.setState((state) => {
      const base = state.signIn ?? createSignInFlow(params);
      return { signIn: { ...base, phase: 'failed', error: message } };
    });
    return null;
  }
}

export function markSignInAuthorizing(): void {
  const flow = store.getState().signIn;
  if (!flow || flow.phase !== 'awaiting-authorization') return;
  store.setState({ signIn: { ...flow, phase: 'authorizing', error: null } });
}

export function completeSignIn(): void {
  const flow = store.getState().signIn;
  if (!flow || flow.phase === 'failed' || flow.phase === 'expired' || flow.phase === 'succeeded') return;
  store.setState({ signIn: { ...flow, phase: 'succeeded', error: null } });
}

export function markSignInExpired(): void {
  const flow = store.getState().signIn;
  if (!flow || flow.phase !== 'awaiting-authorization') return;
  store.setState({ signIn: { ...flow, phase: 'expired', error: 'Your sign-in code expired. Get a new code to keep going.' } });
}

export function failSignIn(message: string): void {
  const flow = store.getState().signIn;
  if (!flow) return;
  store.setState({ signIn: { ...flow, phase: 'failed', error: message } });
}

export function resetSignIn(): void {
  store.setState({ signIn: null });
}

export function retrySignIn(): Promise<AccountSignInResult | null> {
  const flow = store.getState().signIn;
  if (!flow) return Promise.resolve(null);
  return startSignIn({ host: flow.host, method: flow.method, login: flow.account?.login });
}

export function clearAccountError(): void {
  store.setState({ error: null });
}

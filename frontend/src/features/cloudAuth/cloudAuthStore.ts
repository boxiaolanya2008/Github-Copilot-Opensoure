import { createStore } from '@/lib/store';
import { wsInvoke } from '@/protocol/client';
import { openExternalUrl } from '@/lib/native';
import {
  CLOUD_COMMANDS,
  type CloudAuthCompleteResult,
  type CloudAuthStartResult,
  type CloudUser,
} from '@shared/domain/cloud';
import { extractCloudAuthTicket, parseCloudAuthCallback, type CloudAuthCallback } from './deepLink';

export type CloudAuthPhase = 'idle' | 'starting' | 'waiting' | 'completing' | 'signed_in' | 'error';

export interface CloudAuthState {
  phase: CloudAuthPhase;
  authUrl: string | null;
  pendingState: string | null;
  ticket: string | null;
  user: CloudUser | null;
  error: string | null;
}

export type CloudAuthStartResponse = CloudAuthStartResult;
export type CloudAuthCompleteResponse = CloudAuthCompleteResult;

const INITIAL_STATE: CloudAuthState = {
  phase: 'idle',
  authUrl: null,
  pendingState: null,
  ticket: null,
  user: null,
  error: null,
};

export const cloudAuthStore = createStore<CloudAuthState>(INITIAL_STATE, 'CloudAuthStore');

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return 'Cloud sign-in failed. Please try again.';
}

function resolveAuthUrl(response: CloudAuthStartResponse | string | null | undefined): string | null {
  if (typeof response === 'string') return response;
  if (!response || typeof response !== 'object') return null;
  return typeof response.authUrl === 'string' && response.authUrl ? response.authUrl : null;
}

function resolvePendingState(response: CloudAuthStartResponse | string | null | undefined): string | null {
  if (!response || typeof response !== 'object') return null;
  return typeof response.state === 'string' && response.state ? response.state : null;
}

export async function startBrowserCloudAuth(): Promise<string | null> {
  cloudAuthStore.setState({ phase: 'starting', error: null, ticket: null, pendingState: null });
  try {
    const response = await wsInvoke<CloudAuthStartResponse>(
      CLOUD_COMMANDS.authStart,
      {},
      { queueIfDisconnected: false },
    );
    const authUrl = resolveAuthUrl(response);
    if (!authUrl) throw new Error('The backend did not return a cloud sign-in URL.');
    cloudAuthStore.setState({ phase: 'waiting', authUrl, pendingState: resolvePendingState(response), error: null });
    const openedAlready = response && typeof response === 'object' && response.opened !== false;
    if (!openedAlready) {
      try {
        await openExternalUrl(authUrl);
      } catch {
        // The URL stays visible so the user can open it manually.
      }
    }
    return authUrl;
  } catch (error) {
    cloudAuthStore.setState({ phase: 'error', error: errorMessage(error) });
    return null;
  }
}

export async function completeBrowserCloudAuth(
  ticketInput: string,
  stateOverride?: string | null,
): Promise<CloudAuthCompleteResponse | null> {
  const trimmed = ticketInput.trim();
  const callback = parseCloudAuthCallback(trimmed);
  const ticket = callback?.ticket ?? extractCloudAuthTicket(trimmed);
  if (!ticket) {
    cloudAuthStore.setState({
      phase: 'error',
      error: 'Enter the callback URL (myapp://auth/callback?ticket=...) or the ticket from your browser.',
    });
    return null;
  }
  const pendingState = cloudAuthStore.getState().pendingState;
  const providedState = stateOverride ?? callback?.state ?? null;
  if (pendingState && providedState && providedState !== pendingState) {
    cloudAuthStore.setState({
      phase: 'error',
      error: 'The sign-in response did not match this request. Start sign-in again.',
    });
    return null;
  }
  const state = providedState ?? pendingState;
  const params: Record<string, unknown> = { ticket };
  if (state) params.state = state;
  cloudAuthStore.setState({ phase: 'completing', ticket, error: null });
  try {
    const response = await wsInvoke<CloudAuthCompleteResponse>(
      CLOUD_COMMANDS.authComplete,
      params,
      { queueIfDisconnected: false },
    );
    const user = response?.user ?? response?.account ?? null;
    cloudAuthStore.setState({ phase: 'signed_in', ticket, user, error: null, pendingState: null });
    return response;
  } catch (error) {
    cloudAuthStore.setState({ phase: 'error', error: errorMessage(error) });
    return null;
  }
}

export function handleCloudAuthCallback(callback: CloudAuthCallback): Promise<CloudAuthCompleteResponse | null> | null {
  if (!callback.ticket) {
    cloudAuthStore.setState({
      phase: 'error',
      error: 'The callback did not include a ticket. Paste the callback URL from your browser instead.',
    });
    return null;
  }
  const pendingState = cloudAuthStore.getState().pendingState;
  if (pendingState && callback.state && callback.state !== pendingState) return null;
  return completeBrowserCloudAuth(callback.ticket, callback.state);
}

export async function cancelBrowserCloudAuth(): Promise<void> {
  cloudAuthStore.setState(INITIAL_STATE);
  try {
    await wsInvoke(CLOUD_COMMANDS.authCancel, {}, { queueIfDisconnected: false });
  } catch {
    // Cancelling is best-effort; the local state is already reset.
  }
}

export function resetCloudAuthState(): void {
  cloudAuthStore.setState(INITIAL_STATE);
}

export function parsePastedCloudAuthInput(input: string): CloudAuthCallback | null {
  return parseCloudAuthCallback(input.trim());
}

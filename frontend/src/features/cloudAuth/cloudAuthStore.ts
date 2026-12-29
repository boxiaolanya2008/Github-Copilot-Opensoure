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
  ticket: string | null;
  user: CloudUser | null;
  error: string | null;
}

export type CloudAuthStartResponse = CloudAuthStartResult;
export type CloudAuthCompleteResponse = CloudAuthCompleteResult;

const INITIAL_STATE: CloudAuthState = {
  phase: 'idle',
  authUrl: null,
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

export async function startBrowserCloudAuth(): Promise<string | null> {
  cloudAuthStore.setState({ phase: 'starting', error: null, ticket: null });
  try {
    const response = await wsInvoke<CloudAuthStartResponse>(
      CLOUD_COMMANDS.authStart,
      {},
      { queueIfDisconnected: false },
    );
    const authUrl = resolveAuthUrl(response);
    if (!authUrl) throw new Error('The backend did not return a cloud sign-in URL.');
    cloudAuthStore.setState({ phase: 'waiting', authUrl, error: null });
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

export async function completeBrowserCloudAuth(ticketInput: string): Promise<CloudAuthCompleteResponse | null> {
  const ticket = extractCloudAuthTicket(ticketInput);
  if (!ticket) {
    cloudAuthStore.setState({
      phase: 'error',
      error: 'Enter the callback URL (myapp://auth?ticket=...) or the ticket from your browser.',
    });
    return null;
  }
  cloudAuthStore.setState({ phase: 'completing', ticket, error: null });
  try {
    const response = await wsInvoke<CloudAuthCompleteResponse>(
      CLOUD_COMMANDS.authComplete,
      { ticket },
      { queueIfDisconnected: false },
    );
    const user = response?.user ?? response?.account ?? null;
    cloudAuthStore.setState({ phase: 'signed_in', ticket, user, error: null });
    return response;
  } catch (error) {
    cloudAuthStore.setState({ phase: 'error', error: errorMessage(error) });
    return null;
  }
}

export function handleCloudAuthCallback(callback: CloudAuthCallback): Promise<CloudAuthCompleteResponse | null> | null {
  if (callback.ticket) return completeBrowserCloudAuth(callback.ticket);
  cloudAuthStore.setState({
    phase: 'error',
    error: 'The callback did not include a ticket. Paste the callback URL from your browser instead.',
  });
  return null;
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

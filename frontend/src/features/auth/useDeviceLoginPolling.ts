import { useEffect } from 'react';
import { accountStore, requestPollLogin } from '@/stores/accountStore';

const STATUS_CODE_PATTERN = /\((\d{3})[^)]*\)(?::\s*(.+))?$/s;

export function describeDeviceLoginError(message: string, hostLabel: string): string {
  if (/^Device code expired/.test(message)) {
    if (/last network error/i.test(message)) {
      return `Your sign-in code expired while ${hostLabel} couldn't be reached. Check your connection or VPN, then get a new code.`;
    }
    return 'Your sign-in code expired. Get a new code to keep going.';
  }
  if (/^Device code request/.test(message)) {
    const match = STATUS_CODE_PATTERN.exec(message);
    if (!match) {
      return `Couldn't reach ${hostLabel} to start sign-in. Check your connection or VPN, then try again.`;
    }
    const status = Number(match[1]);
    const description = match[2]?.trim();
    if (status >= 500 || status === 408 || status === 429 || /try again/i.test(description ?? '')) {
      return `${hostLabel} couldn't start sign-in right now. Try again in a moment.`;
    }
    if (description) return `${hostLabel} refused sign-in: ${description}`;
    return `${hostLabel} refused sign-in (${status}). Check the address and try again.`;
  }
  if (/^Authorization error:|^Unexpected response from GitHub/.test(message)) {
    return `${hostLabel} didn't finish sign-in. Get a new code and try again.`;
  }
  return message;
}

export function useDeviceLoginPolling(active: boolean, intervalMs = 5000): void {
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const schedule = () => {
      timer = setTimeout(() => {
        void tick();
      }, intervalMs);
    };

    const tick = async () => {
      if (cancelled) return;
      const state = accountStore.getState();
      if (!state.isAuthenticating || !state.userCode) return;
      try {
        const result = await requestPollLogin();
        if (cancelled) return;
        if (result.status === 'expired' || result.status === 'error') {
          accountStore.getState().setAuthError(describeDeviceLoginError(result.message ?? 'GitHub authorization failed.', 'GitHub.com'));
          return;
        }
        if (result.status === 'authorized') return;
      } catch {
        // Transient transport failures are retried until the device code expires.
      }
      if (!cancelled) schedule();
    };

    schedule();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [active, intervalMs]);
}

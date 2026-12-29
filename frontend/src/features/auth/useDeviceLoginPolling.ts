import { useEffect } from 'react';
import { accountStore, requestPollLogin } from '@/stores/accountStore';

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
          accountStore.getState().setAuthError(result.message ?? 'GitHub authorization failed.');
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

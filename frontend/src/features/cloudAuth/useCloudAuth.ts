import { useEffect } from 'react';
import { useStore } from '@/lib/store';
import {
  cancelBrowserCloudAuth,
  cloudAuthStore,
  completeBrowserCloudAuth,
  handleCloudAuthCallback,
  resetCloudAuthState,
  startBrowserCloudAuth,
  type CloudAuthState,
} from './cloudAuthStore';
import { registerCloudAuthDeepLink } from './deepLink';

export interface UseCloudAuthOptions {
  listen?: boolean;
}

export interface UseCloudAuthResult extends CloudAuthState {
  start: typeof startBrowserCloudAuth;
  complete: typeof completeBrowserCloudAuth;
  cancel: typeof cancelBrowserCloudAuth;
  reset: typeof resetCloudAuthState;
}

export function useCloudAuth(options: UseCloudAuthOptions = {}): UseCloudAuthResult {
  const listen = options.listen !== false;
  const state = useStore(cloudAuthStore, (snapshot) => snapshot);

  useEffect(() => {
    if (!listen) return;
    return registerCloudAuthDeepLink({
      onCallback: (callback) => {
        void handleCloudAuthCallback(callback);
      },
    });
  }, [listen]);

  return {
    ...state,
    start: startBrowserCloudAuth,
    complete: completeBrowserCloudAuth,
    cancel: cancelBrowserCloudAuth,
    reset: resetCloudAuthState,
  };
}

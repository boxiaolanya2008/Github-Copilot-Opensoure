import { useEffect, useRef } from 'react';
import { announce } from './announcer';

export interface UseAnnounceOptions {
  assertive?: boolean;
  element?: HTMLElement;
  enabled?: boolean;
  onceKey?: string;
}

export function useAnnounce(message: string, options: UseAnnounceOptions = {}): void {
  const { assertive = false, element, enabled = true, onceKey } = options;
  const lastAnnouncedKey = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!message) {
      lastAnnouncedKey.current = undefined;
      return;
    }
    if (!enabled) return;
    if (onceKey !== undefined && lastAnnouncedKey.current === onceKey) return;
    announce(message, { assertive, element });
    lastAnnouncedKey.current = onceKey;
  }, [message, assertive, element, enabled, onceKey]);
}

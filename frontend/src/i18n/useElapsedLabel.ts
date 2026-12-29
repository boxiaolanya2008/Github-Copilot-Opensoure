import { useSyncExternalStore } from 'react';

let lastTick = Date.now();
let tickTimer: ReturnType<typeof setInterval> | null = null;
const tickListeners = new Set<() => void>();

function publishTick(): void {
  lastTick = Date.now();
  for (const listener of [...tickListeners]) {
    if (tickListeners.has(listener)) listener();
  }
}

function subscribeTick(listener: () => void): () => void {
  tickListeners.add(listener);
  if (!tickTimer) {
    tickTimer = setInterval(publishTick, 1000);
  }
  return () => {
    tickListeners.delete(listener);
    if (tickListeners.size === 0 && tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  };
}

function subscribeNoop(): () => void {
  return () => {};
}

export function getElapsedClock(): number {
  return lastTick;
}

export function useElapsedLabel<T>(selector: (now: number) => T, active = true): T {
  return useSyncExternalStore(
    active ? subscribeTick : subscribeNoop,
    () => selector(lastTick),
    () => selector(lastTick),
  );
}

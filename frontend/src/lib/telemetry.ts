import { useCallback, useEffect, useRef } from 'react';
import { useLocation, useMatches } from 'react-router-dom';
import {
  PAGE_VIEW_REPLACED_PATHNAME_KEY,
  TELEMETRY_COMMANDS,
  TELEMETRY_EVENTS,
  createReplacedPathnameState,
  decorateRoutesWithPageViewTelemetry,
  readPageViewTelemetry,
  readReplacedPathname,
  resolvePageViewTelemetry,
  type PageViewTelemetryHandle,
  type TelemetryEvent,
  type TelemetryEventInput,
  type TelemetryRecentParams,
  type TelemetryTrackResult,
} from '@shared/domain/flags';
import { wsInvoke } from '@/protocol/client';

const LOCAL_BUFFER_LIMIT = 200;
const TRACK_TIMEOUT_MS = 5000;
const localEvents: TelemetryEvent[] = [];
let localSequence = 0;

function normalizeProperties(properties: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!properties) return {};
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (value !== undefined) result[key] = value;
  }
  return result;
}

export function track(input: TelemetryEventInput): TelemetryEvent | null {
  if (!input || typeof input.name !== 'string' || input.name.length === 0) return null;
  const event: TelemetryEvent = {
    id: `local-${Date.now().toString(36)}-${(localSequence += 1)}`,
    name: input.name,
    properties: normalizeProperties(input.properties),
    timestamp: new Date().toISOString(),
  };
  localEvents.push(event);
  if (localEvents.length > LOCAL_BUFFER_LIMIT) localEvents.splice(0, localEvents.length - LOCAL_BUFFER_LIMIT);
  void wsInvoke<TelemetryTrackResult>(
    TELEMETRY_COMMANDS.track,
    { name: event.name, properties: event.properties, timestamp: event.timestamp },
    { queueIfDisconnected: true, timeoutMs: TRACK_TIMEOUT_MS },
  ).catch(() => {});
  return event;
}

export function trackSettingChanged(
  settingKey: string,
  valueState: string,
  extra: Record<string, unknown> = {},
): TelemetryEvent | null {
  return track({
    name: TELEMETRY_EVENTS.settingsChanged,
    properties: { setting_key: settingKey, value_state: valueState, ...extra },
  });
}

export function trackPageView(routePattern: string): TelemetryEvent | null {
  return track({ name: TELEMETRY_EVENTS.pageViewed, properties: { route_pattern: routePattern } });
}

export function getLocalTelemetryEvents(): TelemetryEvent[] {
  return [...localEvents];
}

export function clearLocalTelemetryEvents(): void {
  localEvents.length = 0;
}

export async function loadRecentTelemetry(params: TelemetryRecentParams = {}): Promise<TelemetryEvent[]> {
  const result = await wsInvoke<{ events?: TelemetryEvent[] }>(TELEMETRY_COMMANDS.recent, {
    limit: params.limit ?? 100,
    ...(params.name ? { name: params.name } : {}),
  });
  return Array.isArray(result?.events) ? result.events : [];
}

export {
  PAGE_VIEW_REPLACED_PATHNAME_KEY,
  createReplacedPathnameState,
  decorateRoutesWithPageViewTelemetry,
  readPageViewTelemetry,
  readReplacedPathname,
  resolvePageViewTelemetry,
  type PageViewTelemetryHandle,
};

interface PageViewTrackingOptions {
  enabled?: boolean;
}

export function usePageViewTelemetry(options: PageViewTrackingOptions = {}): () => void {
  const enabled = options.enabled !== false;
  const location = useLocation();
  const matches = useMatches();
  const replacedPathname = readReplacedPathname(location.state);
  const resolvedPathname = replacedPathname ?? location.pathname;
  const telemetry = resolvePageViewTelemetry(matches);
  const routePattern = telemetry?.routePattern ?? null;
  const deferUntilReady = telemetry?.deferUntilReady ?? false;
  const lastTracked = useRef<string | null>(null);
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingCommit = useRef<(() => void) | null>(null);

  const clearPending = useCallback(() => {
    if (pendingTimer.current !== null) {
      clearTimeout(pendingTimer.current);
      pendingTimer.current = null;
    }
    pendingCommit.current = null;
  }, []);

  const commit = useCallback(() => {
    if (!routePattern) return;
    if (lastTracked.current === resolvedPathname) return;
    lastTracked.current = resolvedPathname;
    pendingCommit.current = null;
    trackPageView(routePattern);
  }, [resolvedPathname, routePattern]);

  useEffect(() => {
    clearPending();
    if (!enabled || !routePattern) return undefined;
    if (deferUntilReady) {
      pendingCommit.current = commit;
      return () => clearPending();
    }
    pendingTimer.current = setTimeout(() => {
      pendingTimer.current = null;
      commit();
    }, 0);
    return () => clearPending();
  }, [clearPending, commit, deferUntilReady, enabled, resolvedPathname, routePattern]);

  return useCallback(() => {
    if (!enabled) return;
    if (deferUntilReady) {
      if (pendingCommit.current === commit) {
        clearPending();
        commit();
      }
      return;
    }
    commit();
  }, [clearPending, commit, deferUntilReady, enabled]);
}

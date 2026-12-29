import { createContext, createElement, useContext, useEffect, useRef, type ReactNode } from 'react';
import {
  FEATURE_FLAG_EVENT,
  FEATURE_FLAG_RPC,
  PAGE_VIEW_TELEMETRY_EVENT,
  sanitizeTelemetryProps,
  type TelemetryEventRecord,
  type TelemetryProps,
  type TelemetryRecentParams,
  type TelemetryRecentResult,
  type TelemetryRecordedEvent,
  type TelemetryTrackParams,
  type TelemetryTrackResult,
} from '@shared/domain/flags';
import { invoke, subscribe } from './transport';

export type TelemetryTracker = (event: string, props?: TelemetryProps) => void;

export function track(event: string, props?: TelemetryProps): void {
  const name = event.trim();
  if (!name) return;
  const payload: TelemetryTrackParams = { event: name, props: sanitizeTelemetryProps(props) };
  void invoke<TelemetryTrackResult>(FEATURE_FLAG_RPC.trackTelemetry, payload).catch(() => {
    // Telemetry is best effort: a dropped event must never interrupt the UI.
  });
}

const TelemetryContext = createContext<TelemetryTracker>(track);

export interface TelemetryProviderProps {
  tracker?: TelemetryTracker;
  children: ReactNode;
}

export function TelemetryProvider({ tracker = track, children }: TelemetryProviderProps) {
  return createElement(TelemetryContext.Provider, { value: tracker }, children);
}

export function useTelemetry(): TelemetryTracker {
  return useContext(TelemetryContext);
}

export function usePageViewTelemetry(pageName: string, props?: TelemetryProps): void {
  const tracker = useTelemetry();
  const propsRef = useRef(props);
  propsRef.current = props;
  useEffect(() => {
    if (!pageName) return;
    tracker(PAGE_VIEW_TELEMETRY_EVENT, {
      page: pageName,
      path: typeof window === 'undefined' ? '' : window.location.pathname,
      ...propsRef.current,
    });
  }, [pageName, tracker]);
}

export async function recentTelemetryEvents(limit?: number): Promise<TelemetryEventRecord[]> {
  const params: TelemetryRecentParams = limit === undefined ? {} : { limit };
  const result = await invoke<TelemetryRecentResult>(FEATURE_FLAG_RPC.recentTelemetry, params);
  return result.events;
}

export function onTelemetryEvent(handler: (record: TelemetryEventRecord) => void): () => void {
  return subscribe(FEATURE_FLAG_EVENT.telemetryRecorded, (payload) => {
    const event = (payload as Partial<TelemetryRecordedEvent> | null)?.event;
    if (event && typeof event.name === 'string') handler(event);
  });
}

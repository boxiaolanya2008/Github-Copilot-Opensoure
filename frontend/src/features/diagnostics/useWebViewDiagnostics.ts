import { useCallback, useEffect, useRef, useState } from 'react';
import type { WebViewDiagnosticsSnapshot } from '@shared/domain/diagnostics';

interface FrameLoopMetrics {
  frameSampleCount: number;
  frameGapSum: number;
  lastFrameGapMs: number;
  maxFrameGapMs: number;
  eventLoopSampleCount: number;
  eventLoopLagSum: number;
  lastEventLoopLagMs: number;
  maxEventLoopLagMs: number;
  longEventLoopLagCount: number;
  longFrameCount: number;
  recentLongFrames: Array<{ recordedAt: string; durationMs: number }>;
}

interface LongTaskMetrics {
  supported: boolean;
  count: number;
  maxDurationMs: number;
  totalDurationMs: number;
  error: string | null;
  recent: Array<{ recordedAt: string; name: string; durationMs: number }>;
}

interface ProbeState {
  state: 'idle' | 'running' | 'done' | 'failed';
  error: string | null;
}

interface WebViewMetrics {
  frameLoop: FrameLoopMetrics;
  longTasks: LongTaskMetrics;
  probe: ProbeState;
  lastLatencyMs?: number;
}

const LONG_FRAME_THRESHOLD_MS = 50;

function createMetrics(): WebViewMetrics {
  return {
    frameLoop: {
      frameSampleCount: 0,
      frameGapSum: 0,
      lastFrameGapMs: 0,
      maxFrameGapMs: 0,
      eventLoopSampleCount: 0,
      eventLoopLagSum: 0,
      lastEventLoopLagMs: 0,
      maxEventLoopLagMs: 0,
      longEventLoopLagCount: 0,
      longFrameCount: 0,
      recentLongFrames: [],
    },
    longTasks: {
      supported: typeof performance !== 'undefined' && 'PerformanceObserver' in window,
      count: 0,
      maxDurationMs: 0,
      totalDurationMs: 0,
      error: null,
      recent: [],
    },
    probe: { state: 'idle', error: null },
  };
}

function estimateStorage(areaName: 'localStorage' | 'sessionStorage'): WebViewDiagnosticsSnapshot['storage']['localStorage'] {
  if (typeof window === 'undefined') {
    return { available: false, keyCount: 0, estimatedBytes: 0, error: `${areaName} is unavailable outside a browser context.` };
  }
  try {
    const storage = window[areaName];
    const encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
    const size = (text: string): number => (encoder ? encoder.encode(text).length : text.length);
    let total = 0;
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key === null) continue;
      const value = storage.getItem(key) ?? '';
      total += size(key) + size(value);
    }
    return { available: true, keyCount: storage.length, estimatedBytes: total };
  } catch (err) {
    return {
      available: false,
      keyCount: 0,
      estimatedBytes: 0,
      error: err instanceof Error ? err.message : `${areaName} is unavailable.`,
    };
  }
}

function readMemory(): WebViewDiagnosticsSnapshot['memory'] {
  if (typeof performance === 'undefined') {
    return { source: 'unavailable', userAgentSpecificMemorySupported: false };
  }
  const perf = performance as Performance & {
    memory?: { usedJSHeapSize: number; totalJSHeapSize: number; jsHeapSizeLimit: number };
  };
  const supported = typeof (perf as unknown as { measureUserAgentSpecificMemory?: unknown }).measureUserAgentSpecificMemory === 'function';
  if (!perf.memory) return { source: 'unavailable', userAgentSpecificMemorySupported: supported };
  return {
    source: 'performance.memory',
    usedJSHeapSizeBytes: perf.memory.usedJSHeapSize,
    totalJSHeapSizeBytes: perf.memory.totalJSHeapSize,
    jsHeapSizeLimitBytes: perf.memory.jsHeapSizeLimit,
    userAgentSpecificMemorySupported: supported,
  };
}

function buildSnapshot(metrics: WebViewMetrics, startedAt: number): WebViewDiagnosticsSnapshot {
  const frame = metrics.frameLoop;
  const now = Date.now();
  const hasNavigator = typeof navigator !== 'undefined';
  const hasWindow = typeof window !== 'undefined';
  const hasDocument = typeof document !== 'undefined';
  const averageFrameGap = frame.frameSampleCount > 0 ? frame.frameGapSum / frame.frameSampleCount : 0;
  const averageEventLoopLag = frame.eventLoopSampleCount > 0 ? frame.eventLoopLagSum / frame.eventLoopSampleCount : 0;
  return {
    sampledAt: new Date(now).toISOString(),
    appUptimeMs: now - startedAt,
    routePath: hasWindow ? window.location.pathname : '',
    visibilityState: hasDocument ? document.visibilityState : 'unknown',
    focused: hasDocument ? document.hasFocus() : false,
    viewport: {
      width: hasWindow ? window.innerWidth : 0,
      height: hasWindow ? window.innerHeight : 0,
      devicePixelRatio: hasWindow ? window.devicePixelRatio : 1,
    },
    memory: readMemory(),
    dom: { elements: hasDocument ? document.getElementsByTagName('*').length : 0 },
    storage: { localStorage: estimateStorage('localStorage'), sessionStorage: estimateStorage('sessionStorage') },
    appState: {
      workspaces: 0,
      workspaceSummaries: 0,
      sessions: 0,
      backgroundTasks: 0,
      conversationSessions: 0,
      conversationMessages: 0,
      conversationTurns: 0,
      conversationToolCalls: 0,
      conversationVisibleRows: 0,
      conversationContentChars: 0,
      conversationContentCharsTruncated: false,
      queuedOptimisticMessages: 0,
      pendingPermissions: 0,
      widgetSlots: 0,
      canvases: 0,
      workspaceSessionBindings: 0,
    },
    activity: {
      resourceSubscriptions: {
        activeSubscriptionCount: 0,
        byResourceType: [],
        byPriority: [],
        subscriptions: [],
        subscriptionsTruncated: false,
      },
      workspaceChanges: {
        totalSubscribedCount: 0,
        branchSubscribedCount: 0,
        uncommittedSubscribedCount: 0,
        allChangesSubscribedCount: 0,
        lastCommitSubscribedCount: 0,
        conflictsSubscribedCount: 0,
        branchSubscribedWorkspaceIds: [],
        branchSubscribedWorkspaceIdsTruncated: false,
        recentRefreshes: [],
        recentRefreshesTruncated: false,
      },
      workspaceView: {
        activeWorkspaceId: null,
        mountedWorkspaceIds: [],
        renderedWorkspaceIds: [],
        mountedCount: 0,
        renderedCount: 0,
        inactiveRenderedCount: 0,
        activeWorkspaceIsMounted: false,
        activeDomElementCount: 0,
        inactiveDomElementCount: 0,
        quickOpenOpen: false,
        lastUpdatedAt: new Date(now).toISOString(),
        renderCount: 0,
      },
      sessionEventChannels: {
        activeSubscriptionCount: 0,
        pendingSubscriptionCount: 0,
        acks: { inFlightCount: 0, maxDurationMs: 0 },
      },
    },
    runtime: {
      status: metrics.lastLatencyMs === undefined ? 'unknown' : 'connected',
      lastLatencyMs: metrics.lastLatencyMs,
      error: null,
      frameLoop: {
        frameSampleCount: frame.frameSampleCount,
        averageFrameGapMs: averageFrameGap,
        lastFrameGapMs: frame.lastFrameGapMs,
        maxFrameGapMs: frame.maxFrameGapMs,
        eventLoopSampleCount: frame.eventLoopSampleCount,
        averageEventLoopLagMs: averageEventLoopLag,
        eventLoopLagCount: frame.eventLoopSampleCount,
        longEventLoopLagCount: frame.longEventLoopLagCount,
        longFrameCount: frame.longFrameCount,
        recentLongFrames: frame.recentLongFrames.slice(-20),
        lastEventLoopLagMs: frame.lastEventLoopLagMs,
        maxEventLoopLagMs: frame.maxEventLoopLagMs,
      },
      longTasks: { ...metrics.longTasks, recent: metrics.longTasks.recent.slice(-20) },
      webSocket: {
        receivedCount: 0,
        receivedEstimatedBytes: 0,
        topReceivedMessages: [],
        topSentMessages: [],
        callbacks: 0,
      },
      interactionProbe: { state: metrics.probe.state, error: metrics.probe.error },
    },
    environment: {
      userAgent: hasNavigator ? navigator.userAgent : '',
      hardwareConcurrency: hasNavigator ? navigator.hardwareConcurrency : undefined,
      language: hasNavigator ? navigator.language : undefined,
    },
  };
}

export function useWebViewDiagnostics({ enabled = true }: { enabled?: boolean } = {}) {
  const startedAtRef = useRef(Date.now());
  const metricsRef = useRef<WebViewMetrics>(createMetrics());
  const [snapshot, setSnapshot] = useState<WebViewDiagnosticsSnapshot>(() => buildSnapshot(metricsRef.current, startedAtRef.current));

  const refresh = useCallback(() => {
    const next = buildSnapshot(metricsRef.current, startedAtRef.current);
    setSnapshot(next);
    return next;
  }, []);

  const reset = useCallback(() => {
    metricsRef.current = createMetrics();
    refresh();
  }, [refresh]);

  const runInteractionProbe = useCallback(() => {
    metricsRef.current.probe = { state: 'running', error: null };
    refresh();
    const started = performance.now();
    requestAnimationFrame(() => {
      const afterFrame = performance.now();
      window.setTimeout(() => {
        try {
          const elapsed = performance.now() - started;
          metricsRef.current.lastLatencyMs = Math.max(0, afterFrame - started);
          metricsRef.current.frameLoop.eventLoopSampleCount += 1;
          metricsRef.current.frameLoop.eventLoopLagSum += Math.max(0, performance.now() - afterFrame);
          metricsRef.current.frameLoop.lastEventLoopLagMs = Math.max(0, performance.now() - afterFrame);
          metricsRef.current.frameLoop.maxEventLoopLagMs = Math.max(
            metricsRef.current.frameLoop.maxEventLoopLagMs,
            metricsRef.current.frameLoop.lastEventLoopLagMs,
          );
          if (elapsed > 500) metricsRef.current.probe = { state: 'failed', error: 'Interaction probe failed.' };
          else metricsRef.current.probe = { state: 'done', error: null };
        } catch (err) {
          metricsRef.current.probe = { state: 'failed', error: err instanceof Error ? err.message : 'Interaction probe failed.' };
        }
        refresh();
      }, 0);
    });
  }, [refresh]);

  useEffect(() => {
    if (!enabled) return;
    let rafId = 0;
    let lastFrame = performance.now();
    let cancelled = false;

    const onFrame = (now: number) => {
      if (cancelled) return;
      const gap = Math.max(0, now - lastFrame);
      lastFrame = now;
      const frame = metricsRef.current.frameLoop;
      frame.frameSampleCount += 1;
      frame.frameGapSum += gap;
      frame.lastFrameGapMs = gap;
      frame.maxFrameGapMs = Math.max(frame.maxFrameGapMs, gap);
      if (gap >= LONG_FRAME_THRESHOLD_MS) {
        frame.longFrameCount += 1;
        frame.recentLongFrames = [...frame.recentLongFrames, { recordedAt: new Date().toISOString(), durationMs: gap }].slice(-20);
      }
      rafId = requestAnimationFrame(onFrame);
    };
    rafId = requestAnimationFrame(onFrame);

    const intervalMs = 50;
    let expected = performance.now() + intervalMs;
    const timerId = window.setInterval(() => {
      const now = performance.now();
      const lag = Math.max(0, now - expected);
      expected = now + intervalMs;
      const frame = metricsRef.current.frameLoop;
      frame.eventLoopSampleCount += 1;
      frame.eventLoopLagSum += lag;
      frame.lastEventLoopLagMs = lag;
      frame.maxEventLoopLagMs = Math.max(frame.maxEventLoopLagMs, lag);
      if (lag >= LONG_FRAME_THRESHOLD_MS) frame.longEventLoopLagCount += 1;
    }, intervalMs);

    let observer: PerformanceObserver | null = null;
    if (typeof PerformanceObserver !== 'undefined') {
      try {
        observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const task = metricsRef.current.longTasks;
            task.count += 1;
            task.maxDurationMs = Math.max(task.maxDurationMs, entry.duration);
            task.totalDurationMs += entry.duration;
            task.recent = [
              ...task.recent,
              { recordedAt: new Date().toISOString(), name: entry.name, durationMs: entry.duration },
            ].slice(-20);
          }
        });
        observer.observe({ entryTypes: ['longtask'] });
      } catch (err) {
        metricsRef.current.longTasks.supported = false;
        metricsRef.current.longTasks.error = err instanceof Error ? err.message : 'Long tasks are unsupported.';
      }
    }

    const sampleId = window.setInterval(() => {
      setSnapshot(buildSnapshot(metricsRef.current, startedAtRef.current));
    }, 1000);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      window.clearInterval(timerId);
      window.clearInterval(sampleId);
      observer?.disconnect();
    };
  }, [enabled]);

  return { snapshot, refresh, reset, runInteractionProbe };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DIAGNOSTICS_COMMANDS,
  type PlatformDataDiagnosticsSnapshot,
  type PlatformDataEventItem,
  type ProcessDiagnosticsSnapshot,
} from '@shared/domain/diagnostics';
import { onServerEvent, wsInvoke } from '@/protocol/client';

export function useProcessDiagnostics({ enabled = true, intervalMs = 2000 }: { enabled?: boolean; intervalMs?: number } = {}) {
  const [snapshot, setSnapshot] = useState<ProcessDiagnosticsSnapshot | null>(null);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const refresh = useCallback(async () => {
    try {
      const next = await wsInvoke<ProcessDiagnosticsSnapshot>(DIAGNOSTICS_COMMANDS.getCliProcessDebug, {
        include_platform_cache: true,
      });
      if (enabledRef.current) setSnapshot(next);
      return next;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const timer = window.setInterval(() => void refresh(), intervalMs);
    const off = onServerEvent((event) => {
      if (event.type !== 'cli_process_debug') return;
      const next = (event as { snapshot?: ProcessDiagnosticsSnapshot }).snapshot;
      if (next) setSnapshot(next);
    });
    return () => {
      window.clearInterval(timer);
      off();
    };
  }, [enabled, intervalMs, refresh]);

  const clearPlatformCache = useCallback(async () => {
    await wsInvoke(DIAGNOSTICS_COMMANDS.clearPlatformCacheDebug).catch(() => null);
    await refresh();
  }, [refresh]);

  return { snapshot, refresh, clearPlatformCache };
}

export function usePlatformDataDiagnostics({ enabled = true }: { enabled?: boolean } = {}) {
  const [snapshot, setSnapshot] = useState<PlatformDataDiagnosticsSnapshot | null>(null);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const refresh = useCallback(async () => {
    try {
      const next = await wsInvoke<PlatformDataDiagnosticsSnapshot>(DIAGNOSTICS_COMMANDS.getPlatformDataDiagnostics);
      if (enabledRef.current) setSnapshot(next);
      return next;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const off = onServerEvent((event) => {
      if (event.type !== 'platform_data_diagnostics') return;
      const next = (event as { snapshot?: PlatformDataDiagnosticsSnapshot }).snapshot;
      if (next) setSnapshot(next);
    });
    return off;
  }, [enabled, refresh]);

  const inspect = useCallback(async (item: PlatformDataEventItem) => {
    const next = await wsInvoke<PlatformDataDiagnosticsSnapshot>(DIAGNOSTICS_COMMANDS.getPlatformDataDiagnostics, {
      inspector: item,
    });
    setSnapshot(next);
    return next;
  }, []);

  const clearRecent = useCallback(async () => {
    const next = await wsInvoke<PlatformDataDiagnosticsSnapshot>(DIAGNOSTICS_COMMANDS.clearPlatformDataDiagnostics);
    setSnapshot(next);
    return next;
  }, []);

  const armChecksCanary = useCallback(async (item: PlatformDataEventItem) => {
    const next = await wsInvoke<PlatformDataDiagnosticsSnapshot>(DIAGNOSTICS_COMMANDS.armPlatformChecksCanary, {
      inspector: item,
    });
    setSnapshot(next);
    return next;
  }, []);

  return { snapshot, refresh, inspect, clearRecent, armChecksCanary };
}

export async function invokeProcessDebugCommand(command: string, params: Record<string, unknown> = {}): Promise<unknown> {
  return wsInvoke(command, params).catch(() => null);
}

export const PROCESS_DEBUG_COMMANDS = {
  githubNetwork: DIAGNOSTICS_COMMANDS.getGithubNetworkDebug,
  clearGithubNetwork: DIAGNOSTICS_COMMANDS.clearGithubNetworkDebug,
  sessionChannel: DIAGNOSTICS_COMMANDS.getSessionChannelDebug,
  databaseVersion: DIAGNOSTICS_COMMANDS.getDatabaseVersionDebug,
  resourceSubscriptions: DIAGNOSTICS_COMMANDS.getResourceSubscriptionDebug,
  workspaceChanges: DIAGNOSTICS_COMMANDS.getWorkspaceChangesDebug,
} as const;

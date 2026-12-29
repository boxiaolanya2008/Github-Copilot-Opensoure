import { wsInvoke } from '@/protocol/client';
import {
  DIAGNOSTICS_COMMANDS,
  type HealthCheckResponse,
  type HealthCheckStatus,
} from '@shared/domain/diagnostics';

export interface SessionExecutionLocation {
  kind?: string;
  remote?: { host_id: string };
}

export interface SessionMetadata {
  id: string;
  executionLocation?: 'local' | 'cloud' | SessionExecutionLocation | null;
  wasInterrupted?: boolean;
  isLoading?: boolean;
}

export interface SessionCheckResult {
  status: 'responsive' | 'recovered' | 'missing_local_runtime' | 'idle_without_runtime' | 'unresponsive' | 'unavailable';
  isRunning?: boolean;
}

export interface SessionHealthInfo {
  target: string;
  transport: string;
  transportStatus: HealthCheckStatus | null;
  transportError?: string | null;
  backendState: string;
  recordedState: string;
  recoveryAction: string;
  status: HealthCheckStatus | null;
}

export interface HealthReportSessionInput {
  id: string;
  session: SessionMetadata | null | undefined;
  result: SessionCheckResult | null;
  error: string | null;
  isLoading: boolean;
}

export interface HealthReportRemote {
  localProtocolVersion?: string;
  copilotdPinnedVersion?: string;
}

export const HEALTH_REPORT_MAX_LENGTH = 60_000;
export const HEALTH_REPORT_LOG_LINES = 2_000;
export const HEALTH_REPORT_RESERVED_BYTES = 10_000;
export const OLDER_LOG_LINES_OMITTED = '[... older log lines omitted to stay within the size limit ...]';
export const REPORT_TRUNCATED = '[... report truncated to stay within the size limit ...]';

export function describeSessionTarget(session: SessionMetadata | null | undefined): string {
  if (!session) return 'Session metadata unavailable';
  const location = session.executionLocation;
  if (!location || location === 'local') return 'Local Copilot Runtime';
  if (location === 'cloud') return 'GitHub cloud';
  const remote = (location as SessionExecutionLocation).remote;
  return `Remote host ${remote?.host_id ?? 'unknown'}`;
}

export function describeTransport(
  result: SessionCheckResult | null,
  error: string | null,
  loading: boolean,
): { transport: string; transportStatus: HealthCheckStatus | null } {
  if (loading) return { transport: 'Checking', transportStatus: null };
  if (error) return { transport: 'Check failed', transportStatus: 'error' };
  switch (result?.status) {
    case 'responsive':
      return { transport: 'Responsive', transportStatus: 'ok' };
    case 'recovered':
      return { transport: 'Recovered', transportStatus: 'ok' };
    case 'missing_local_runtime':
      return { transport: 'Runtime missing', transportStatus: 'error' };
    case 'idle_without_runtime':
      return { transport: 'No active runtime', transportStatus: 'ok' };
    case 'unresponsive':
      return { transport: 'Unresponsive', transportStatus: 'error' };
    case 'unavailable':
      return { transport: 'Unavailable', transportStatus: 'error' };
    default:
      return { transport: 'Unknown', transportStatus: null };
  }
}

export function describeBackendState(result: SessionCheckResult | null): string {
  if (result?.isRunning === true) return 'Running';
  if (result?.isRunning === false) return 'Idle';
  return 'Unknown';
}

export function describeRecordedState(session: { wasInterrupted?: boolean; isLoading?: boolean } | null | undefined): string {
  if (!session) return 'Unavailable';
  if (session.wasInterrupted) return 'Interrupted';
  return session.isLoading ? 'Running' : 'Idle';
}

export function describeRecoveryAction(
  hasSession: boolean,
  result: SessionCheckResult | null,
  error: string | null,
  loading: boolean,
): string {
  if (loading) return 'Wait for the check to finish';
  if (error) return 'Check again';
  switch (result?.status) {
    case 'missing_local_runtime':
    case 'unresponsive':
      return 'Restart the selected session';
    case 'unavailable':
      return 'Check again after the connection is restored';
    case 'responsive':
    case 'recovered':
    case 'idle_without_runtime':
      if (result.isRunning === undefined) return 'Check again';
      if (hasSession) return 'Return to the session and wait for state reconciliation';
      return 'No action needed';
    default:
      return hasSession ? 'Check again' : 'Return to the session list';
  }
}

export function computeSessionHealthStatus(
  session: { isLoading?: boolean } | null | undefined,
  result: SessionCheckResult | null,
  error: string | null,
  loading: boolean,
): HealthCheckStatus | null {
  if (loading || (!result && !error)) return null;
  if (error || !session) return 'error';
  if (result && (result.status === 'missing_local_runtime' || result.status === 'unresponsive' || result.status === 'unavailable')) {
    return 'error';
  }
  if (result?.isRunning === undefined) return null;
  return result.isRunning === session.isLoading ? 'ok' : 'warning';
}

export function buildSessionHealth(
  session: SessionMetadata | null | undefined,
  result: SessionCheckResult | null,
  error: string | null,
  loading: boolean,
): SessionHealthInfo {
  const transport = describeTransport(result, error, loading);
  return {
    target: describeSessionTarget(session),
    ...transport,
    transportError: error,
    backendState: describeBackendState(result),
    recordedState: describeRecordedState(session),
    recoveryAction: describeRecoveryAction(Boolean(session), result, error, loading),
    status: computeSessionHealthStatus(session, result, error, loading),
  };
}

export function formatSessionAnnouncement(check: SessionHealthInfo): string {
  return `Session check complete. ${check.transport}. ${check.recoveryAction}.`;
}

export async function fetchHealthcheck(): Promise<HealthCheckResponse | null> {
  return wsInvoke<HealthCheckResponse>(DIAGNOSTICS_COMMANDS.getHealthcheck).catch(() => null);
}

function truncateReport(text: string, limit = HEALTH_REPORT_MAX_LENGTH): string {
  if (text.length <= limit) return text;
  const cut = limit - 56 - 1;
  return `${text.slice(0, cut)}\n${REPORT_TRUNCATED}`;
}

function tailLines(lines: string[], budget: number): string {
  const joined = lines.join('\n');
  if (joined.length <= budget) return joined;
  if (budget < 63) return '';
  const kept: string[] = [];
  let remaining = budget - 63 - 1;
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index] ?? '';
    const cost = kept.length === 0 ? line.length : line.length + 1;
    if (cost > remaining) break;
    remaining -= cost;
    kept.push(line);
  }
  if (kept.length === 0) return OLDER_LOG_LINES_OMITTED;
  kept.reverse();
  return [OLDER_LOG_LINES_OMITTED, ...kept].join('\n');
}

export function buildHealthReportText(input: {
  health: HealthCheckResponse | null;
  appState: unknown;
  remote?: HealthReportRemote;
  selectedSession?: HealthReportSessionInput | null;
  network?: unknown;
  logLines?: string[] | null;
  experiments?: unknown;
}): string {
  const sections: string[] = [];
  if (input.health) {
    sections.push('=== HEALTHCHECK ===');
    sections.push(JSON.stringify(input.health, null, 2));
  }
  if (input.appState) {
    sections.push('\n=== APP STATE ===');
    sections.push(JSON.stringify(input.appState, null, 2));
  }
  if (input.remote?.localProtocolVersion || input.remote?.copilotdPinnedVersion) {
    sections.push('\n=== REMOTE ===');
    sections.push(
      JSON.stringify(
        {
          local_protocol_version: input.remote.localProtocolVersion,
          copilotd_pinned_version: input.remote.copilotdPinnedVersion,
        },
        null,
        2,
      ),
    );
  }
  if (input.selectedSession) {
    const selected = input.selectedSession;
    const check = buildSessionHealth(selected.session, selected.result, selected.error, selected.isLoading);
    sections.push('\n=== SELECTED SESSION ===');
    sections.push(
      JSON.stringify(
        {
          session_id: selected.id,
          target: check.target,
          transport: check.transport,
          transport_error: check.transportError ?? null,
          backend_state: check.backendState,
          recorded_state: check.recordedState,
          recovery_action: check.recoveryAction,
        },
        null,
        2,
      ),
    );
  }
  if (input.network) {
    sections.push('\n=== NETWORK ===');
    sections.push(JSON.stringify(input.network, null, 2));
  }
  sections.push('\n=== EXPERIMENTS ===');
  sections.push(JSON.stringify(input.experiments ?? {}, null, 2));
  if (!input.logLines) return sections.join('\n');

  const joined = input.logLines.join('\n');
  const logsSize = 18 + (joined ? joined.length + 1 : 0);
  const base = `${truncateReport(sections.join('\n'), HEALTH_REPORT_MAX_LENGTH - Math.min(HEALTH_REPORT_RESERVED_BYTES, logsSize))}\n=== APP LOGS ===`;
  const remaining = HEALTH_REPORT_MAX_LENGTH - base.length - 1;
  const tail = tailLines(input.logLines, remaining);
  return truncateReport(tail ? [base, tail].join('\n') : base);
}

export async function buildHealthReport(remote?: HealthReportRemote): Promise<string> {
  const [health, appState, logLines] = await Promise.all([
    fetchHealthcheck(),
    wsInvoke<unknown>(DIAGNOSTICS_COMMANDS.getAppState).catch(() => null),
    wsInvoke<string[]>(DIAGNOSTICS_COMMANDS.getAppLogs, { lines: HEALTH_REPORT_LOG_LINES }).catch(() => []),
  ]);
  return buildHealthReportText({ health, appState, remote, logLines });
}

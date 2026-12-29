import { useEffect, useMemo, useState } from 'react';
import {
  DIAGNOSTICS_COMMANDS,
  filterLogLines,
  formatByteSize,
  formatCopilotSourceLabel,
  formatDateTime,
  formatDurationSeconds,
  isToolVersionMismatch,
  normalizeGitResolutionSource,
  type AppLogFileInfo,
  type HealthCheckResponse,
  type HealthCheckStatus,
  type HealthToolInfo,
  type HealthGitInfo,
  type HealthGhCliInfo,
} from '@shared/domain/diagnostics';
import { wsInvoke } from '@/protocol/client';
import { showToast } from '@/stores/notificationStore';
import { SpinnerIcon } from './icons';
import {
  CollapsibleTextBlock,
  HealthNote,
  HealthRow,
  HealthRows,
  HealthSection,
  HealthStatusBadge,
  ScrollableText,
  type HealthRowDef,
} from './HealthCheckRows';
import { copyValue } from './ui';
import {
  buildSessionHealth,
  type HealthReportRemote,
  type SessionCheckResult,
  type SessionMetadata,
} from './healthCheckReport';

function toolStatus(tool: HealthToolInfo): HealthCheckStatus {
  if (!tool.found) return 'error';
  if (!tool.version || tool.version_error) return 'warning';
  return 'ok';
}

function toolVersionRow(name: string, tool: HealthToolInfo, sourceLabel: string | null | undefined, fallback: string): HealthRowDef {
  const version = tool.version?.trim();
  const error = !version ? tool.version_error?.trim() : undefined;
  const value = version || error || fallback;
  const withSource = sourceLabel ? `${value} (${sourceLabel})` : value;
  return error
    ? { label: 'Version', value: withSource, copyValue: error, copyLabel: `Copy version error, ${name}` }
    : { label: 'Version', value: withSource };
}

function versionMismatchRowWarning(tool: HealthToolInfo): string | undefined {
  if (!isToolVersionMismatch(tool.source, tool.version, tool.bundled_version)) return undefined;
  return `Copilot Runtime reported "${tool.version}", which does not match the expected pinned version ${tool.bundled_version}.`;
}

function pluginRows(health: HealthCheckResponse): HealthRowDef[] {
  const missing = health.plugins?.missing ?? [];
  return missing.map((plugin) => ({
    id: `plugin:${plugin.name}`,
    label: `Plugin: ${plugin.name}`,
    status: 'warning' as const,
    value: plugin.enabled ? 'Files missing' : 'Files missing, turned off',
    detail: plugin.path,
    detailCopyValue: plugin.path,
    detailCopyLabel: `Copy plugin folder path, ${plugin.name}`,
  }));
}

export function HealthOverviewSection({
  health,
  onSignIn,
}: {
  health: HealthCheckResponse;
  onSignIn?: () => void;
}) {
  const rows: HealthRowDef[] = [];
  const copilot = health.copilot;
  const copilotStatus = toolStatus(copilot);
  const copilotRow = copilot.found
    ? toolVersionRow('Copilot Runtime', copilot, copilot.source ? formatCopilotSourceLabel(copilot.source) : null, 'Unknown')
    : { value: 'Not found' };
  rows.push({ label: 'Copilot Runtime', status: copilotStatus, ...copilotRow });

  const gh = health.gh_cli;
  const ghStatus = toolStatus(gh);
  const ghRow = gh.found
    ? toolVersionRow('GitHub CLI', gh, gh.source ? formatCopilotSourceLabel(gh.source) : null, 'Unknown')
    : { value: 'Not found' };
  rows.push({ label: 'GitHub CLI', status: ghStatus, ...ghRow });

  const authStatus: HealthCheckStatus =
    health.auth.status === 'ok' ? 'ok' : health.auth.status === 'unknown' ? 'warning' : 'error';
  const authNeedsSignIn = health.auth.status === 'missing' || health.auth.status === 'invalid';
  rows.push({
    label: 'GitHub auth',
    status: authStatus,
    value: health.auth.message,
    actions: authNeedsSignIn ? [{ label: 'Sign in to GitHub', testId: 'healthcheck-open-reauth-button', onAction: () => onSignIn?.() }] : undefined,
  });

  const gitStatus = toolStatus(health.git);
  const gitSource = normalizeGitResolutionSource(health.git.resolution_source);
  const gitRow = health.git.found
    ? toolVersionRow('Git', health.git, gitSource, 'Unknown')
    : { value: 'Not found' };
  rows.push({ label: 'Git', status: gitStatus, ...gitRow });

  rows.push({
    label: 'Repository storage',
    status: health.repo_storage.repos_root_writable ? 'ok' : 'error',
    value: health.repo_storage.repos_root_writable ? 'Writable' : 'Not writable',
  });

  const foreignOwned = health.env.copilot_home_foreign_owned ?? [];
  if (foreignOwned.length > 0) {
    rows.push({ label: 'Copilot file ownership', status: 'warning', value: 'Some files belong to another user' });
  }
  if (health.env.copilot_home_ownership_error) {
    rows.push({
      label: 'Copilot file ownership check',
      status: 'warning',
      value: 'Could not inspect all paths',
      detail: health.env.copilot_home_ownership_error,
      detailCopyValue: health.env.copilot_home_ownership_error,
      detailCopyLabel: 'Copy ownership check error',
    });
  }
  rows.push(...pluginRows(health));
  if (health.runtime?.node_version) rows.push({ label: 'Node.js', value: health.runtime.node_version });
  if (health.providers) {
    rows.push({
      label: 'Model providers',
      status: health.providers.with_api_key > 0 ? 'ok' : 'warning',
      value:
        health.providers.total === 0
          ? 'Not configured'
          : `${health.providers.with_api_key} configured of ${health.providers.total} saved`,
    });
  }
  if (health.runtime?.websocket_connections !== undefined) {
    rows.push({ label: 'WebSocket connections', value: health.runtime.websocket_connections });
  }
  rows.push({ label: 'WebSocket port', value: health.websocket_port });

  const ok = health.ok && (health.plugins?.missing.length ?? 0) === 0;
  return (
    <HealthSection
      sectionId="diagnostics-overview"
      title="Overview"
      description="System health checks and status."
      trailing={<HealthStatusBadge ok={ok} />}
    >
      <HealthRows rows={rows} className="mt-5" />
    </HealthSection>
  );
}

export function HealthAuthenticationSection({ health }: { health: HealthCheckResponse }) {
  const rows: HealthRowDef[] = [
    { label: 'Status', value: health.auth.status },
    { label: 'Message', value: health.auth.message },
  ];
  if (health.auth.login) rows.push({ label: 'Account', value: health.auth.login });
  if (health.auth.host) rows.push({ label: 'Host', value: health.auth.host });
  return (
    <HealthSection
      sectionId="diagnostics-auth"
      title="Authentication"
      description="Checks whether the saved GitHub authentication is still usable."
    >
      <HealthRows rows={rows} className="mt-5" />
    </HealthSection>
  );
}

export function HealthApplicationSection({
  health,
  appState,
}: {
  health: HealthCheckResponse;
  appState?: unknown;
}) {
  const rows: HealthRowDef[] = [
    { label: 'Name', value: health.app.name },
    { label: 'Version', value: health.app.version },
  ];
  if (health.app.branch) {
    rows.push({ label: 'Branch', value: health.app.branch, mono: true, copyValue: health.app.branch, copyLabel: 'Copy branch' });
  }
  if (health.app.commit) rows.push({ label: 'Commit SHA', value: health.app.commit, mono: true });
  if (health.app.platform) rows.push({ label: 'Platform', value: health.app.platform });
  if (health.app.arch) rows.push({ label: 'Arch', value: health.app.arch });
  if (health.app.build_debug !== undefined) rows.push({ label: 'Debug build', value: health.app.build_debug });
  if (health.app.exe_path) {
    rows.push({ label: 'Executable', value: health.app.exe_path, mono: true, copyValue: health.app.exe_path, copyLabel: 'Copy path, executable' });
  }
  const runtimeRows: HealthRowDef[] = [];
  if (health.runtime) {
    runtimeRows.push(
      { label: 'PID', value: health.runtime.pid },
      { label: 'Uptime', value: formatDurationSeconds(health.runtime.uptime_seconds) },
      { label: 'WebSocket port', value: health.runtime.websocket_port },
    );
    if (health.runtime.node_version) runtimeRows.push({ label: 'Node.js', value: health.runtime.node_version });
    if (health.runtime.websocket_connections !== undefined) {
      runtimeRows.push({ label: 'WebSocket connections', value: health.runtime.websocket_connections });
    }
    if (health.runtime.memory_rss_bytes !== undefined) {
      runtimeRows.push({ label: 'Memory (RSS)', value: formatByteSize(health.runtime.memory_rss_bytes) });
    }
    if (health.runtime.started_at) runtimeRows.push({ label: 'Started', value: formatDateTime(health.runtime.started_at) });
    if (health.runtime.log_file) {
      runtimeRows.push({
        label: 'Log file',
        value: health.runtime.log_file,
        mono: true,
        copyValue: health.runtime.log_file,
        copyLabel: 'Copy path, runtime log',
      });
    }
  }
  return (
    <HealthSection
      sectionId="diagnostics-app"
      title="Application"
      description="Checks version, platform, and runtime information."
    >
      <HealthRows rows={rows} className="mt-5" />
      {runtimeRows.length > 0 ? (
        <>
          <h3 className="mt-5 text-body-ui font-medium text-default">Runtime</h3>
          <HealthRows rows={runtimeRows} className="mt-3" />
        </>
      ) : null}
      {appState ? <span className="sr-only">{JSON.stringify(appState)}</span> : null}
    </HealthSection>
  );
}

export function HealthRemoteSection({
  localProtocolVersion,
  copilotdPinnedVersion,
}: {
  localProtocolVersion?: string;
  copilotdPinnedVersion?: string;
}) {
  const rows: HealthRowDef[] = [];
  if (localProtocolVersion) {
    rows.push({
      label: 'AHP client protocol',
      value: localProtocolVersion,
      copyValue: localProtocolVersion,
      copyLabel: 'Copy version, AHP client protocol',
    });
  }
  if (copilotdPinnedVersion) {
    rows.push({
      label: 'copilotd version',
      value: copilotdPinnedVersion,
      copyValue: copilotdPinnedVersion,
      copyLabel: 'Copy version, copilotd',
    });
  }
  if (rows.length === 0) return null;
  return (
    <HealthSection
      sectionId="diagnostics-remote"
      title="Remote"
      description="Versions used to connect to remote environments."
    >
      <HealthRows rows={rows} className="mt-5" />
    </HealthSection>
  );
}

function CollapsibleBlock(props: { id: string; label: string; text: string }) {
  const [open, setOpen] = useState(false);
  return <CollapsibleTextBlock {...props} open={open} onToggle={() => setOpen((value) => !value)} />;
}

export function HealthEnvironmentSection({ health }: { health: HealthCheckResponse }) {
  const copilot = health.copilot;
  const copilotProblem = !copilot.found || Boolean(copilot.version_error);
  const mismatch = versionMismatchRowWarning(copilot);
  const copilotRows: HealthRowDef[] = [
    { label: 'Found', value: copilot.found },
    { label: 'Version', value: copilot.version, valueWarning: mismatch },
  ];
  if (copilot.source) copilotRows.push({ label: 'Source', value: formatCopilotSourceLabel(copilot.source) });
  if (copilot.bundled_version) {
    copilotRows.push({ label: 'Bundled version', value: copilot.bundled_version, valueWarning: mismatch });
  }
  if (copilot.path) {
    copilotRows.push({
      label: 'Path',
      value: copilot.path,
      mono: true,
      copyValue: copilot.path,
      copyLabel: 'Copy path, Copilot Runtime',
    });
  }
  const foreignOwned = health.env.copilot_home_foreign_owned ?? [];
  const envRows: HealthRowDef[] = [];
  if (health.env.copilot_home) envRows.push({ label: 'COPILOT_HOME', value: health.env.copilot_home });
  if (health.env.copilot_home_exists !== undefined) {
    envRows.push({ label: 'COPILOT_HOME exists', value: health.env.copilot_home_exists });
  }
  if (foreignOwned.length > 0) {
    envRows.push({
      label: 'Owned by another user',
      status: 'warning',
      value: foreignOwned.join(', '),
      mono: true,
    });
  }
  if (health.env.copilot_home_ownership_error) {
    envRows.push({
      label: 'Ownership check',
      status: 'warning',
      value: health.env.copilot_home_ownership_error,
      copyValue: health.env.copilot_home_ownership_error,
      copyLabel: 'Copy ownership check error',
    });
  }
  if (health.env.copilot_cli_path !== undefined) envRows.push({ label: 'COPILOT_CLI_PATH', value: health.env.copilot_cli_path });
  if (health.env.path_entries !== undefined) envRows.push({ label: 'PATH entries', value: health.env.path_entries });
  if (health.env.effective_path_entries !== undefined) {
    envRows.push({ label: 'Effective PATH entries', value: health.env.effective_path_entries });
  }
  const sourceMismatch = !copilotProblem && Boolean(mismatch);
  return (
    <section data-section-id="diagnostics-environment">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-body-ui leading-body-ui font-semibold text-default">Environment</h2>
        </div>
      </div>
      <h3 className="mt-5 text-body-ui font-medium text-default">Copilot Runtime</h3>
      <p className="mt-0.5 text-body-small text-muted">Powers agentic coding sessions.</p>
      {copilotProblem ? (
        <HealthNote severity="warning">
          <p className="font-medium">
            {copilot.found ? 'Unable to determine Copilot Runtime version' : 'Copilot Runtime was not found'}
          </p>
          {copilot.version_error ? <p className="mt-0.5 text-muted">{copilot.version_error}</p> : null}
        </HealthNote>
      ) : null}
      {sourceMismatch ? (
        <HealthNote severity="warning">
          <p className="font-medium">{`Using ${formatCopilotSourceLabel(copilot.source ?? 'local')} binary`}</p>
        </HealthNote>
      ) : null}
      <HealthRows rows={copilotRows} className="mt-3" />
      <h3 className="mt-5 text-body-ui font-medium text-default">Variables &amp; PATH</h3>
      {foreignOwned.length > 0 ? (
        <HealthNote severity="warning">
          <p className="font-medium">Some Copilot files belong to another user</p>
          <p className="mt-0.5 text-muted">
            This can occur if you run Copilot with sudo using the same configuration directory. Depending on their permissions, these
            paths can prevent Copilot from reading or saving configuration. Ownership alone does not mean startup has failed. This check
            does not change any files.
          </p>
        </HealthNote>
      ) : null}
      {health.env.copilot_home_ownership_error ? (
        <HealthNote severity="warning">
          <p className="font-medium">Could not finish checking Copilot file ownership</p>
          <p className="mt-0.5 text-muted">
            The check could not inspect all paths. Any listed paths are partial results.
          </p>
        </HealthNote>
      ) : null}
      <HealthRows rows={envRows} className="mt-3" data-selectable="true" />
      {health.env.path ? (
        <CollapsibleBlock id="diagnostics-path-block" label="PATH" text={health.env.path} />
      ) : null}
      {health.env.effective_path ? (
        <CollapsibleBlock id="diagnostics-effective-path-block" label="Effective PATH" text={health.env.effective_path} />
      ) : null}
    </section>
  );
}

export function HealthGitCliSection({ health }: { health: HealthCheckResponse }) {
  const gh = health.gh_cli as HealthGhCliInfo;
  const git = health.git as HealthGitInfo;
  const ghMismatch =
    !gh.found || !gh.meets_minimum_version || isToolVersionMismatch(gh.source, gh.version, gh.bundled_version);
  const ghRows: HealthRowDef[] = [
    { label: 'Found', value: gh.found },
    { label: 'Version', value: gh.version },
  ];
  if (gh.source) ghRows.push({ label: 'Source', value: formatCopilotSourceLabel(gh.source) });
  if (gh.bundled_version) ghRows.push({ label: 'Bundled version', value: gh.bundled_version });
  ghRows.push({
    label: 'Path',
    value: gh.path,
    mono: true,
    copyValue: gh.path,
    copyLabel: 'Copy path, GitHub CLI',
  });
  ghRows.push(
    { label: 'Meets minimum version', value: gh.meets_minimum_version },
    { label: 'Minimum version', value: gh.minimum_version },
  );

  const gitIsEmbedded = git.resolution_source === 'embedded';
  const gitPendingRestart = !gitIsEmbedded && git.on_process_path === false && git.on_live_registry_path === true;
  const gitSource = normalizeGitResolutionSource(git.resolution_source);
  const systemFallback = git.found && !gitIsEmbedded && gitSource === 'system' && Boolean(git.bundled_version);
  const gitRows: HealthRowDef[] = [
    { label: 'Found', value: git.found },
    { label: 'Version', value: git.version, status: git.version_error ? 'warning' : undefined },
  ];
  if (git.version_error) gitRows.push({ label: 'Version error', value: git.version_error });
  if (git.path) {
    gitRows.push({ label: 'Path', value: git.path, mono: true, copyValue: git.path, copyLabel: 'Copy path, Git' });
  }
  if (git.resolution_source) gitRows.push({ label: 'Resolved via', value: git.resolution_source });

  const extraGitRows: HealthRowDef[] = [];
  if (!gitIsEmbedded) {
    if (git.process_path_entry_count !== undefined) {
      extraGitRows.push({ label: 'Process PATH entries', value: git.process_path_entry_count });
    }
    if (git.on_process_path !== undefined) extraGitRows.push({ label: 'On process PATH', value: git.on_process_path });
    if (git.on_extended_path !== undefined) extraGitRows.push({ label: 'On extended PATH', value: git.on_extended_path });
    if (git.on_live_registry_path !== undefined) {
      extraGitRows.push({ label: 'On live registry PATH', value: git.on_live_registry_path });
    }
    if (git.registry_install_path) {
      extraGitRows.push({ label: 'Registry install path', value: git.registry_install_path, mono: true });
    }
    if (git.where_exe_results && git.where_exe_results.length > 0) {
      extraGitRows.push({ label: 'where.exe git', value: git.where_exe_results.join('\n'), mono: true });
    }
  }

  return (
    <section data-section-id="diagnostics-git">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-body-ui leading-body-ui font-semibold text-default">GitHub CLI</h2>
          <p className="mt-0.5 text-body-small text-muted">Used for interacting with GitHub.</p>
        </div>
      </div>
      {ghMismatch ? (
        <HealthNote severity="warning">
          <p className="font-medium">
            {gh.found
              ? gh.version_error || !gh.version
                ? 'Unable to determine GitHub CLI version'
                : gh.meets_minimum_version
                  ? `Using ${formatCopilotSourceLabel(gh.source ?? 'local')} binary`
                  : `GitHub CLI ${gh.version} is below the minimum required (${gh.minimum_version})`
              : 'GitHub CLI is not installed'}
          </p>
          {!gh.found || !gh.meets_minimum_version ? (
            <>
              <p className="mt-0.5 text-muted">
                Some features like PR operations, issue viewing, and multi-account support require GitHub CLI{' '}
                {gh.minimum_version}+.
              </p>
              <a
                href="https://cli.github.com"
                target="_blank"
                rel="noreferrer"
                className="show-underlines-target mt-2 inline-flex items-center gap-1 text-body-small font-medium text-accent hover:underline"
              >
                {gh.found ? 'Get the latest GitHub CLI' : 'Install GitHub CLI'}
              </a>
            </>
          ) : null}
        </HealthNote>
      ) : null}
      <HealthRows rows={ghRows} className="mt-5" />
      <h3 className="mt-5 text-body-ui font-medium text-default">Git</h3>
      <p className="mt-0.5 text-body-small text-muted">Used for repository operations and worktree management.</p>
      {gitPendingRestart ? (
        <HealthNote severity="warning">
          <p className="font-medium">
            Git is installed and on your PATH, but this app was launched before that change took effect.
          </p>
          <p className="mt-0.5 text-muted">Restart the app so it can pick up the updated PATH.</p>
        </HealthNote>
      ) : null}
      {!gitPendingRestart && systemFallback ? (
        <HealthNote severity="warning">
          <p className="font-medium">Using system binary</p>
          {git.embedded_skipped_reason ? (
            <p className="mt-0.5 text-muted" data-selectable="true">
              {git.embedded_skipped_reason}
            </p>
          ) : null}
        </HealthNote>
      ) : null}
      {(gitPendingRestart || !systemFallback) && git.embedded_skipped_reason ? (
        <HealthNote severity="warning">
          <p className="font-medium">Bundled Git unavailable</p>
          <p className="mt-0.5 text-muted" data-selectable="true">
            {git.embedded_skipped_reason}
          </p>
        </HealthNote>
      ) : null}
      <HealthRows rows={gitRows} className="mt-3" />
      {extraGitRows.length > 0 ? <HealthRows rows={extraGitRows} className="mt-3" /> : null}
    </section>
  );
}

export function HealthStorageSection({ health }: { health: HealthCheckResponse }) {
  const storage = health.repo_storage;
  const rows: HealthRowDef[] = [
    {
      label: 'Repos root',
      value: storage.repos_root,
      mono: true,
      copyValue: storage.repos_root,
      copyLabel: 'Copy path, repos root',
    },
    { label: 'Exists', value: storage.repos_root_exists },
    { label: 'Is directory', value: storage.repos_root_is_dir },
    { label: 'Writable', value: storage.repos_root_writable, status: storage.repos_root_writable ? 'ok' : 'error' },
  ];
  if (storage.repos_root_path_length !== undefined) {
    rows.push({ label: 'Path length', value: storage.repos_root_path_length });
  }
  return (
    <HealthSection
      sectionId="diagnostics-storage"
      title="Storage"
      description="Repository and worktree storage."
    >
      {storage.repos_root_writable_error ? (
        <HealthNote severity="error">
          <p className="font-medium">Storage is not writable</p>
          <p className="mt-0.5 text-muted">{storage.repos_root_writable_error}</p>
        </HealthNote>
      ) : null}
      {storage.windows_long_path_risk ? (
        <HealthNote severity="warning">
          <p className="font-medium">Windows long-path risk</p>
          <p className="mt-0.5 text-muted">
            The storage root path is long enough that nested files may exceed the Windows MAX_PATH limit. Consider moving the storage
            root to a shorter path.
          </p>
        </HealthNote>
      ) : null}
      <HealthRows rows={rows} className="mt-5" />
    </HealthSection>
  );
}

const REPAIR_STATUS_TEXT: Record<string, (repair: NonNullable<HealthCheckResponse['database']['startup_index_repair']>) => string> = {
  noop: () => 'No eligible missing indexes',
  created: (repair) => `Created ${repair.created.length} missing ${repair.created.length === 1 ? 'index' : 'indexes'}`,
  skipped: () => 'Skipped: no safely repairable missing indexes',
  failed: () => 'Incomplete: no index creation committed',
};

export function HealthDatabaseSection({ health }: { health: HealthCheckResponse }) {
  const database = health.database;
  const repair = database.startup_index_repair;
  const diagnostics = database.schema_diagnostics;
  const supported =
    database.schema_version !== null && database.schema_version !== undefined &&
    database.schema_version === database.latest_supported_schema_version;
  const schemaStatus: HealthCheckStatus =
    database.schema_version === null || database.schema_version === undefined ? 'error' : supported ? 'ok' : 'warning';
  const rows: HealthRowDef[] = [
    {
      label: 'Schema version',
      value: database.schema_version === null || database.schema_version === undefined ? 'unknown' : String(database.schema_version),
      status: schemaStatus,
    },
    { label: 'Latest supported', value: database.latest_supported_schema_version },
  ];
  if (database.path) {
    rows.push({
      label: 'File',
      value: database.path,
      mono: true,
      copyValue: database.path,
      copyLabel: 'Copy path, database file',
    });
  }
  if (database.journal_mode) rows.push({ label: 'Journal mode', value: database.journal_mode });
  if (database.size_bytes !== undefined) rows.push({ label: 'Size', value: formatByteSize(database.size_bytes) });
  for (const table of database.tables ?? []) {
    rows.push({ label: `Table ${table.name}`, value: `${table.rows.toLocaleString()} rows`, mono: true });
  }
  const repairText = repair ? (REPAIR_STATUS_TEXT[repair.status]?.(repair) ?? 'Unavailable') : 'Unavailable';
  const repairStatus: HealthCheckStatus = !repair || repair.status === 'failed' || repair.skipped.length > 0 ? 'warning' : 'ok';
  rows.push({ label: 'Startup index repair', value: repairText, status: repairStatus });
  if (repair?.backup_path) {
    rows.push({
      label: 'Pre-repair recovery backup',
      value: repair.backup_path,
      mono: true,
      copyValue: repair.backup_path,
      copyLabel: 'Copy path, pre-repair recovery backup',
    });
  }
  return (
    <section data-section-id="diagnostics-database">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-body-ui leading-body-ui font-semibold text-default">Database</h2>
          <p className="mt-0.5 text-body-ui text-muted">SQLite schema version, startup index repair, and read-only checks.</p>
        </div>
      </div>
      {database.schema_version_error ? (
        <HealthNote severity="error">
          <p className="font-medium">Couldn&apos;t read schema version</p>
          <p className="mt-0.5 text-muted">{database.schema_version_error}</p>
        </HealthNote>
      ) : null}
      {database.error && !database.schema_version_error ? (
        <HealthNote severity="error">
          <p className="font-medium">Database check failed</p>
          <p className="mt-0.5 text-muted">{database.error}</p>
        </HealthNote>
      ) : null}
      <HealthRows rows={rows} className="mt-5" />
      <div className="mt-3 text-body-small" data-selectable="true">
        {repair ? (
          <div className="mb-3">
            <p className="text-muted">
              Index repair runs only at startup, separately from migrations. Check again only refreshes read-only diagnostics.{' '}
              {repair.excluded_count} canonical indexes are outside automatic repair coverage.
            </p>
            {repair.error ? (
              <HealthNote severity="warning">
                <p className="font-medium">Startup index repair incomplete</p>
                <p className="mt-0.5 text-muted">{repair.error} Include these details when reporting a problem.</p>
              </HealthNote>
            ) : null}
            {repair.created.length > 0 ? (
              <ul aria-label="Indexes created at startup" className="mt-2 list-disc space-y-1 break-words pl-5">
                {repair.created.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : null}
            {repair.skipped.length > 0 ? (
              <ul aria-label="Skipped index repairs" className="mt-2 list-disc space-y-1 break-words pl-5">
                {repair.skipped.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        {!diagnostics || !diagnostics.complete ? (
          <HealthNote severity="warning">
            <p className="font-medium">Limited schema checks incomplete</p>
            <p className="mt-0.5 text-muted">
              {diagnostics?.error ?? 'Schema diagnostics are unavailable.'} Use Check again to retry.
            </p>
          </HealthNote>
        ) : diagnostics.findings.length > 0 ? (
          <HealthNote severity="warning">
            <p className="font-medium">Differences found by limited checks</p>
            <p className="mt-0.5 text-muted">
              These warnings do not prove incompatibility. These checks do not perform repairs. Include these details when reporting a
              problem.
            </p>
          </HealthNote>
        ) : (
          <p>No issues found by limited checks</p>
        )}
        {diagnostics && diagnostics.findings.length > 0 ? (
          <ul aria-label="Schema findings" className="mt-2 list-disc space-y-1 break-words pl-5">
            {diagnostics.findings.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : null}
        {diagnostics?.not_verified[0] ? <p className="mt-2 text-muted">{diagnostics.not_verified[0]}</p> : null}
        {diagnostics && diagnostics.not_verified.length > 1 ? (
          <div className="mt-2">
            <CollapsibleBlock
              id="diagnostics-not-verified"
              label="Indexes outside comparison coverage"
              text={diagnostics.not_verified.slice(1).join('\n')}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function HealthSelectedSessionSection({
  sessionId,
  session,
  result,
  error,
  isLoading,
}: {
  sessionId: string;
  session: SessionMetadata | null | undefined;
  result: SessionCheckResult | null;
  error: string | null;
  isLoading: boolean;
}) {
  const check = buildSessionHealth(session ?? { id: sessionId, executionLocation: 'local' }, result, error, isLoading);
  const rows: HealthRowDef[] = [
    { label: 'Session target', value: check.target },
    {
      label: 'Transport',
      value: check.transport,
      status: check.transportStatus ?? undefined,
      copyValue: check.transportError ?? undefined,
      copyLabel: check.transportError ? 'Copy session health error' : undefined,
    },
    { label: 'Backend state', value: check.backendState },
    { label: 'Recorded session state', value: check.recordedState },
    { label: 'Recovery action', value: check.recoveryAction, status: check.status ?? undefined },
  ];
  return (
    <HealthSection
      sectionId="diagnostics-selected-session"
      title="Selected session"
      description="Session-specific transport and recorded state."
      trailing={check.status ? <HealthStatusBadge ok={check.status === 'ok'} /> : null}
    >
      <HealthRows rows={rows} className="mt-5" />
    </HealthSection>
  );
}

export function HealthLogsSection({ refreshKey }: { refreshKey: number }) {
  const [files, setFiles] = useState<AppLogFileInfo[]>([]);
  const [selectedPid, setSelectedPid] = useState<number | null>(null);
  const [level, setLevel] = useState<'all' | 'error' | 'warn' | 'info' | 'debug'>('all');
  const [lines, setLines] = useState<string[]>([]);
  const [filesLoading, setFilesLoading] = useState(true);
  const [logsLoading, setLogsLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setFilesLoading(true);
    wsInvoke<AppLogFileInfo[]>(DIAGNOSTICS_COMMANDS.getLogFiles)
      .then((list) => {
        if (cancelled) return;
        setFiles(list);
        setSelectedPid((current) => {
          if (current !== null && list.some((item) => item.pid === current)) return current;
          return list.find((item) => item.is_current)?.pid ?? list[0]?.pid ?? null;
        });
      })
      .catch((err) => {
        if (cancelled) return;
        showToast({ title: "Couldn't load application log files", description: String(err), type: 'error' });
      })
      .finally(() => {
        if (!cancelled) setFilesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  useEffect(() => {
    if (selectedPid === null) {
      setLines([]);
      return;
    }
    let cancelled = false;
    setLogsLoading(true);
    wsInvoke<string[]>(DIAGNOSTICS_COMMANDS.getAppLogs, { pid: selectedPid, lines: 500 })
      .then((result) => {
        if (!cancelled) setLines(result);
      })
      .catch((err) => {
        if (cancelled) return;
        setLines([]);
        showToast({ title: "Couldn't load application logs", description: String(err), type: 'error' });
      })
      .finally(() => {
        if (!cancelled) setLogsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedPid, refreshKey]);

  const currentFile = files.find((file) => file.pid === selectedPid) ?? null;
  const filtered = useMemo(() => filterLogLines(lines, level), [lines, level]);
  const runLabel = (file: AppLogFileInfo): string => {
    const idLabel = file.id_kind === 'instance' ? 'Instance' : 'PID';
    return `${idLabel} ${file.pid}${file.is_current ? ' (current)' : ''} — ${formatByteSize(file.size_bytes)}`;
  };

  return (
    <section data-section-id="diagnostics-logs">
      <div className="flex flex-col gap-3 @xl:flex-row @xl:items-center @xl:justify-between @xl:gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-body-ui leading-body-ui font-semibold text-default">Logs</h2>
          <p className="mt-0.5 text-body-ui text-muted">Application log files.</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2">
          {files.length > 0 ? (
            <div className="flex items-center gap-2">
              <span className="text-body-small text-muted">Run:</span>
              <select
                aria-label="Select run"
                className="h-7 rounded-medium border border-default bg-default px-2 text-body-small text-default"
                value={selectedPid ?? ''}
                onChange={(event) => setSelectedPid(Number(event.target.value))}
              >
                {files.map((file) => (
                  <option key={file.pid} value={file.pid}>
                    {runLabel(file)}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            <span className="text-body-small text-muted">Level:</span>
            <select
              aria-label="Filter by level"
              className="h-7 rounded-medium border border-default bg-default px-2 text-body-small text-default"
              value={level}
              onChange={(event) => setLevel(event.target.value as typeof level)}
            >
              <option value="all">All</option>
              <option value="error">Error</option>
              <option value="warn">Warn</option>
              <option value="info">Info</option>
              <option value="debug">Debug</option>
            </select>
          </div>
        </div>
      </div>
      {currentFile ? (
        <HealthRows
          className="mt-5"
          data-testid="diagnostics-log-path"
          rows={[
            {
              label: 'Log file',
              value: currentFile.path,
              mono: true,
              copyValue: currentFile.path,
              copyLabel: 'Copy path, log file',
            },
          ]}
        />
      ) : null}
      {filesLoading || (selectedPid !== null && logsLoading) ? (
        <div className="mt-5 flex items-center gap-2 text-body-small text-muted">
          <SpinnerIcon size={14} />
          Loading logs…
        </div>
      ) : filtered.length === 0 ? (
        <p className="mt-5 text-body-small text-muted">No log entries found.</p>
      ) : (
        <ScrollableText
          text={filtered.join('\n')}
          aria-label="Application logs"
          className="mt-5"
          data-testid="diagnostics-log-viewer"
        />
      )}
    </section>
  );
}

export function HealthRawDataSection({
  jsonSnapshot,
  getCopyText,
}: {
  jsonSnapshot: string;
  getCopyText: () => Promise<string>;
}) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    const text = await getCopyText();
    const ok = await copyValue(text, () => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    }, "Couldn't copy the diagnostics snapshot.");
    if (!ok) return;
  };
  return (
    <section data-section-id="diagnostics-raw">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-body-ui leading-body-ui font-semibold text-default">Raw data</h2>
          <p className="mt-0.5 text-body-ui text-muted">Raw health check response as JSON.</p>
        </div>
        <button
          type="button"
          aria-label="Copy raw data"
          title={copied ? 'Copied' : 'Copy raw data'}
          onClick={() => void handleCopy()}
          className="inline-flex size-7 items-center justify-center rounded-medium text-muted hover:bg-button-invisible-hover hover:text-default"
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <ScrollableText text={jsonSnapshot} aria-label="Raw diagnostics JSON" className="mt-5" />
    </section>
  );
}

export interface HealthComponentsGridProps {
  health: HealthCheckResponse;
  appState?: unknown;
  remote?: HealthReportRemote;
  onSignIn?: () => void;
}

export function HealthComponentsGrid({ health, appState, remote, onSignIn }: HealthComponentsGridProps) {
  return (
    <>
      <HealthOverviewSection health={health} onSignIn={onSignIn} />
      <HealthAuthenticationSection health={health} />
      <HealthApplicationSection health={health} appState={appState} />
      <HealthRemoteSection
        localProtocolVersion={remote?.localProtocolVersion}
        copilotdPinnedVersion={remote?.copilotdPinnedVersion}
      />
      <HealthEnvironmentSection health={health} />
      <HealthGitCliSection health={health} />
      <HealthStorageSection health={health} />
      <HealthDatabaseSection health={health} />
    </>
  );
}

export { HealthRows, HealthRow };

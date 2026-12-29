import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  type ExpInspectorRow,
  type ExpInspectorSnapshot,
  type ExperimentInputBehavior,
  type ExperimentResolutionSource,
  type ExperimentUserConfigurable,
} from '@shared/domain/flags';
import { featureFlagStore, useFeatureFlagStore } from '@/stores/featureFlagStore';
import { trackSettingChanged } from '@/lib/telemetry';
import {
  AlertIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  InfoIcon,
  SearchIcon,
} from './icons';
import {
  Button,
  EmptyState,
  EmptyStateActions,
  EmptyStateDescription,
  EmptyStateIcon,
  EmptyStateTitle,
  SettingsRow,
  SettingsSection,
  TextInput,
  cx,
} from './primitives';

const INSPECTOR_META = {
  id: 'exp-flags-inspector',
  title: 'ExP flags',
  description: 'Inspect App ExP assignments and temporarily override their boolean input.',
  keywords: 'exp flags experiments assignments treatment temporary override force on off baseline hidden',
};

const VIEW_TABS: Record<'flags' | 'policies', string> = {
  flags: 'ExP flags',
  policies: 'Enterprise managed settings',
};

type ViewTab = keyof typeof VIEW_TABS;
type OverrideChoice = 'default' | 'on' | 'off';

const OVERRIDE_OPTIONS: Array<{ value: OverrideChoice; label: string }> = [
  { value: 'default', label: 'Use ExP/default' },
  { value: 'on', label: 'Force on' },
  { value: 'off', label: 'Force off' },
];

const BASELINE_SOURCE_LABELS: Record<ExperimentResolutionSource, string> = {
  response: 'ExP assignment',
  environment: 'Environment',
  unresolved_safety: 'Awaiting assignment (safety fallback)',
  expired_safety: 'Expired assignment (safety fallback)',
};

const INPUT_RULES: Record<ExperimentInputBehavior, string> = {
  Override: 'An ExP input replaces the saved preference or local default when present.',
  EnableOnly: 'An On ExP input can enable the feature. An Off input cannot turn off an enabled local preference or default.',
  DisableOnly: 'An Off ExP input can disable the feature. An On input cannot enable a locally disabled feature or bypass a remote safety veto.',
};

const SAVED_CHOICE_RULE = 'An ExP input replaces the local default when present. A saved preference takes precedence.';

const SAVED_SETTING_ACCESS: Record<ExperimentUserConfigurable, string> = {
  Override: 'Override',
  EnableOnly: 'EnableOnly',
  DisableOnly: 'DisableOnly',
  none: 'Not user configurable',
};

function describeOnOff(value: boolean): string {
  return value ? 'On' : 'Off';
}

function isTab(value: string): value is ViewTab {
  return value === 'flags' || value === 'policies';
}

function InspectorDetailItem({
  label,
  children,
  selectable,
}: {
  label: string;
  children: ReactNode;
  selectable?: boolean;
}) {
  return (
    <div className="contents">
      <dt className="font-medium text-default">{label}</dt>
      <dd className={selectable ? 'min-w-0 break-all' : 'min-w-0 wrap-anywhere'} data-selectable={selectable ? 'true' : undefined}>
        {children}
      </dd>
    </div>
  );
}

interface InspectorRowProps {
  row: ExpInspectorRow;
  pending: boolean;
  onSetOverride: (id: string, value: boolean | null) => void;
}

function InspectorRow({ row, pending, onSetOverride }: InspectorRowProps) {
  const { experiment, baseline, temporaryOverride, explanation, applicability, savedChoiceWins } = row;
  const name = experiment.name || experiment.id;
  const detailId = useId();
  const descriptionId = useId();
  const [expanded, setExpanded] = useState(false);
  const choice: OverrideChoice = temporaryOverride === null ? 'default' : temporaryOverride ? 'on' : 'off';
  const choiceLabel = OVERRIDE_OPTIONS.find((option) => option.value === choice)?.label ?? '';
  const hasTemporary = temporaryOverride !== null;
  const differsFromEffective = hasTemporary && temporaryOverride !== experiment.enabled;
  const baselineText = baseline.value === null ? 'unassigned' : describeOnOff(baseline.value);
  const sourceSuffix = baseline.source
    ? ` · ${BASELINE_SOURCE_LABELS[baseline.source]}`
    : baseline.value === null
      ? ''
      : ' · No assignment source';
  const savedAccess = SAVED_SETTING_ACCESS[experiment.userConfigurable] ?? SAVED_SETTING_ACCESS.none;

  const description = (
    <>
      <span className="block">
        Effective <span className="font-medium">{describeOnOff(experiment.enabled)}</span> · Baseline {baselineText}
        {sourceSuffix}
      </span>
      {differsFromEffective ? (
        <span className="mt-1 flex items-start gap-1.5 text-default">
          <AlertIcon className="mt-0.5 size-4 shrink-0 text-attention" />
          <span>
            Feature remains {describeOnOff(experiment.enabled)}. {explanation}
          </span>
        </span>
      ) : (
        <span className="mt-1 block">{explanation}</span>
      )}
      {hasTemporary ? (
        <span id={detailId} className="mt-1 block text-body-small">
          {applicability}
        </span>
      ) : null}
    </>
  );

  const control = (
    <select
      aria-label={`${name}, ${choiceLabel}`}
      aria-describedby={hasTemporary ? detailId : `${detailId} ${descriptionId}`}
      aria-disabled={pending}
      disabled={pending}
      value={choice}
      className="h-7 w-full rounded-medium border border-muted bg-default px-2 text-body-small text-default @md:w-44"
      onChange={(event) => {
        const next = event.target.value;
        if (pending || !isOverrideChoice(next)) return;
        const nextValue = next === 'default' ? null : next === 'on';
        trackSettingChanged(`exp_inspector.${experiment.id}`, next, { source: 'pointer' });
        onSetOverride(experiment.id, nextValue);
      }}
    >
      {OVERRIDE_OPTIONS.map((option) => (
        <option key={option.value} value={option.value} disabled={pending}>
          {option.label}
        </option>
      ))}
    </select>
  );

  return (
    <li className="min-w-0 py-4 first:pt-0">
      <SettingsRow
        title={<span className="font-semibold">{name}</span>}
        description={description}
        controlAlignment="start"
      >
        {control}
      </SettingsRow>
      <div className="mt-2 flex min-w-0 flex-col gap-2">
        <button
          type="button"
          aria-label={`Details for ${name}`}
          aria-expanded={expanded}
          className="flex items-center gap-1 self-start rounded-small text-body-small font-medium text-muted focus-visible:outline-2 focus-visible:outline-focus-default"
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? <ChevronDownIcon size={12} aria-hidden="true" /> : <ChevronRightIcon size={12} aria-hidden="true" />}
          Details
        </button>
        {expanded ? (
          <div id={detailId} className="space-y-3 pl-5 text-body-small text-muted">
            <div>
              <h4 className="font-semibold text-default">Why this state</h4>
              <p>{explanation}</p>
              {!hasTemporary && baseline.value === null && experiment.explicitOverride === null ? (
                <p className="mt-1">No ExP assignment or saved override. Local default is {describeOnOff(experiment.localDefaultOn)}.</p>
              ) : null}
            </div>
            <div>
              <h4 className="font-semibold text-default">When changes apply</h4>
              <p id={descriptionId}>{applicability}</p>
            </div>
            <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
              <InspectorDetailItem label="Baseline ExP">
                {baseline.value === null ? 'No assignment' : describeOnOff(baseline.value)}
              </InspectorDetailItem>
              <InspectorDetailItem label="Saved preference">
                {experiment.explicitOverride === null ? 'No saved override' : describeOnOff(experiment.explicitOverride)}
              </InspectorDetailItem>
              <InspectorDetailItem label="Local default">{describeOnOff(experiment.localDefaultOn)}</InspectorDetailItem>
              <InspectorDetailItem label="ExP input rule">{savedChoiceWins ? SAVED_CHOICE_RULE : INPUT_RULES[baseline.behavior]}</InspectorDetailItem>
            </dl>
            <div>
              <h4 className="mb-1 font-medium">Technical details</h4>
              <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
                <InspectorDetailItem label="Flag ID" selectable>
                  <code>{experiment.id}</code>
                </InspectorDetailItem>
                <InspectorDetailItem label="ExP key" selectable>
                  <code>{baseline.key}</code>
                </InspectorDetailItem>
                <InspectorDetailItem label="Experimental list">
                  {experiment.displayed ? 'Listed when accessible' : 'Hidden'}
                </InspectorDetailItem>
                <InspectorDetailItem label="Saved setting access">{savedAccess}</InspectorDetailItem>
                <InspectorDetailItem label="Parent flag" selectable>
                  {experiment.parentId ?? 'None'}
                </InspectorDetailItem>
              </dl>
            </div>
          </div>
        ) : null}
      </div>
    </li>
  );
}

function isOverrideChoice(value: string): value is OverrideChoice {
  return value === 'default' || value === 'on' || value === 'off';
}

function ExpFlagsPane() {
  const inspector = useFeatureFlagStore((state) => state.inspector);
  const error = useFeatureFlagStore((state) => state.error);
  const [query, setQuery] = useState('');
  const [pending, setPending] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const announcementTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const announce = useCallback((message: string) => {
    setAnnouncement(message);
    if (announcementTimer.current) clearTimeout(announcementTimer.current);
    announcementTimer.current = setTimeout(() => setAnnouncement(''), 4000);
  }, []);

  useEffect(() => () => {
    if (announcementTimer.current) clearTimeout(announcementTimer.current);
  }, []);

  const refreshInspector = useCallback(async () => {
    try {
      await featureFlagStore.getState().loadInspector();
    } catch {
      /* error surfaced through store state */
    }
  }, []);

  useEffect(() => {
    void refreshInspector();
  }, [refreshInspector]);

  const rows = inspector?.rows ?? [];
  const normalizedQuery = query.trim().toLowerCase();
  const visibleRows = useMemo(
    () =>
      rows.filter((row) => {
        const { experiment, baseline } = row;
        return [experiment.name, experiment.id, baseline.key].some((value) => value.toLowerCase().includes(normalizedQuery));
      }),
    [normalizedQuery, rows],
  );
  const activeOverrideCount = rows.filter((row) => row.temporaryOverride !== null).length;

  const runWithPending = useCallback(
    async (action: () => Promise<void>, successMessage?: (inspector: ExpInspectorSnapshot | null) => string | null) => {
      if (pending) return;
      setPending(true);
      try {
        await action();
        const latest = featureFlagStore.getState().inspector;
        if (successMessage) {
          const message = successMessage(latest);
          if (message) announce(message);
        }
      } catch (actionError) {
        announce(actionError instanceof Error ? actionError.message : 'Could not update ExP overrides.');
      } finally {
        setPending(false);
      }
    },
    [announce, pending],
  );

  const handleSetOverride = (id: string, value: boolean | null) =>
    void runWithPending(
      () => featureFlagStore.getState().setTemporaryOverride(id, value),
      (latest) => {
        const row = latest?.rows.find((item) => item.experiment.id === id);
        if (!row) return null;
        return `${row.experiment.name || id}: effective ${describeOnOff(row.experiment.enabled)}. ${row.explanation}`;
      },
    );

  const handleClearOverrides = () =>
    void runWithPending(
      () => featureFlagStore.getState().clearTemporaryOverrides(),
      () => (activeOverrideCount > 0 ? 'Temporary ExP overrides cleared.' : null),
    );

  const handleRetry = () => {
    void runWithPending(async () => {
      await refreshInspector();
    }).then(() => {});
    announce('Refreshing ExP state.');
  };

  const clearButtonTitle = pending ? 'An ExP update is pending.' : activeOverrideCount === 0 ? 'No temporary overrides to clear.' : undefined;
  const baselineAccount = inspector?.accountId ?? 'No active ExP account';
  const resolutionText = inspector?.resolved ? 'Assignment attempt complete' : 'Awaiting assignments';
  const countText = pending
    ? 'Updating temporary ExP inputs...'
    : `${activeOverrideCount === 0 ? 'No' : activeOverrideCount} active ${activeOverrideCount === 1 ? 'override' : 'overrides'}`;

  return (
    <div className="min-w-0">
      <p className="text-body-ui text-muted">
        Force App ExP inputs on or off while testing. Overrides change ExP input only; platform, access, parent, policy, consent, and remote safety gates still apply.
      </p>
      <div className="mt-4 flex items-start gap-3 rounded-medium border border-muted bg-muted p-3">
        <InfoIcon className="mt-0.5 size-4 shrink-0 text-muted" />
        <div className="min-w-0">
          <p className="text-body-ui text-default">
            Temporary for this running app. Shared across windows and accounts. Cleared when the app restarts.
          </p>
          <p className="mt-1 wrap-anywhere text-body-small text-muted" data-selectable="true">
            Baseline account: {baselineAccount} · {resolutionText}. Overrides are not account-scoped. Existing sessions may keep captured capabilities.
          </p>
        </div>
      </div>
      <div data-settings-header className="sticky -top-6 z-20 -ml-5 pl-5 pt-6 pb-3 bg-overlay backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-48 flex-1">
            <TextInput
              ref={searchRef}
              aria-label="Search ExP flags"
              placeholder={`Filter ${rows.length} flags by name, ID, or ExP key…`}
              leadingVisual={<SearchIcon size={16} />}
              value={query}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <Button
            size="small"
            aria-disabled={pending || activeOverrideCount === 0 || undefined}
            title={clearButtonTitle}
            onClick={handleClearOverrides}
          >
            Clear all overrides
          </Button>
        </div>
        <p className="mt-2 text-body-small text-muted">{countText}</p>
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {announcement}
        </div>
      </div>
      {error ? (
        <div className="mb-4 flex flex-wrap items-start gap-x-3 gap-y-2 rounded-medium border border-danger-muted bg-danger-muted p-3">
          <AlertIcon className="mt-0.5 size-4 shrink-0 text-danger" />
          <p data-selectable="true" className="min-w-0 flex-1 text-body-ui text-default">
            {error} Retry to refresh the current state.
          </p>
          <Button size="small" onClick={handleRetry}>
            Retry
          </Button>
        </div>
      ) : null}
      {inspector ? (
        visibleRows.length > 0 ? (
          <ul role="list" aria-label="ExP flags" className="flex min-w-0 flex-col divide-y divide-muted">
            {visibleRows.map((row) => (
              <InspectorRow key={row.experiment.id} row={row} pending={pending} onSetOverride={handleSetOverride} />
            ))}
          </ul>
        ) : (
          <EmptyState size="small" border={false}>
            <EmptyStateIcon icon={SearchIcon} />
            <EmptyStateTitle>No matching ExP flags</EmptyStateTitle>
            <EmptyStateDescription>Try a name, flag ID, or ExP key.</EmptyStateDescription>
            <EmptyStateActions>
              <Button
                size="small"
                onClick={() => {
                  setQuery('');
                  searchRef.current?.focus();
                }}
              >
                Clear search
              </Button>
            </EmptyStateActions>
          </EmptyState>
        )
      ) : error ? null : (
        <p className="text-body-ui text-muted">Loading ExP flags...</p>
      )}
    </div>
  );
}

function ManagedPoliciesPane() {
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  const handleCheckAgain = () => {
    setChecking(true);
    setTimeout(() => {
      setChecking(false);
      setCheckedAt(null);
      setAnnouncement("Couldn't check enterprise managed settings.");
    }, 200);
  };

  const statusText = checking
    ? 'Checking enterprise managed settings…'
    : 'The app can\'t check enterprise managed settings for this account.';

  return (
    <div className="flex min-w-0 flex-col gap-9">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
          <p className="min-w-0 flex-1 text-body-ui text-muted">
            {statusText}
            {checkedAt ? (
              <>
                {' '}
                Checked at <time dateTime={new Date(checkedAt).toISOString()}>{new Date(checkedAt).toLocaleString()}</time>.
              </>
            ) : null}
          </p>
          <Button size="small" disabled={checking} onClick={handleCheckAgain}>
            Check again
          </Button>
        </div>
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {announcement}
        </div>
      </div>
    </div>
  );
}

export interface ExpFlagsSettingsProps {
  className?: string;
  pendingSectionId?: string | null;
  onPendingSectionConsumed?: () => void;
}

export function ExpFlagsSettings({ className, pendingSectionId, onPendingSectionConsumed }: ExpFlagsSettingsProps) {
  const isManagedSettingsEnabled = useFeatureFlagStore((state) => state.isEnabled('managed_settings_ui'));
  const [activeTab, setActiveTab] = useState<ViewTab>('flags');
  const tablistId = useId();

  useEffect(() => {
    if (pendingSectionId && pendingSectionId.startsWith(`${INSPECTOR_META.id}:`)) {
      setActiveTab('flags');
      onPendingSectionConsumed?.();
    }
  }, [onPendingSectionConsumed, pendingSectionId]);

  if (!isManagedSettingsEnabled) {
    return (
      <SettingsSection meta={INSPECTOR_META} renderHeader={false} className={className}>
        <ExpFlagsPane />
      </SettingsSection>
    );
  }

  const tabs = Object.keys(VIEW_TABS).filter(isTab);

  return (
    <div className={cx('flex min-w-0 flex-col gap-6', className)}>
      <div role="tablist" aria-label="ExP and settings views" aria-labelledby={tablistId} className="inline-flex items-center gap-1 self-start rounded-medium border border-muted bg-muted p-0.5 text-body-small">
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            aria-controls={`${tablistId}-${tab}`}
            className={cx('rounded-small px-2 py-1 font-medium', activeTab === tab ? 'bg-default text-default' : 'text-muted hover:text-default')}
            onClick={() => setActiveTab(tab)}
          >
            {VIEW_TABS[tab]}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={VIEW_TABS[activeTab]} id={`${tablistId}-${activeTab}`} className="min-w-0">
        {activeTab === 'flags' ? (
          <SettingsSection meta={INSPECTOR_META} renderHeader={false}>
            <ExpFlagsPane />
          </SettingsSection>
        ) : (
          <ManagedPoliciesPane />
        )}
      </div>
    </div>
  );
}

export default ExpFlagsSettings;

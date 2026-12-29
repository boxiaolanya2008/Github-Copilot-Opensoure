import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  FEATURE_FLAG_GROUP_LABELS,
  FEATURE_FLAG_GROUP_ORDER,
  type FeatureFlagGroup,
  type FeatureFlagRecord,
} from '@shared/domain/flags';
import { featureFlagStore, useFeatureFlagStore } from '@/stores/featureFlagStore';
import { trackSettingChanged } from '@/lib/telemetry';
import { promptExperimentRestart } from './experimentRestartPrompt';
import { CloseIcon, NoExperimentsIcon, RestartIcon, SearchIcon } from './icons';
import {
  Button,
  EmptyState,
  EmptyStateActions,
  EmptyStateDescription,
  EmptyStateIcon,
  EmptyStateTitle,
  IconButton,
  SettingsRow,
  SettingsSection,
  Switch,
  TextInput,
  cx,
} from './primitives';

const SECTION_META = {
  id: 'experimental-experiments',
  title: 'Experiments',
  keywords: 'experiments features beta preview early access feature flags',
};

function highlightMatch(text: string, query: string): ReactNode {
  if (!query) return text;
  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  const index = lowerText.indexOf(lowerQuery);
  if (index === -1) return text;
  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded-small bg-accent-muted text-accent">{text.slice(index, index + query.length)}</mark>
      {text.slice(index + query.length)}
    </>
  );
}

function ExperimentsLoadingIndicator({ className }: { className?: string }) {
  return (
    <div role="status" aria-label="Loading experiments…" className={cx('flex items-center gap-2 text-body-small text-muted', className)}>
      <span className="inline-block size-4 shrink-0 animate-spin rounded-full border-2 border-muted border-t-default" aria-hidden="true" />
      <span>Loading experiments…</span>
    </div>
  );
}

function ResetExperimentsButton() {
  const resetAll = useFeatureFlagStore((state) => state.resetAll);
  const hasOverrides = useFeatureFlagStore((state) => state.flags.some((flag) => flag.overridden));
  if (!hasOverrides) return null;
  return (
    <IconButton
      aria-label="Reset experiments to defaults"
      description="Reset experiments to defaults"
      size="small"
      onClick={() => void resetAll().catch(() => {})}
      icon={<RestartIcon size={16} />}
    />
  );
}

interface FeatureFlagRowProps {
  flag: FeatureFlagRecord;
  searchQuery: string;
  saving: boolean;
}

function FeatureFlagRow({ flag, searchQuery, saving }: FeatureFlagRowProps) {
  const handleToggle = useCallback(async () => {
    const next = !flag.value;
    try {
      await featureFlagStore.getState().setFlag(flag.id, next);
    } catch {
      return;
    }
    trackSettingChanged(`feature_flag.${flag.id}`, next ? 'enabled' : 'disabled', {
      source: 'experimental_settings',
      experiment_group: flag.group,
      requires_restart: String(flag.requiresRestart),
    });
    if (flag.requiresRestart) promptExperimentRestart(flag.id, flag.name);
  }, [flag]);

  const description = (
    <>
      {highlightMatch(flag.description, searchQuery)}
      {flag.requiresRestart ? (
        <span className="block text-body-small text-muted">Takes effect after restarting the app.</span>
      ) : null}
    </>
  );

  return (
    <div
      data-experiment-id={flag.id}
      data-experiment-group={flag.group}
      data-experiment-visibility="all_users"
      data-platform-supported="true"
    >
      <SettingsRow title={highlightMatch(flag.name, searchQuery)} description={description} onClickTitle={() => void handleToggle()}>
        <Switch
          label={flag.name}
          size="small"
          checked={flag.value}
          disabled={saving}
          onCheckedChange={() => void handleToggle()}
        />
      </SettingsRow>
    </div>
  );
}

export interface ExperimentsSettingsProps {
  className?: string;
  pendingSectionId?: string | null;
}

export function ExperimentsSettings({ className, pendingSectionId }: ExperimentsSettingsProps) {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const flags = useFeatureFlagStore((state) => state.flags);
  const loaded = useFeatureFlagStore((state) => state.loaded);
  const loading = useFeatureFlagStore((state) => state.loading);
  const error = useFeatureFlagStore((state) => state.error);
  const pending = useFeatureFlagStore((state) => state.pending);

  const [query, setQuery] = useState('');
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    if (!loaded) void featureFlagStore.getState().refresh();
  }, [loaded]);

  useEffect(() => {
    if (pendingSectionId && pendingSectionId.startsWith(`${SECTION_META.id}:`)) {
      setQuery('');
      searchInputRef.current?.focus();
    }
  }, [pendingSectionId]);

  const normalizedQuery = query.toLowerCase().trim();

  const visibleFlags = useMemo(() => {
    if (!normalizedQuery) return flags;
    return flags.filter(
      (flag) =>
        flag.id.toLowerCase() === normalizedQuery ||
        flag.name.toLowerCase().includes(normalizedQuery) ||
        flag.description.toLowerCase().includes(normalizedQuery) ||
        FEATURE_FLAG_GROUP_LABELS[flag.group].toLowerCase().includes(normalizedQuery),
    );
  }, [flags, normalizedQuery]);

  const groupedFlags = useMemo(() => {
    const map = new Map<FeatureFlagGroup, FeatureFlagRecord[]>();
    for (const flag of visibleFlags) {
      const list = map.get(flag.group) ?? [];
      list.push(flag);
      map.set(flag.group, list);
    }
    return map;
  }, [visibleFlags]);

  const presentGroups = useMemo(
    () => FEATURE_FLAG_GROUP_ORDER.filter((group) => groupedFlags.has(group)),
    [groupedFlags],
  );

  const searchAnnouncement = normalizedQuery ? `${visibleFlags.length} ${visibleFlags.length === 1 ? 'experiment' : 'experiments'}` : '';
  useEffect(() => {
    if (!searchAnnouncement) {
      setAnnouncement('');
      return undefined;
    }
    const timer = setTimeout(() => setAnnouncement(searchAnnouncement), 400);
    return () => clearTimeout(timer);
  }, [searchAnnouncement]);

  const emptyState = loaded && visibleFlags.length === 0 ? (
    <EmptyState size="small" border={false}>
      <EmptyStateIcon icon={NoExperimentsIcon} />
      <EmptyStateTitle>No experiments found</EmptyStateTitle>
      <EmptyStateDescription>No experiments match your current filters.</EmptyStateDescription>
      <EmptyStateActions>
        <Button size="small" onClick={() => setQuery('')}>
          Clear filters
        </Button>
      </EmptyStateActions>
    </EmptyState>
  ) : null;

  return (
    <SettingsSection meta={SECTION_META} renderHeader={false} className={cx(className)}>
      <h2 className="sr-only" data-section-heading tabIndex={-1}>
        {SECTION_META.title}
      </h2>
      <p className="text-body-ui text-muted">
        Early-access features that may change or be removed. Help shape the product by trying them out and sharing feedback.
      </p>
      <div data-settings-header className="sticky -top-6 z-20 -ml-5 pl-5 pt-6 pb-3 bg-overlay backdrop-blur-md">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <TextInput
              ref={searchInputRef}
              placeholder={`Filter ${flags.length} experiments…`}
              aria-label="Filter experiments"
              leadingVisual={<SearchIcon size={16} />}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
            />
            {query ? (
              <button
                type="button"
                className="absolute top-1/2 right-1.5 -translate-y-1/2 flex items-center justify-center rounded-full p-0.5 text-muted transition-colors hover:text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                onClick={() => setQuery('')}
                aria-label="Clear filter"
              >
                <CloseIcon size={14} />
              </button>
            ) : null}
          </div>
          <ResetExperimentsButton />
        </div>
        <div aria-live="polite" className="sr-only" data-testid="experiments-announce-polite">
          {announcement}
        </div>
      </div>
      {error ? (
        <p className="mt-2 text-body-ui text-danger" role="alert">
          {error}
        </p>
      ) : null}
      {loading && !loaded ? <ExperimentsLoadingIndicator className="mt-4" /> : null}
      <div className="mt-4 flex flex-col gap-6">
        {emptyState}
        {loaded
          ? presentGroups.map((group) => {
              const headingId = `experiment-group-${group}`;
              const groupFlags = groupedFlags.get(group) ?? [];
              return (
                <div key={group}>
                  <h2 id={headingId} className="text-body-ui leading-body-ui font-semibold text-default">
                    {highlightMatch(FEATURE_FLAG_GROUP_LABELS[group], normalizedQuery)}
                  </h2>
                  <ul role="list" aria-labelledby={headingId} className="mt-2 flex flex-col gap-3">
                    {groupFlags.map((flag) => (
                      <li key={flag.id}>
                        <FeatureFlagRow flag={flag} searchQuery={normalizedQuery} saving={pending[flag.id] === true} />
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })
          : null}
      </div>
    </SettingsSection>
  );
}

export default ExperimentsSettings;

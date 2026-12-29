import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  AUDIENCE_LABELS,
  EXPERIMENT_GROUP_LABELS,
  EXPERIMENT_GROUP_ORDER,
  EXPERIMENT_PLATFORM_LABELS,
  selectExperimentRows,
  type ExperimentAudience,
  type ExperimentGroupId,
  type ExperimentPlatform,
  type ExperimentSnapshot,
  type ExperimentState,
} from '@shared/domain/flags';
import {
  evaluateExperimentPreview,
  featureFlagStore,
  useFeatureFlagStore,
  useIsExperimentOptedIn,
  type PreviewPlatform,
  type PreviewRole,
} from '@/stores/featureFlagStore';
import { trackSettingChanged } from '@/lib/telemetry';
import { ExperimentAudienceLabel } from './ExperimentAudienceLabel';
import { promptExperimentRestart } from './experimentRestartPrompt';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  CopyIcon,
  FilterIcon,
  NoExperimentsIcon,
  PlayIcon,
  RestartIcon,
  SearchIcon,
} from './icons';
import {
  Button,
  EmptyState,
  EmptyStateActions,
  EmptyStateDescription,
  EmptyStateIcon,
  EmptyStateTitle,
  IconButton,
  Label,
  SettingsRow,
  SettingsSection,
  Switch,
  TextInput,
  cx,
} from './primitives';

const SECTION_META = {
  id: 'experimental-experiments',
  title: 'Experiments',
  keywords:
    'experiments features beta preview early access opt-in views sessions memory memories remember store_memory repo user context',
};

const MONTH_DAY_YEAR = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

interface ExperimentPreviewContent {
  kind: 'gif' | 'video';
  src: string;
  poster?: string;
  description: string;
}

const EXPERIMENT_PREVIEWS: Record<string, ExperimentPreviewContent> = {
  session_groups: {
    kind: 'video',
    src: '/assets/custom-sidebar-sections-BWkTNg2i.mp4',
    poster: '/assets/custom-sidebar-sections-Bt5BugUT.png',
    description:
      'Move sessions into a named custom section from their context menu, drag other sessions into it, and collapse or expand the section to keep your sidebar organized.',
  },
};

const ROLE_OPTIONS: Array<{ value: Exclude<PreviewRole, 'current'>; label: string }> = [
  { value: 'dev', label: AUDIENCE_LABELS.dev },
  { value: 'staff_gh', label: AUDIENCE_LABELS.github_staff },
  { value: 'staff_msft', label: AUDIENCE_LABELS.microsoft_staff },
  { value: 'all_users', label: AUDIENCE_LABELS.all_users },
];

const PLATFORM_OPTIONS: Array<{ value: Exclude<PreviewPlatform, 'current'>; label: string }> = [
  { value: 'macos', label: 'Mac' },
  { value: 'linux', label: 'Linux' },
  { value: 'windows', label: 'Windows' },
];

const ROLE_LABELS: Record<PreviewRole, string> = {
  current: 'Current role',
  dev: AUDIENCE_LABELS.dev,
  staff_gh: AUDIENCE_LABELS.github_staff,
  staff_msft: AUDIENCE_LABELS.microsoft_staff,
  all_users: AUDIENCE_LABELS.all_users,
};

const PLATFORM_LABELS: Record<PreviewPlatform, string> = {
  current: 'Current platform',
  macos: EXPERIMENT_PLATFORM_LABELS.macos,
  linux: EXPERIMENT_PLATFORM_LABELS.linux,
  windows: EXPERIMENT_PLATFORM_LABELS.windows,
};

function previewRoleToAccessLevel(role: PreviewRole): ExperimentAudience {
  if (role === 'staff_gh') return 'github_staff';
  if (role === 'staff_msft') return 'microsoft_staff';
  if (role === 'all_users') return 'all_users';
  return 'dev';
}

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

function formatPlatformAvailability(platforms: ExperimentPlatform[] | undefined): string | null {
  if (!platforms || platforms.length === 0) return null;
  const labels = platforms.map((platform) => EXPERIMENT_PLATFORM_LABELS[platform]);
  return `Available on ${labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}`} only.`;
}

function sortExperimentsWithParents(experiments: ExperimentState[]): ExperimentState[] {
  const childrenByParent = new Map<string, ExperimentState[]>();
  const roots: ExperimentState[] = [];
  const known = new Set(experiments.map((experiment) => experiment.id));
  for (const experiment of experiments) {
    if (experiment.parentId && known.has(experiment.parentId)) {
      const list = childrenByParent.get(experiment.parentId) ?? [];
      list.push(experiment);
      childrenByParent.set(experiment.parentId, list);
      continue;
    }
    roots.push(experiment);
  }
  const ordered: ExperimentState[] = [];
  const visit = (experiment: ExperimentState) => {
    ordered.push(experiment);
    for (const child of childrenByParent.get(experiment.id) ?? []) visit(child);
  };
  for (const root of roots) visit(root);
  return ordered;
}

interface ExperimentFiltersProps {
  staffOnly: boolean;
  onStaffOnlyChange: (checked: boolean) => void;
  showAllPlatforms: boolean;
  onShowAllPlatformsChange: (checked: boolean) => void;
  showMetadata: boolean;
  onShowMetadataChange: (checked: boolean) => void;
  hasDevAccess: boolean;
  viewAsRole: PreviewRole;
  onViewAsRoleChange: (role: PreviewRole) => void;
  viewAsPlatform: PreviewPlatform;
  onViewAsPlatformChange: (platform: PreviewPlatform) => void;
}

function ExperimentFilters({
  staffOnly,
  onStaffOnlyChange,
  showAllPlatforms,
  onShowAllPlatformsChange,
  showMetadata,
  onShowMetadataChange,
  hasDevAccess,
  viewAsRole,
  onViewAsRoleChange,
  viewAsPlatform,
  onViewAsPlatformChange,
}: ExperimentFiltersProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const descriptionId = useId();
  const activeCount =
    Number(staffOnly) +
    Number(hasDevAccess && showAllPlatforms) +
    Number(viewAsRole !== 'current') +
    Number(viewAsPlatform !== 'current');
  const hasActiveFilters = activeCount > 0;

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const checkboxRow = (label: string, checked: boolean, onChange: (checked: boolean) => void) => (
    <label className="flex w-full cursor-pointer items-center gap-2 rounded-small px-2 py-1 text-left text-body-ui text-default hover:bg-control-transparent-hover">
      <input
        type="checkbox"
        className="size-3.5 shrink-0 accent-[var(--true-color-blue)]"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{label}</span>
    </label>
  );

  const radioRow = <T extends string>(label: string, value: T, current: T, onSelect: (value: T) => void) => (
    <button
      key={value}
      type="button"
      role="menuitemradio"
      aria-checked={current === value}
      className="flex w-full items-center gap-2 rounded-small px-2 py-1 text-left text-body-ui text-default hover:bg-control-transparent-hover"
      onClick={() => onSelect(value)}
    >
      <span className="flex size-3.5 shrink-0 items-center justify-center text-muted">{current === value ? '✓' : null}</span>
      <span>{label}</span>
    </button>
  );

  return (
    <div ref={rootRef} className="relative">
      <IconButton
        aria-label="Experiment filters"
        description="Experiment filters"
        size="small"
        className={hasActiveFilters ? 'bg-accent-muted! text-accent! border-transparent!' : undefined}
        onClick={() => setOpen((value) => !value)}
        icon={
          <span className="relative">
            <FilterIcon size={16} />
            {hasActiveFilters ? (
              <span
                aria-hidden="true"
                data-testid="experiment-filters-active-indicator"
                className="absolute top-0 right-0 size-1.5 rounded-full bg-accent-emphasis shadow-[0_0_0_1px_var(--background-color-accent-muted),0_0_0_1px_var(--background-color-overlay)]"
              />
            ) : null}
          </span>
        }
      />
      <span id={descriptionId} className="sr-only">
        {activeCount === 0 ? 'No filters applied' : `${activeCount} ${activeCount === 1 ? 'filter' : 'filters'} applied`}
      </span>
      {open ? (
        <div
          role="menu"
          aria-label="Experiment filters"
          className="absolute top-full right-0 z-context-menu mt-1 min-w-56 surface-floating rounded-medium border border-muted p-1 text-body-ui text-default"
        >
          {checkboxRow('Staff only', staffOnly, onStaffOnlyChange)}
          {hasDevAccess ? checkboxRow('All platforms', showAllPlatforms, onShowAllPlatformsChange) : null}
          <div className="my-1 border-t border-muted" role="separator" />
          <div className="px-2 py-1 font-medium">View as role</div>
          {radioRow('Current role', 'current', viewAsRole, onViewAsRoleChange)}
          {ROLE_OPTIONS.map((option) => radioRow(option.label, option.value, viewAsRole, onViewAsRoleChange))}
          <div className="my-1 border-t border-muted" role="separator" />
          <div className="px-2 py-1 font-medium">View as platform</div>
          {radioRow('Current platform', 'current', viewAsPlatform, onViewAsPlatformChange)}
          {PLATFORM_OPTIONS.map((option) => radioRow(option.label, option.value, viewAsPlatform, onViewAsPlatformChange))}
          <div className="my-1 border-t border-muted" role="separator" />
          {checkboxRow('Show metadata', showMetadata, onShowMetadataChange)}
        </div>
      ) : null}
    </div>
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

function ExperimentMetadata({ experiment, preview }: { experiment: ExperimentState; preview: boolean }) {
  const id = useId();
  const introducedDate = experiment.introducedOn ? new Date(`${experiment.introducedOn}T00:00:00.000Z`) : null;
  const introducedValid = introducedDate !== null && !Number.isNaN(introducedDate.getTime());
  const reviewDate = experiment.reviewAfter ? new Date(`${experiment.reviewAfter}T00:00:00.000Z`) : null;
  const reviewValid =
    reviewDate !== null &&
    !Number.isNaN(reviewDate.getTime()) &&
    reviewDate.toISOString().slice(0, 10) === experiment.reviewAfter;
  const now = new Date();
  const overdue =
    reviewValid && reviewDate !== null && reviewDate.getTime() < Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());

  const resolution = experiment.resolutionMetadata;
  return (
    <dl id={id} className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-caption text-muted" data-experiment-metadata>
      <div className="flex gap-1">
        <dt className="font-medium">Added</dt>
        <dd>{introducedValid && introducedDate && experiment.introducedOn ? <time dateTime={experiment.introducedOn}>{MONTH_DAY_YEAR.format(introducedDate)}</time> : 'Unknown'}</dd>
      </div>
      <div className="flex gap-1">
        <dt className="font-medium">Added by</dt>
        <dd>{experiment.introducedBy?.trim() || 'Unknown'}</dd>
      </div>
      <div className="flex gap-1">
        <dt className="font-medium">Review date</dt>
        <dd className={overdue ? 'text-danger' : undefined}>
          {reviewValid && reviewDate && experiment.reviewAfter ? (
            <>
              <time dateTime={experiment.reviewAfter}>{MONTH_DAY_YEAR.format(reviewDate)}</time>
              {overdue ? ' (Overdue)' : null}
            </>
          ) : (
            'Unknown'
          )}
        </dd>
      </div>
      <div className="flex gap-1">
        <dt className="font-medium">Eligible audience</dt>
        <dd>{AUDIENCE_LABELS[experiment.visibility]}</dd>
      </div>
      <div className="flex gap-1">
        <dt className="font-medium">Default on</dt>
        <dd>{experiment.defaultOn === 'none' ? 'No' : AUDIENCE_LABELS[experiment.defaultOn]}</dd>
      </div>
      <ResolutionMetadata experiment={experiment} resolution={resolution} preview={preview} />
    </dl>
  );
}

function ResolutionMetadata({
  experiment,
  resolution,
  preview,
}: {
  experiment: ExperimentState;
  resolution: ExperimentState['resolutionMetadata'];
  preview: boolean;
}) {
  if (!resolution) {
    return (
      <div className="flex gap-1">
        <dt className="font-medium">ExP</dt>
        <dd>Metadata unavailable</dd>
      </div>
    );
  }
  const exp = resolution.exp;
  const settingText = experiment.explicitOverride === null ? 'Default' : experiment.explicitOverride ? 'On' : 'Off';
  const effectiveText = experiment.enabled ? 'On' : 'Off';
  const sourceLabel = (source: string | null | undefined) => {
    if (source === 'response') return 'ExP assignment';
    if (source === 'environment') return 'Local ExP override';
    if (source === 'unresolved_safety' || source === 'expired_safety') return 'ExP fallback';
    return 'ExP assignment';
  };
  return (
    <>
      <div className="flex min-w-0 gap-1">
        <dt className="shrink-0 font-medium">ExP key</dt>
        <dd className="min-w-0 break-all" data-selectable="true">
          {exp ? <code>{exp.key}</code> : 'None'}
        </dd>
      </div>
      {exp ? (
        <>
          <div className="flex flex-wrap gap-1">
            <dt className="font-medium">Behavior</dt>
            <dd>{exp.behavior}</dd>
          </div>
          <div className="flex flex-wrap gap-1">
            <dt className="font-medium">{exp.source ? sourceLabel(exp.source) : exp.value === null ? 'ExP assignment' : 'ExP value'}</dt>
            <dd>
              {exp.value === null ? 'No valid assignment' : String(exp.value)}
              {exp.source === 'unresolved_safety' ? ' (awaiting assignment)' : null}
              {exp.source === 'expired_safety' ? ' (expired)' : null}
              {exp.value !== null && exp.source === null ? ' (source unavailable)' : null}
            </dd>
          </div>
        </>
      ) : null}
      <div className="flex gap-1">
        <dt className="font-medium">Your setting</dt>
        <dd>{settingText}</dd>
      </div>
      <div className="flex gap-1">
        <dt className="font-medium">{preview ? 'Effective (preview)' : 'Effective'}</dt>
        <dd>{effectiveText}</dd>
      </div>
      {preview ? (
        <div className="basis-full">
          <dt className="sr-only">Preview context</dt>
          <dd>Preview uses your current account's assignments.</dd>
        </div>
      ) : null}
    </>
  );
}

function ExperimentPreviewPanel({
  preview,
  descriptionId,
  onRetry,
}: {
  preview: ExperimentPreviewContent;
  descriptionId: string;
  onRetry: () => void;
}) {
  const [animateGif, setAnimateGif] = useState(false);
  const [failed, setFailed] = useState(false);
  const feedbackRef = useRef<HTMLDivElement>(null);

  const layoutClass = cx(
    'mt-2 grid w-full overflow-hidden rounded-medium border border-overlay bg-muted',
    preview.kind !== 'video' && '@md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]',
  );

  return (
    <figure className={layoutClass}>
      <div ref={feedbackRef} aria-live="assertive" className="sr-only" />
      <div className="min-w-0">
        {failed ? (
          <div className="flex flex-col items-start gap-2 p-3">
            <p className="text-body-small text-muted">Preview could not be loaded.</p>
            <Button
              size="small"
              onClick={() => {
                setAnimateGif(false);
                setFailed(false);
                onRetry();
              }}
            >
              Retry preview
            </Button>
          </div>
        ) : preview.kind === 'video' ? (
          <video
            src={preview.src}
            poster={preview.poster}
            controls
            muted
            playsInline
            preload="none"
            aria-label="Experiment preview"
            aria-describedby={descriptionId}
            onError={() => setFailed(true)}
            className="block h-auto w-full"
          />
        ) : (
          <img
            src={preview.kind === 'gif' && !animateGif ? preview.poster : preview.src}
            alt={preview.description}
            onError={() => setFailed(true)}
            className="block h-auto w-full"
          />
        )}
      </div>
      <figcaption className="flex min-w-0 flex-col justify-center gap-3 p-3 text-body-small text-muted @md:p-4">
        <p id={descriptionId}>{preview.description}</p>
        {preview.kind === 'gif' && !failed ? (
          <Button
            size="small"
            className="self-start"
            aria-pressed={animateGif}
            aria-describedby={descriptionId}
            leadingVisual={animateGif ? <PlayIcon size={12} /> : <CloseIcon size={12} />}
            onClick={() => setAnimateGif((value) => !value)}
          >
            Animate preview
          </Button>
        ) : null}
      </figcaption>
    </figure>
  );
}

function ExperimentPreviewToggle({
  name,
  preview,
  open,
  onOpenChange,
}: {
  name: string;
  preview: ExperimentPreviewContent;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const descriptionId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  return (
    <div className="@container">
      <Button
        ref={buttonRef}
        variant="invisible"
        size="small"
        className="-ml-1.5 mt-1 font-normal! text-muted!"
        aria-label={`Preview ${name}`}
        aria-expanded={open}
        aria-describedby={open ? descriptionId : undefined}
        leadingVisual={open ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />}
        onClick={() => onOpenChange(!open)}
      >
        Preview
      </Button>
      {open ? (
        <ExperimentPreviewPanel
          preview={preview}
          descriptionId={descriptionId}
          onRetry={() => buttonRef.current?.focus()}
        />
      ) : null}
    </div>
  );
}

function ResetExperimentsButton() {
  const resetExperiments = useFeatureFlagStore((state) => state.resetExperiments);
  const hasOverrides = useFeatureFlagStore((state) =>
    [...state.experiments.values()].some((experiment) => experiment.explicitOverride !== null),
  );
  if (!hasOverrides) return null;
  return (
    <IconButton
      aria-label="Reset experiments to defaults"
      description="Reset experiments to defaults"
      size="small"
      onClick={() => void resetExperiments()}
      icon={<RestartIcon size={16} />}
    />
  );
}

interface ExperimentRowProps {
  experiment: ExperimentState;
  searchQuery: string;
  visuallyNestedUnderParent: boolean;
  showMetadata: boolean;
  previewOpen: boolean;
  onPreviewOpenChange: (open: boolean) => void;
  previewState: ExperimentState | undefined;
  previewParentEnabled: boolean | undefined;
  canCopyFlagName: boolean;
  copyAnnouncementRef: RefObject<HTMLDivElement>;
}

function ExperimentRow({
  experiment,
  searchQuery,
  visuallyNestedUnderParent,
  showMetadata,
  previewOpen,
  onPreviewOpenChange,
  previewState,
  previewParentEnabled,
  canCopyFlagName,
  copyAnnouncementRef,
}: ExperimentRowProps) {
  const storeOptedIn = useIsExperimentOptedIn(experiment.id);
  const toggleAndWait = useFeatureFlagStore((state) => state.toggleAndWait);
  const toggle = useFeatureFlagStore((state) => state.toggle);
  const parentEnabledFromStore = useFeatureFlagStore((state) =>
    experiment.parentId ? state.isEnabled(experiment.parentId) : true,
  );
  const parentName = useFeatureFlagStore((state) =>
    experiment.parentId ? (state.experiments.get(experiment.parentId)?.name ?? null) : null,
  );
  const [menuPosition, setMenuPosition] = useState<{ x: number; y: number } | null>(null);
  const checked = previewState?.optedIn ?? storeOptedIn;
  const parentEnabled = previewParentEnabled ?? parentEnabledFromStore;
  const missingParent = Boolean(experiment.parentId && !parentEnabled && parentName);
  const unsupportedText = experiment.supportedOnCurrentPlatform ? null : formatPlatformAvailability(experiment.platforms);
  const audienceBadgeId = useId();
  const descriptionId = useId();
  const metadataId = useId();
  const showAudienceLabel = !experiment.privatePreview && (experiment.visibility === 'dev' || isStaffVisibility(experiment.visibility));
  const locked = experiment.forceDisabledRemotely || experiment.setAtLaunch || experiment.disabledByPolicy;
  const visibility = experiment.visibility ?? 'all_users';

  const handleToggle = useCallback(async () => {
    if (previewState || !experiment.supportedOnCurrentPlatform || locked) return;
    const next = !featureFlagStore.getState().isOptedIn(experiment.id);
    const requiresRestart = experiment.requiresRestart === true;
    const pendingName =
      experiment.id === 'noodles' ? 'Noodles' : experiment.id === 'remote_host_codespaces' ? 'Codespaces' : null;
    if (requiresRestart || pendingName) await toggleAndWait(experiment.id);
    else toggle(experiment.id);
    trackSettingChanged(`feature_flag.${experiment.id}`, next ? 'enabled' : 'disabled', {
      source: 'experimental_settings',
      experiment_group: experiment.group,
      experiment_visibility: visibility,
      requires_restart: String(requiresRestart),
    });
    if (requiresRestart) promptExperimentRestart(experiment.id, experiment.name);
  }, [experiment, locked, previewState, toggle, toggleAndWait, visibility]);

  const handleContextMenu = (event: MouseEvent) => {
    if (!canCopyFlagName) return;
    event.preventDefault();
    setMenuPosition({ x: event.clientX, y: event.clientY });
  };

  const copyFlagName = () => {
    setMenuPosition(null);
    void navigator.clipboard?.writeText(experiment.id).catch(() => {});
    if (copyAnnouncementRef.current) copyAnnouncementRef.current.textContent = 'Flag name copied';
  };

  const title = (
    <span className="flex flex-wrap items-center gap-2">
      <span>{highlightMatch(experiment.name, searchQuery)}</span>
      <span className="inline-flex items-center gap-1.5">
        {experiment.privatePreview ? (
          <Label variant="accent">Private preview</Label>
        ) : showAudienceLabel ? (
          <ExperimentAudienceLabel audience={experiment.visibility} id={audienceBadgeId} />
        ) : null}
        {experiment.setAtLaunch ? <Label variant="attention">Set at launch</Label> : null}
      </span>
    </span>
  );

  const description = (
    <>
      {highlightMatch(experiment.description, searchQuery)}
      {missingParent ? <span className="block text-body-small text-muted">Requires {parentName}.</span> : null}
      {unsupportedText ? <span className="block text-body-small text-muted">{unsupportedText}</span> : null}
      {experiment.forceDisabledRemotely ? (
        <span className="block text-body-small text-muted">Forced off by remote configuration. Cannot be turned on here.</span>
      ) : experiment.disabledByPolicy ? (
        <span className="block text-body-small text-muted">Disabled by Copilot policy.</span>
      ) : null}
      {experiment.setAtLaunch ? (
        <span className="block text-body-small text-muted">
          Turned on when this app launched. Relaunch without COPILOT_FORCE_EXPERIMENTS to turn it off.
        </span>
      ) : null}
    </>
  );

  const rowContent = (
    <>
      <SettingsRow title={title} description={description} onClickTitle={() => void handleToggle()}>
        <Switch
          label={experiment.name}
          size="small"
          checked={checked && !experiment.forceDisabledRemotely && !experiment.disabledByPolicy}
          onCheckedChange={() => void handleToggle()}
          disabled={Boolean(previewState) || !experiment.supportedOnCurrentPlatform || locked}
        />
      </SettingsRow>
      {showMetadata ? <ExperimentMetadata experiment={experiment} preview={Boolean(previewState)} /> : null}
      {EXPERIMENT_PREVIEWS[experiment.id] ? (
        <ExperimentPreviewToggle
          name={experiment.name}
          preview={EXPERIMENT_PREVIEWS[experiment.id]}
          open={previewOpen}
          onOpenChange={onPreviewOpenChange}
        />
      ) : null}
    </>
  );

  const wrapperClassName = cx(visuallyNestedUnderParent && 'ml-6', !experiment.supportedOnCurrentPlatform && 'opacity-60');
  const dataAttributes = {
    'data-experiment-id': experiment.id,
    'data-experiment-visibility': visibility,
    'data-experiment-parent-id': experiment.parentId ?? undefined,
    'data-platform-supported': experiment.supportedOnCurrentPlatform,
  } as const;

  if (!canCopyFlagName) {
    return (
      <div className={wrapperClassName} {...dataAttributes}>
        {rowContent}
      </div>
    );
  }

  return (
    <div
      className={wrapperClassName}
      {...dataAttributes}
      aria-describedby={descriptionId}
      onContextMenu={handleContextMenu}
    >
      {rowContent}
      {menuPosition ? (
        <div
          role="menu"
          className="fixed z-context-menu min-w-48 surface-floating rounded-medium border border-muted p-1 text-body-ui text-default"
          style={{ left: menuPosition.x, top: menuPosition.y }}
        >
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-center gap-2 rounded-small px-2 py-1 text-left hover:bg-control-transparent-hover"
            onClick={copyFlagName}
          >
            <CopyIcon size={16} />
            <span>Copy flag name</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

function isStaffVisibility(visibility: ExperimentAudience): boolean {
  return visibility === 'staff' || visibility === 'github_staff' || visibility === 'microsoft_staff';
}

interface PreviewResult {
  role: PreviewRole;
  platform: PreviewPlatform;
  version: number;
  snapshot?: ExperimentSnapshot;
  error?: boolean;
}

export interface ExperimentsSettingsProps {
  className?: string;
  pendingSectionId?: string | null;
}

export function ExperimentsSettings({ className, pendingSectionId }: ExperimentsSettingsProps) {
  const copyAnnouncementRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const sectionFocusRef = useRef<HTMLDivElement>(null);

  const snapshotReceived = useFeatureFlagStore((state) => state.snapshotReceived);
  const loading = useFeatureFlagStore((state) => state.loading);
  const access = useFeatureFlagStore((state) => state.access);
  const experimentAccessVersion = useFeatureFlagStore((state) => state.experimentAccessVersion);
  const storeExperiments = useFeatureFlagStore((state) => state.experiments);

  const [query, setQuery] = useState('');
  const [staffOnly, setStaffOnly] = useState(false);
  const [showAllPlatforms, setShowAllPlatforms] = useState(false);
  const [showMetadata, setShowMetadata] = useState(false);
  const [viewAsRole, setViewAsRole] = useState<PreviewRole>('current');
  const [viewAsPlatform, setViewAsPlatform] = useState<PreviewPlatform>('current');
  const [previewOpenId, setPreviewOpenId] = useState<string | null>(null);
  const [previewResult, setPreviewResult] = useState<PreviewResult | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const resolutionPending = access.resolutionPending === true;
  const devAccess = access.hasDevAccess && !resolutionPending;
  const isStaffOrDev = !resolutionPending && (access.hasStaffAccess || access.hasDevAccess);
  const previewActive = devAccess && (viewAsRole !== 'current' || viewAsPlatform !== 'current');
  const previewKey = `${previewActive}:${viewAsRole}:${viewAsPlatform}:${experimentAccessVersion}`;

  useEffect(() => {
    setPreviewOpenId(null);
  }, [previewKey]);

  useEffect(() => {
    if (pendingSectionId && pendingSectionId.startsWith(`${SECTION_META.id}:`)) {
      setQuery('');
      setStaffOnly(false);
      setViewAsRole('current');
      setViewAsPlatform('current');
    }
  }, [pendingSectionId]);

  useEffect(() => {
    if (!isStaffOrDev) return undefined;
    const frame = requestAnimationFrame(() => searchInputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [isStaffOrDev]);

  useEffect(() => {
    if (snapshotReceived) return;
    void featureFlagStore.getState().refresh();
  }, [snapshotReceived]);

  useEffect(() => {
    if (!previewActive) return undefined;
    let cancelled = false;
    const expectedVersion = experimentAccessVersion;
    evaluateExperimentPreview({ role: viewAsRole, platform: viewAsPlatform })
      .then((snapshot) => {
        if (cancelled) return;
        setPreviewResult({ role: viewAsRole, platform: viewAsPlatform, version: expectedVersion, snapshot });
      })
      .catch((error) => {
        if (cancelled) return;
        console.error('Failed to preview experiments', error);
        setPreviewResult({ role: viewAsRole, platform: viewAsPlatform, version: expectedVersion, error: true });
      });
    return () => {
      cancelled = true;
    };
  }, [experimentAccessVersion, previewActive, viewAsPlatform, viewAsRole]);

  const previewState =
    previewActive && previewResult && previewResult.role === viewAsRole && previewResult.platform === viewAsPlatform && previewResult.version === experimentAccessVersion
      ? previewResult
      : null;
  const previewSnapshot = previewState?.snapshot;

  const normalizedQuery = query.toLowerCase().trim();
  const hasFilters = normalizedQuery.length > 0 || (devAccess && staffOnly) || (devAccess && showAllPlatforms) || previewActive;

  const previewExperiments = useMemo(() => {
    if (previewActive && !previewSnapshot) return [];
    const options = {
      accessLevel: previewActive ? previewRoleToAccessLevel(viewAsRole) : undefined,
      includeUnsupportedPlatforms: devAccess && showAllPlatforms && viewAsPlatform === 'current',
      platform: viewAsPlatform === 'current' ? null : (viewAsPlatform as ExperimentPlatform),
    };
    const sourceExperiments =
      previewActive && previewSnapshot ? previewSnapshot.experiments : [...storeExperiments.values()];
    let rows: ExperimentState[] = selectExperimentRows(sourceExperiments, options);
    if (devAccess && staffOnly) {
      rows = rows.filter((experiment) => experiment.visibility !== undefined && experiment.visibility !== 'all_users');
    }
    if (normalizedQuery) {
      rows = rows.filter(
        (experiment) =>
          experiment.id.toLowerCase() === normalizedQuery ||
          experiment.name.toLowerCase().includes(normalizedQuery) ||
          experiment.description.toLowerCase().includes(normalizedQuery) ||
          EXPERIMENT_GROUP_LABELS[experiment.group].toLowerCase().includes(normalizedQuery) ||
          experiment.group.includes(normalizedQuery),
      );
    }
    return rows;
  }, [devAccess, normalizedQuery, previewActive, previewSnapshot, showAllPlatforms, staffOnly, storeExperiments, viewAsPlatform, viewAsRole]);

  const groupedExperiments = useMemo(() => {
    const map = new Map<ExperimentGroupId, ExperimentState[]>();
    for (const experiment of previewExperiments) {
      const list = map.get(experiment.group) ?? [];
      list.push(experiment);
      map.set(experiment.group, list);
    }
    for (const [group, list] of map) map.set(group, sortExperimentsWithParents(list));
    return map;
  }, [previewExperiments]);

  const presentGroups = useMemo(
    () => EXPERIMENT_GROUP_ORDER.filter((group) => groupedExperiments.has(group)),
    [groupedExperiments],
  );
  const parentIdsByGroup = useMemo(() => {
    const result = new Map<ExperimentGroupId, Set<string>>();
    for (const [group, list] of groupedExperiments) result.set(group, new Set(list.map((item) => item.id)));
    return result;
  }, [groupedExperiments]);

  const previewStateMap = useMemo(() => {
    if (!previewSnapshot) return undefined;
    return new Map(previewSnapshot.experiments.map((item) => [item.id, item]));
  }, [previewSnapshot]);

  const totalCount = previewExperiments.length;
  const searchAnnouncement = normalizedQuery ? `${totalCount} ${totalCount === 1 ? 'experiment' : 'experiments'}` : '';
  useEffect(() => {
    if (!searchAnnouncement) {
      setAnnouncement('');
      return undefined;
    }
    const timer = setTimeout(() => setAnnouncement(searchAnnouncement), 400);
    return () => clearTimeout(timer);
  }, [searchAnnouncement]);

  useEffect(() => {
    if (!previewActive || !previewSnapshot) return undefined;
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setViewAsRole('current');
        setViewAsPlatform('current');
        setPreviewResult(null);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [previewActive, previewSnapshot]);

  const clearFilters = () => {
    setQuery('');
    setStaffOnly(false);
    setShowAllPlatforms(false);
    setViewAsRole('current');
    setViewAsPlatform('current');
    setPreviewResult(null);
    searchInputRef.current?.focus();
  };

  if (!snapshotReceived) {
    return (
      <SettingsSection meta={SECTION_META} renderHeader={false} className={cx('h-full', className)}>
        <h2 className="sr-only" data-section-heading tabIndex={-1}>
          {SECTION_META.title}
        </h2>
        <ExperimentsLoadingIndicator className="h-full justify-center" />
      </SettingsSection>
    );
  }

  const header = isStaffOrDev ? (
    <div
      data-settings-header
      className="sticky -top-6 z-20 -ml-5 pl-5 pt-6 pb-3 bg-overlay backdrop-blur-md"
    >
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <TextInput
            ref={searchInputRef}
            placeholder={`Filter ${totalCount} experiments…`}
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
        <ExperimentFilters
          staffOnly={staffOnly}
          onStaffOnlyChange={setStaffOnly}
          showAllPlatforms={showAllPlatforms}
          onShowAllPlatformsChange={setShowAllPlatforms}
          showMetadata={showMetadata}
          onShowMetadataChange={setShowMetadata}
          hasDevAccess={devAccess && viewAsPlatform === 'current'}
          viewAsRole={viewAsRole}
          onViewAsRoleChange={(role) => {
            if (role === viewAsRole) return;
            setViewAsRole(role);
            if (role !== 'current') setShowAllPlatforms(false);
          }}
          viewAsPlatform={viewAsPlatform}
          onViewAsPlatformChange={(platform) => {
            if (platform === viewAsPlatform) return;
            setViewAsPlatform(platform);
            if (platform !== 'current') setShowAllPlatforms(false);
          }}
        />
        {devAccess ? <ResetExperimentsButton /> : null}
      </div>
      {previewActive ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-body-small text-muted">
          <p>
            View as: {ROLE_LABELS[viewAsRole]} / {viewAsPlatform === 'current' ? 'Current platform' : PLATFORM_LABELS[viewAsPlatform]}. Read-only preview; your account and platform are unchanged.
          </p>
          <Button
            size="small"
            variant="invisible"
            onClick={() => {
              setViewAsRole('current');
              setViewAsPlatform('current');
              setPreviewResult(null);
              searchInputRef.current?.focus();
            }}
          >
            Clear preview
          </Button>
        </div>
      ) : null}
      <div
        ref={sectionFocusRef}
        aria-live="polite"
        className="sr-only"
        data-testid="experiments-announce-polite"
      >
        {announcement}
      </div>
    </div>
  ) : null;

  const previewStatus = previewState?.error ? (
    <p className="text-body-ui text-danger" role="alert">
      Could not load this preview. Clear the preview and try again.
    </p>
  ) : previewActive && !previewState ? (
    <p className="text-body-ui text-muted" role="status">
      Loading experiment preview…
    </p>
  ) : null;

  const emptyState =
    totalCount === 0 && hasFilters && (!previewActive || previewState) ? (
      <EmptyState size="small" border={false}>
        <EmptyStateIcon icon={NoExperimentsIcon} />
        <EmptyStateTitle>No experiments found</EmptyStateTitle>
        <EmptyStateDescription>No experiments match your current filters.</EmptyStateDescription>
        <EmptyStateActions>
          <Button size="small" onClick={clearFilters}>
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
      <div aria-live="polite" className="sr-only" />
      {loading ? <ExperimentsLoadingIndicator className="mb-4" /> : null}
      <p className="text-body-ui text-muted">
        Early-access features that may change or be removed. Help shape the product by trying them out and sharing feedback.
      </p>
      {header}
      <div className="mt-4 flex flex-col gap-6">
        {previewStatus}
        {emptyState}
        {presentGroups.map((group) => {
          const headingId = `experiment-group-${group}`;
          const groupExperiments = groupedExperiments.get(group) ?? [];
          const groupIds = parentIdsByGroup.get(group);
          return (
            <div key={group}>
              <h2 id={headingId} className="text-body-ui leading-body-ui font-semibold text-default">
                {highlightMatch(EXPERIMENT_GROUP_LABELS[group], normalizedQuery)}
              </h2>
              <ul role="list" aria-labelledby={headingId} className="mt-2 flex flex-col gap-3">
                {groupExperiments.map((experiment) => (
                  <li key={experiment.id}>
                    <ExperimentRow
                      experiment={experiment}
                      searchQuery={normalizedQuery}
                      canCopyFlagName={devAccess}
                      copyAnnouncementRef={copyAnnouncementRef}
                      showMetadata={devAccess && showMetadata}
                      previewState={previewStateMap?.get(experiment.id)}
                      previewParentEnabled={
                        previewSnapshot && experiment.parentId
                          ? (previewStateMap?.get(experiment.parentId)?.enabled ?? false)
                          : undefined
                      }
                      visuallyNestedUnderParent={Boolean(experiment.parentId && groupIds?.has(experiment.parentId))}
                      previewOpen={previewOpenId === experiment.id}
                      onPreviewOpenChange={(open) => setPreviewOpenId(open ? experiment.id : null)}
                    />
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <div ref={copyAnnouncementRef} aria-live="polite" className="sr-only" />
    </SettingsSection>
  );
}

export default ExperimentsSettings;

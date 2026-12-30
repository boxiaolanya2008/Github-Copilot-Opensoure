import { ConversationLoadingIndicator } from './ConversationLoadingIndicator';

export type ConversationLoadingPresentation = 'session' | 'agent';

const GENERIC_LOADING_LABELS = ['Working', 'Thinking', 'Idle', 'Starting\u2026', 'Creating\u2026'];

export function normalizeLoadingLabel(label: string): string {
  const trimmed = label.trim();
  const sessionMatch = trimmed.match(/^(?:create|creating|created)\s+session(s?)\b(.*)$/i);
  if (sessionMatch) {
    return `Starting session${sessionMatch[1]?.toLowerCase() ?? ''}${sessionMatch[2] ?? ''}`;
  }
  if (/^(?:create|creating|created)\s+workspace(?:\.{3}|…)?$/i.test(trimmed)) {
    return 'Preparing session';
  }
  return label;
}

export function meaningfulLoadingLabel(label: string | null | undefined): string | null {
  const trimmed = label ? normalizeLoadingLabel(label).trim() : '';
  if (!trimmed) return null;
  if (GENERIC_LOADING_LABELS.includes(trimmed)) return null;
  if (/^(?:\d+ )?(?:agents?|sessions?) working$/i.test(trimmed)) return null;
  return trimmed;
}

export interface LoadingLabelInput {
  presentation?: ConversationLoadingPresentation;
  isCoordinator?: boolean;
  progressLabel?: string | null;
  currentIntent?: string | null;
  fallbackLabel?: string;
  showThinkingWhenNoIntent?: boolean;
  isResuming?: boolean;
  compacting?: boolean;
  deliveryUncertain?: boolean;
  pluginPreparation?: string | null;
  runningCallLabel?: string | null;
}

const LABEL_KEYS_BY_PRESENTATION: Record<ConversationLoadingPresentation, readonly string[]> = {
  session: ['status', 'doing', 'surface', 'idle'],
  agent: ['status', 'surface', 'doing', 'tool', 'idle'],
};

export function deriveConversationLoadingLabel(input: LoadingLabelInput): string {
  const {
    presentation = 'session',
    isCoordinator = false,
    progressLabel,
    currentIntent,
    fallbackLabel = '',
    showThinkingWhenNoIntent = false,
    isResuming = false,
    compacting = false,
    deliveryUncertain = false,
    pluginPreparation,
    runningCallLabel,
  } = input;

  const isAgent = presentation === 'agent';
  const coordinator = isAgent && isCoordinator;
  const status = deliveryUncertain
    ? 'Delivery unconfirmed'
    : pluginPreparation ??
      (isResuming
        ? isAgent
          ? 'Resuming project'
          : 'Resuming session'
        : compacting
          ? 'Compacting conversation\u2026'
          : null);
  const surface = meaningfulLoadingLabel(progressLabel);
  const doing = isAgent ? meaningfulLoadingLabel(currentIntent) : currentIntent || null;
  const tool = isAgent ? meaningfulLoadingLabel(runningCallLabel) : null;
  const idle = compacting ? 'Compacting conversation\u2026' : null;

  const candidates: Record<string, string | null> = { status, surface, doing, tool, idle };
  const keys = coordinator ? ['status', 'surface', 'idle'] : LABEL_KEYS_BY_PRESENTATION[isAgent ? 'agent' : 'session'];
  for (const key of keys) {
    const candidate = candidates[key];
    if (candidate) return candidate;
  }
  if (isAgent) return coordinator ? '' : 'Working';
  return showThinkingWhenNoIntent ? 'Thinking' : fallbackLabel;
}

export interface ConversationLoadingRowProps extends LoadingLabelInput {
  startedAt?: number | string | null;
  workStartedAt?: number | null;
  showTimer?: boolean;
  showSpinner?: boolean;
  hasRunningAgents?: boolean;
  detail?: string;
  testId?: string;
  className?: string;
  ariaLabel?: string;
}

export function ConversationLoadingRow({
  startedAt,
  workStartedAt,
  showTimer = true,
  showSpinner = true,
  hasRunningAgents = false,
  detail,
  testId = 'conversation-loading-row',
  className,
  ariaLabel,
  ...labelInput
}: ConversationLoadingRowProps) {
  const presentation = labelInput.presentation ?? 'session';
  const isAgent = presentation === 'agent';
  const label = deriveConversationLoadingLabel(labelInput);
  const uncertain = labelInput.deliveryUncertain === true;
  const effectiveAriaLabel = ariaLabel ?? (uncertain ? label : 'Working');
  const effectiveShowSpinner = showSpinner && (uncertain || !hasRunningAgents);

  return (
    <ConversationLoadingIndicator
      as={isAgent ? 'span' : 'div'}
      ariaLabel={effectiveAriaLabel}
      className={isAgent ? `min-w-0 ${className ?? ''}`.trim() : className}
      label={label}
      labelTooltip={detail}
      labelClassName={isAgent ? 'max-w-[480px] truncate text-muted' : 'truncate text-muted'}
      layout="inline"
      testId={testId}
      startedAt={startedAt}
      workStartedAt={workStartedAt}
      showTimer={showTimer}
      showSpinner={effectiveShowSpinner}
      timerPosition="trailing"
      timerClassName="text-muted"
      spinnerSlotClassName="size-3.5"
      inlinePaddingClassName="py-0"
    />
  );
}

export default ConversationLoadingRow;

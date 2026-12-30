import type { ReactNode } from 'react';
import { ComposerContextMenu, type ContextUsageLike } from './ComposerContextMenu';
import { ComposerModeMenu } from './ComposerModeMenu';
import { ModelChipIcon } from './composerIcons';
import { joinClassNames } from './composerStrings';
import type { ComposerMode } from './types';

export type ComposerFooterStatus = 'idle' | 'working' | 'error';

export type ComposerFooterUsage = ContextUsageLike;

export interface ComposerFooterProps {
  modelLabel: string;
  reasoningLabel?: string;
  mode: ComposerMode;
  onModeChange: (mode: ComposerMode) => void;
  usage?: ContextUsageLike | null;
  contextLoading?: boolean;
  contextError?: string | null;
  onRefreshContext?: () => void;
  onCompact?: () => void;
  compacting?: boolean;
  status?: ComposerFooterStatus;
  className?: string;
  /** Left-hand slot: workspace and environment controls (original composer footer start). */
  children?: ReactNode;
  /** Replaces the default model label trigger, e.g. to reuse MessageComposer's model menu button. */
  modelSlot?: ReactNode;
  /** Replaces the default ComposerModeMenu, e.g. to pass a caller-specific aria-label. */
  modeSlot?: ReactNode;
  sessionId?: string;
  modeDisabled?: boolean;
  onModelClick?: () => void;
  modelMenuOpen?: boolean;
}

// Mirrors composer-DIv7Hazy.js `_g` footer row (`flex w-full min-w-0 items-center gap-1`) with the
// rebuilt MessageComposer footer padding so the row sits directly under the composer box.
const ROW_CLASS = 'flex w-full min-w-0 items-center justify-between gap-1 pt-1 pb-[5px] pr-2 pl-2';
const START_CLASS = 'flex min-w-0 flex-1 items-center gap-1 overflow-x-clip px-0.5 -mx-0.5';
const END_CLASS = 'ml-auto flex max-w-full shrink-0 items-center justify-end gap-1';
const CONTROL_CLASS =
  'flex h-7 shrink-0 items-center gap-1 rounded-medium border-0 bg-transparent px-2 text-body-small text-default hover:bg-control-transparent-hover focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';

// Original status mark: `<span class="size-[7px] shrink-0 rounded-full">` (useWorkspaceRemoteHostPresentation `$`).
const STATUS_DOT: Record<ComposerFooterStatus, { label: string; className: string }> = {
  idle: { label: 'Idle', className: 'bg-success-emphasis' },
  working: { label: 'Working', className: 'bg-attention-emphasis animate-pulse' },
  error: { label: 'Error', className: 'bg-danger-emphasis' },
};

export function ComposerFooter({
  modelLabel,
  reasoningLabel,
  mode,
  onModeChange,
  usage,
  contextLoading,
  contextError,
  onRefreshContext,
  onCompact,
  compacting = false,
  status = 'idle',
  className,
  children,
  modelSlot,
  modeSlot,
  sessionId,
  modeDisabled = false,
  onModelClick,
  modelMenuOpen,
}: ComposerFooterProps) {
  // Original model trigger label: `Se ? `${J} · ${Se}` : J` (AgentDescriptionTooltip-DXLUsCfr.js `cTn` picker).
  const fullModelLabel = reasoningLabel ? `${modelLabel} · ${reasoningLabel}` : modelLabel;
  const statusMeta = STATUS_DOT[status] ?? STATUS_DOT.idle;

  return (
    <div data-testid="composer-footer" className={joinClassNames(ROW_CLASS, className)}>
      <div className={START_CLASS}>{children}</div>
      <div className={END_CLASS}>
        {modelSlot ??
          (modelLabel ? (
            <button
              type="button"
              data-testid="composer-model-button"
              aria-label={`Model: ${fullModelLabel}`}
              title={fullModelLabel}
              aria-haspopup={onModelClick ? 'menu' : undefined}
              aria-expanded={onModelClick ? Boolean(modelMenuOpen) : undefined}
              onClick={onModelClick}
              className={joinClassNames(CONTROL_CLASS, 'max-w-64 cursor-pointer')}
            >
              <ModelChipIcon size={16} className="shrink-0" />
              <span className="truncate">{fullModelLabel}</span>
            </button>
          ) : null)}
        {modeSlot ?? (
          <ComposerModeMenu
            mode={mode}
            onModeChange={onModeChange}
            sessionId={sessionId}
            disabled={modeDisabled}
            align="end"
            side="top"
            className="shrink-0"
          />
        )}
        <ComposerContextMenu
          usage={usage}
          loading={contextLoading}
          error={contextError}
          onRefresh={onRefreshContext}
          onCompact={onCompact}
          compacting={compacting}
          sessionId={sessionId}
          className="shrink-0"
        />
        <span
          role="img"
          aria-label={statusMeta.label}
          title={statusMeta.label}
          data-testid="composer-status-dot"
          data-status={status}
          className={joinClassNames('size-[7px] shrink-0 rounded-full', statusMeta.className)}
        />
      </div>
    </div>
  );
}

export default ComposerFooter;

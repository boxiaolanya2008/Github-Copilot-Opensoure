import { AlertIcon, StatusIcon } from './icons';
import { ViewerButton } from './buttons';

export interface FileViewBannerProps {
  message: string;
  className?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  tone?: 'info' | 'warning';
}

export function FileViewBanner({
  message,
  className,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  tone = 'info',
}: FileViewBannerProps) {
  const warning = tone === 'warning';
  const toneClass = warning
    ? 'border-attention-muted bg-attention-muted text-default'
    : 'border-muted bg-muted text-default';
  const iconClass = `shrink-0${warning ? ' text-attention' : ''}`;
  const containerClass = `flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2 ${toneClass} ${className ?? ''}`;

  return (
    <div role={warning ? 'alert' : 'status'} className={containerClass} data-testid="file-view-banner">
      <span className={iconClass} aria-hidden="true">
        {warning ? <AlertIcon size={14} /> : <StatusIcon size={14} />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-body-ui">{message}</p>
      </div>
      {actionLabel && onAction ? (
        <ViewerButton size="small" variant="default" onClick={onAction}>
          {actionLabel}
        </ViewerButton>
      ) : null}
      {secondaryActionLabel && onSecondaryAction ? (
        <ViewerButton size="small" variant="default" onClick={onSecondaryAction}>
          {secondaryActionLabel}
        </ViewerButton>
      ) : null}
    </div>
  );
}

import { AlertIcon, StatusIcon } from './icons';
import { TruncatedPath } from './TruncatedPath';
import { ViewerButton } from './buttons';

export interface FileViewBannerProps {
  path: string;
  dirty: boolean;
  readOnly?: boolean;
  onSave?: () => void;
  saving?: boolean;
  saved?: boolean;
  error?: string | null;
  notice?: string | null;
}

export function FileViewBanner({
  path,
  dirty,
  readOnly = false,
  onSave,
  saving = false,
  saved = false,
  error = null,
  notice = null,
}: FileViewBannerProps) {
  const warning = dirty || Boolean(error);
  const toneClass = warning
    ? 'border-attention-muted bg-attention-muted text-default'
    : 'border-muted bg-muted text-default';
  const iconClass = `shrink-0${warning ? ' text-attention' : ''}`;
  const statusText = error
    ? error
    : saving
      ? 'Saving…'
      : dirty
        ? 'Unsaved changes'
        : saved
          ? 'Saved'
          : notice
            ? notice
            : readOnly
              ? 'Read-only'
              : 'Saved';

  return (
    <div
      role={warning ? 'alert' : 'status'}
      data-testid="file-view-banner"
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2 ${toneClass}`}
    >
      <span className={iconClass} aria-hidden="true">
        {warning ? <AlertIcon size={14} /> : <StatusIcon size={14} />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-body-ui flex min-w-0 items-center gap-2">
          <TruncatedPath path={path} className="font-mono text-caption" />
          <span className="shrink-0 text-caption text-muted" data-testid="file-view-banner-status">
            {statusText}
          </span>
        </p>
      </div>
      {onSave && !readOnly ? (
        <ViewerButton onClick={onSave} disabled={!dirty || saving}>
          {saving ? 'Saving…' : 'Save'}
        </ViewerButton>
      ) : null}
    </div>
  );
}

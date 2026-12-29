import { AlertIcon, StatusIcon } from './icons';
import { TruncatedPath } from './TruncatedPath';
import { ViewerButton } from './buttons';

export interface FileViewBannerProps {
  path: string;
  dirty: boolean;
  readOnly?: boolean;
  onSave?: () => void;
}

export function FileViewBanner({ path, dirty, readOnly = false, onSave }: FileViewBannerProps) {
  const warning = dirty;
  const toneClass = warning
    ? 'border-attention-muted bg-attention-muted text-default'
    : 'border-muted bg-muted text-default';
  const iconClass = `shrink-0${warning ? ' text-attention' : ''}`;
  const statusText = dirty ? 'Unsaved changes' : readOnly ? 'Read-only' : 'Saved';

  return (
    <div
      role={warning ? 'alert' : 'status'}
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2 ${toneClass}`}
    >
      <span className={iconClass} aria-hidden="true">
        {warning ? <AlertIcon size={14} /> : <StatusIcon size={14} />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-body-ui flex min-w-0 items-center gap-2">
          <TruncatedPath path={path} className="font-mono text-caption" />
          <span className="shrink-0 text-caption text-muted">{statusText}</span>
        </p>
      </div>
      {onSave && !readOnly ? (
        <ViewerButton onClick={onSave} disabled={!dirty}>
          Save
        </ViewerButton>
      ) : null}
    </div>
  );
}

import type { ReactNode } from 'react';
import type { FileBannerTone } from '@shared/domain/files';
import { cx } from '@/lib/utils';
import { TruncatedPath } from './TruncatedPath';
import { AlertIcon, InfoIcon } from './viewerIcons';

export interface FileViewBannerProps {
  path: string;
  dirty: boolean;
  readOnly: boolean;
  onSave?: () => void;
  message?: string;
  tone?: FileBannerTone;
  onReload?: () => void;
  onKeepLocal?: () => void;
  onDiscard?: () => void;
  actions?: ReactNode;
  className?: string;
}

export function FileViewBanner({
  path,
  dirty,
  readOnly,
  onSave,
  message,
  tone = 'info',
  onReload,
  onKeepLocal,
  onDiscard,
  actions,
  className,
}: FileViewBannerProps) {
  const role = tone === 'warning' || tone === 'error' ? 'alert' : 'status';
  return (
    <div className={cx('fv-banner', `fv-banner--${tone}`, className)} role={role}>
      <span className="fv-banner__icon">
        {tone === 'info' ? <InfoIcon size={14} /> : <AlertIcon size={14} />}
      </span>
      <TruncatedPath path={path} className="fv-banner__path" />
      {dirty && <span className="fv-badge fv-badge--dirty">Unsaved changes</span>}
      {readOnly && <span className="fv-badge fv-badge--readonly">Read only</span>}
      {message && <span className="fv-banner__message">{message}</span>}
      <span className="fv-banner__spacer" />
      {actions}
      {onReload && (
        <button type="button" className="fv-btn" onClick={onReload}>
          Reload file
        </button>
      )}
      {onKeepLocal && (
        <button type="button" className="fv-btn" onClick={onKeepLocal}>
          Keep local changes
        </button>
      )}
      {onDiscard && (
        <button type="button" className="fv-btn" onClick={onDiscard} disabled={!dirty}>
          Discard changes
        </button>
      )}
      {onSave && !readOnly && (
        <button type="button" className="fv-btn fv-btn--primary" onClick={onSave} disabled={!dirty}>
          Save changes
        </button>
      )}
    </div>
  );
}

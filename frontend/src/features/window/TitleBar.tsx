import { cx } from '../../lib/utils';
import { ZoomControls } from './ZoomControls';

export interface TitleBarProps {
  title: string;
  subtitle?: string;
  badge?: string;
  showZoomControls?: boolean;
  className?: string;
}

export function TitleBar({ title, subtitle, badge, showZoomControls = true, className }: TitleBarProps) {
  return (
    <header className={cx('window-titlebar', className)} aria-label="Window title bar">
      <div className="window-titlebar-lead">
        {badge ? <span className="window-titlebar-badge">{badge}</span> : null}
        <h1 className="window-titlebar-title">{title}</h1>
        {subtitle ? <span className="window-titlebar-subtitle">{subtitle}</span> : null}
      </div>
      <div className="window-titlebar-drag" aria-hidden="true" />
      {showZoomControls ? <ZoomControls className="window-titlebar-zoom" /> : null}
    </header>
  );
}

import { useEffect, type ReactNode } from 'react';
import { detectDesktopPlatform, installZoomHotkeys, setWindowTitle } from '../../lib/native';
import { cx } from '../../lib/utils';
import { TitleBar } from './TitleBar';

export interface WindowChromeProps {
  title: string;
  subtitle?: string;
  badge?: string;
  showTitleBar?: boolean;
  showZoomControls?: boolean;
  className?: string;
  children: ReactNode;
}

export function WindowChrome({
  title,
  subtitle,
  badge,
  showTitleBar = true,
  showZoomControls = true,
  className,
  children,
}: WindowChromeProps) {
  const platform = detectDesktopPlatform();

  useEffect(() => {
    void setWindowTitle(title);
  }, [title]);

  useEffect(() => installZoomHotkeys(), []);

  return (
    <div className={cx('window-chrome', `window-chrome--${platform}`, className)}>
      {showTitleBar ? (
        <TitleBar title={title} subtitle={subtitle} badge={badge} showZoomControls={showZoomControls} />
      ) : null}
      <div className="window-chrome-content">{children}</div>
    </div>
  );
}

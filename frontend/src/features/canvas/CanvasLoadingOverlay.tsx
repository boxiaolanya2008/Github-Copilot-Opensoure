import { useEffect, useState } from 'react';

export type CanvasLoadingBackground = 'default' | 'muted';

export interface CanvasLoadingOverlayProps {
  loading: boolean;
  label: string;
  background?: CanvasLoadingBackground;
  immediateHide?: boolean;
  insetClassName?: string;
  testId?: string;
  variant?: 'overlay' | 'static';
}

const EXIT_DURATION_MS = 180;

function backgroundClass(background: CanvasLoadingBackground): string {
  return background === 'muted' ? 'bg-muted' : 'bg-default';
}

function LoadingLabel({ label }: { label: string }) {
  return (
    <span className="max-w-sm truncate" title={label}>
      {label}
    </span>
  );
}

export function CanvasLoadingOverlay({
  loading,
  label,
  background = 'default',
  immediateHide = false,
  insetClassName = 'inset-0',
  testId,
  variant = 'overlay',
}: CanvasLoadingOverlayProps) {
  const [visible, setVisible] = useState(loading);
  const [exiting, setExiting] = useState(false);
  const [shownLabel, setShownLabel] = useState(label);

  useEffect(() => {
    if (loading) {
      setVisible(true);
      setExiting(false);
      setShownLabel(label);
      return;
    }
    if (immediateHide) {
      setVisible(false);
      setExiting(false);
      return;
    }
    if (!visible) return;
    setExiting(true);
    const timer = window.setTimeout(() => {
      setVisible(false);
      setExiting(false);
    }, EXIT_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [loading, immediateHide, label, visible]);

  if (variant === 'static') {
    return (
      <div
        data-testid={testId}
        data-canvas-loading-overlay="loading"
        className={`flex size-full items-center justify-center p-6 ${backgroundClass(background)}`}
      >
        <LoadingLabel label={label} />
      </div>
    );
  }

  if (!loading && !visible && !exiting) return null;

  const active = loading;
  const hidden = !loading || undefined;
  const containerClass = [
    'pointer-events-none absolute z-10 flex items-center justify-center p-6 transition-opacity duration-150 ease-out motion-reduce:transition-none',
    insetClassName,
    backgroundClass(background),
    active ? 'opacity-100' : 'opacity-0',
  ].join(' ');

  return (
    <div
      data-testid={testId}
      data-canvas-loading-overlay={active ? 'loading' : 'exiting'}
      aria-hidden={hidden}
      onTransitionEnd={(event) => {
        if (exiting && event.target === event.currentTarget && event.propertyName === 'opacity') {
          setVisible(false);
          setExiting(false);
        }
      }}
      className={containerClass}
    >
      <LoadingLabel label={shownLabel} />
    </div>
  );
}

export default CanvasLoadingOverlay;

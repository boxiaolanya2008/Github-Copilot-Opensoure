import type { ReactNode } from 'react';
import type { CanvasRecord, CanvasTypeDescriptor } from '@shared/domain/canvases';
import { cx } from '@/lib/utils';
import { CanvasIcon } from './CanvasIcon';

export interface CanvasFrameProps {
  canvas?: CanvasRecord;
  descriptor?: CanvasTypeDescriptor;
  title?: string;
  icon?: string;
  meta?: ReactNode;
  status?: ReactNode;
  actions?: ReactNode;
  bare?: boolean;
  banner?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function CanvasFrame({
  canvas,
  descriptor,
  title,
  icon,
  meta,
  status,
  actions,
  bare,
  banner,
  className,
  children,
}: CanvasFrameProps) {
  const resolvedTitle = title ?? canvas?.title ?? 'Canvas';
  const resolvedIcon = icon ?? descriptor?.icon ?? 'extension';
  return (
    <section
      className={cx('canvas-frame', bare && 'canvas-frame--bare', className)}
      data-testid="canvas-frame"
      data-canvas-id={canvas?.id}
      data-canvas-kind={canvas?.kind}
    >
      <header className="canvas-frame-header">
        <div className="canvas-frame-heading">
          <CanvasIcon icon={resolvedIcon} />
          <h2 className="canvas-frame-title" title={resolvedTitle}>
            {resolvedTitle}
          </h2>
          {descriptor ? (
            <span className="canvas-frame-meta">
              <span className="ui-badge">{descriptor.title}</span>
              {status}
            </span>
          ) : status ? (
            <span className="canvas-frame-meta">{status}</span>
          ) : null}
          {meta}
        </div>
        {actions ? <div className="canvas-frame-actions">{actions}</div> : null}
      </header>
      {banner ? <div className="canvas-banner">{banner}</div> : null}
      <div className="canvas-frame-body">{children}</div>
    </section>
  );
}

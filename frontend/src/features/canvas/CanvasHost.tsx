import { Component, type ReactNode } from 'react';
import {
  describeCanvasKind,
  isExtensionCanvasKind,
  type CanvasRecord,
  type CanvasTypeDescriptor,
} from '@shared/domain/canvases';
import { closeCanvas, useCanvasStore } from '@/stores/canvasStore';
import { AppCanvasView } from './AppCanvasView';
import { CanvasFrame } from './CanvasFrame';
import { CanvasEmptyState, CanvasErrorState, CanvasLoadingState } from './CanvasStates';
import { ExtensionCanvasView } from './ExtensionCanvasView';

interface CanvasRenderBoundaryProps {
  children: ReactNode;
  onRetry?: () => void;
}

interface CanvasRenderBoundaryState {
  error: Error | null;
}

class CanvasRenderBoundary extends Component<CanvasRenderBoundaryProps, CanvasRenderBoundaryState> {
  state: CanvasRenderBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): CanvasRenderBoundaryState {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <CanvasErrorState
        title="Canvas failed to render"
        message={error.message || 'Unexpected render error.'}
        onRetry={() => {
          this.setState({ error: null });
          this.props.onRetry?.();
        }}
      />
    );
  }
}

export interface CanvasHostProps {
  canvas: CanvasRecord | null | undefined;
  loading?: boolean;
  error?: string | null;
  onClose?: (id: string) => void;
  onRetry?: () => void;
  bare?: boolean;
  className?: string;
}

export function CanvasHost({ canvas, loading, error, onClose, onRetry, bare, className }: CanvasHostProps) {
  const registry = useCanvasStore((state) => state.registry);
  const savingCanvasIds = useCanvasStore((state) => state.savingCanvasIds);

  if (!canvas) {
    if (loading) return <CanvasLoadingState />;
    if (error) return <CanvasErrorState message={error} onRetry={onRetry} />;
    return <CanvasEmptyState />;
  }

  const descriptor: CanvasTypeDescriptor =
    registry.find((item) => item.kind === canvas.kind) ?? describeCanvasKind(canvas.kind);
  const saving = savingCanvasIds.includes(canvas.id);
  const handleClose = () => {
    if (onClose) onClose(canvas.id);
    else void closeCanvas(canvas.id);
  };
  const extension = isExtensionCanvasKind(canvas.kind);

  return (
    <div className={`canvas-host${className ? ` ${className}` : ''}`}>
      <CanvasFrame
        canvas={canvas}
        descriptor={descriptor}
        bare={bare}
        status={saving ? <span>Saving…</span> : null}
        banner={
          error ? (
            <span>
              {error}
              {onRetry ? (
                <button type="button" className="ui-btn ui-btn--sm ui-btn--ghost" onClick={onRetry}>
                  Retry
                </button>
              ) : null}
            </span>
          ) : null
        }
        actions={
          <button type="button" className="ui-btn ui-btn--sm ui-btn--ghost" onClick={handleClose}>
            Close
          </button>
        }
      >
        <CanvasRenderBoundary key={canvas.id} onRetry={onRetry}>
          {extension ? <ExtensionCanvasView canvas={canvas} /> : <AppCanvasView canvas={canvas} />}
        </CanvasRenderBoundary>
      </CanvasFrame>
    </div>
  );
}

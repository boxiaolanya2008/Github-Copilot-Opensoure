import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import type { CanvasHostMode } from '@shared/domain/canvases';
import { canvasActions, canvasStore, useCanvasStore } from '@/stores/canvasStore';
import { AppCanvasView } from './AppCanvasView';

export interface CanvasHostProps {
  instanceId?: string;
  mode?: CanvasHostMode;
  className?: string;
}

function isRouteSlotInstance(instance: { presentation: string; inWindow?: boolean }): boolean {
  return instance.presentation !== 'window' && instance.inWindow !== true;
}

export function CanvasHost({ instanceId, mode = 'route', className }: CanvasHostProps) {
  const params = useParams<{ instanceId?: string }>();
  const activeInstanceId = instanceId ?? params.instanceId ?? '';
  const instances = useCanvasStore((state) => state.instances);
  const instanceOrder = useCanvasStore((state) => state.instanceOrder);

  useEffect(() => {
    if (!canvasStore.getState().hydrated) canvasActions.hydrate();
  }, []);

  useEffect(() => {
    if (!activeInstanceId) return;
    if (instances[activeInstanceId]) return;
    void canvasActions.loadInstance(activeInstanceId);
  }, [activeInstanceId, instances]);

  if (mode === 'window' || mode === 'embedded') {
    if (!activeInstanceId) return null;
    return (
      <div className={className ?? 'relative h-full min-h-0 min-w-0 overflow-hidden'}>
        <AppCanvasView instanceId={activeInstanceId} mode={mode} isVisible />
      </div>
    );
  }

  const routeInstances = instanceOrder
    .map((id) => instances[id])
    .filter((instance): instance is NonNullable<typeof instance> => !!instance && isRouteSlotInstance(instance));

  if (routeInstances.length === 0) {
    if (!activeInstanceId) return null;
    return (
      <div className={className ?? 'relative h-full min-h-0 min-w-0 overflow-hidden'}>
        <AppCanvasView instanceId={activeInstanceId} mode="route" isVisible />
      </div>
    );
  }

  const hasActive = routeInstances.some((instance) => instance.instanceId === activeInstanceId);
  const containerClass = `relative h-full min-h-0 min-w-0 overflow-hidden ${hasActive ? 'z-[1]' : 'pointer-events-none'}`;
  const ordered = hasActive
    ? [...routeInstances].sort((left, right) => Number(right.instanceId === activeInstanceId) - Number(left.instanceId === activeInstanceId))
    : [...routeInstances];

  return (
    <div className={className ?? containerClass}>
      {ordered.map((instance) => {
        const active = instance.instanceId === activeInstanceId;
        return (
          <div
            key={instance.instanceId}
            className={`absolute inset-0 ${active ? '' : 'hidden'}`}
            {...(!active ? ({ inert: '' } as Record<string, string>) : {})}
            aria-hidden={!active || undefined}
            data-app-builtin-canvas-slot={instance.instanceId}
          >
            <AppCanvasView instanceId={instance.instanceId} mode="route" isVisible={active} />
          </div>
        );
      })}
    </div>
  );
}

export default CanvasHost;

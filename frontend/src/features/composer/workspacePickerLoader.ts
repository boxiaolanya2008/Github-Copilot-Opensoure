import { useEffect, useState, type ComponentType } from 'react';
import type { WorkspacePickerProps } from './types';

type WorkspacePickerComponent = ComponentType<WorkspacePickerProps>;

interface WorkspacePickerModule {
  WorkspacePicker?: WorkspacePickerComponent;
  default?: WorkspacePickerComponent;
}

const pickerModules = import.meta.glob<WorkspacePickerModule>('/src/features/workspacePicker/index.{tsx,ts}');

let resolved = false;
let cached: WorkspacePickerComponent | null = null;
let pending: Promise<WorkspacePickerComponent | null> | null = null;

function loadWorkspacePicker(): Promise<WorkspacePickerComponent | null> {
  if (resolved) return Promise.resolve(cached);
  if (pending) return pending;
  const loaders = Object.values(pickerModules);
  if (loaders.length === 0) {
    resolved = true;
    cached = null;
    return Promise.resolve(null);
  }
  pending = Promise.all(loaders.map((loader) => loader().catch(() => null)))
    .then((loaded) => {
      for (const mod of loaded) {
        if (!mod) continue;
        const component = mod.WorkspacePicker ?? mod.default;
        if (typeof component === 'function') return component;
      }
      return null;
    })
    .then((component) => {
      resolved = true;
      cached = component;
      pending = null;
      return component;
    });
  return pending;
}

export function useWorkspacePickerComponent(): WorkspacePickerComponent | null {
  const [component, setComponent] = useState<WorkspacePickerComponent | null>(() => cached);
  useEffect(() => {
    let cancelled = false;
    void loadWorkspacePicker().then((loaded) => {
      // Component functions must be wrapped: React would otherwise treat a function value as a state updater.
      if (!cancelled) setComponent(() => loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return component;
}

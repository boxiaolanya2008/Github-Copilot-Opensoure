import { useCallback, useMemo, useState } from 'react';
import { useStore } from '@/lib/store';
import { workItemsStore } from '@/features/workItems/workItemsStore';
import type { SavedWorkView } from '@shared/domain/workItems';

const CUSTOM_VIEWS_KEY = 'github-my-work-views';

function readCustomViews(): SavedWorkView[] {
  try {
    const raw = localStorage.getItem(CUSTOM_VIEWS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is SavedWorkView =>
        Boolean(entry) &&
        typeof entry === 'object' &&
        typeof (entry as SavedWorkView).id === 'string' &&
        typeof (entry as SavedWorkView).name === 'string' &&
        typeof (entry as SavedWorkView).query === 'string',
    );
  } catch {
    return [];
  }
}

function writeCustomViews(views: SavedWorkView[]): void {
  try {
    localStorage.setItem(CUSTOM_VIEWS_KEY, JSON.stringify(views));
  } catch {
    return;
  }
}

function uniqueViewName(base: string, existing: SavedWorkView[]): string {
  const names = new Set(existing.map((view) => view.name));
  if (!names.has(base)) return base;
  let index = 2;
  while (names.has(`${base} (${index})`)) index += 1;
  return `${base} (${index})`;
}

export function useMyWorkViews() {
  const serverViews = useStore(workItemsStore, (state) => state.views);
  const [customViews, setCustomViews] = useState<SavedWorkView[]>(() => readCustomViews());

  const views = useMemo(() => {
    const serverIds = new Set(serverViews.map((view) => view.id));
    return [...serverViews, ...customViews.filter((view) => !serverIds.has(view.id))];
  }, [serverViews, customViews]);

  const createView = useCallback(
    (name: string, query: string): SavedWorkView => {
      const next: SavedWorkView = {
        id: `view-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        name,
        itemType: 'issue',
        query,
        builtIn: false,
      };
      setCustomViews((current) => {
        const trimmed = name.trim() || 'New view';
        const named = { ...next, name: uniqueViewName(trimmed, [...serverViews, ...current]) };
        const updated = [...current, named];
        writeCustomViews(updated);
        return updated;
      });
      return next;
    },
    [serverViews],
  );

  const deleteView = useCallback((id: string) => {
    setCustomViews((current) => {
      const updated = current.filter((view) => view.id !== id);
      writeCustomViews(updated);
      return updated;
    });
  }, []);

  return { views, createView, deleteView };
}

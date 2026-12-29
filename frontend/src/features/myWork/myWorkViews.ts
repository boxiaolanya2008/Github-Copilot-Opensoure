import { useCallback, useState } from 'react';
import type { WorkViewTab } from './WorkViewTabs';

const CUSTOM_VIEWS_KEY = 'github-my-work-views';

export const BUILT_IN_MY_WORK_VIEWS: WorkViewTab[] = [
  { id: 'all', name: 'All', query: '', builtIn: true },
  { id: 'assigned', name: 'Assigned to me', query: 'group:assigned', builtIn: true },
  { id: 'review-requested', name: 'Review requested', query: 'group:review_requested', builtIn: true },
  { id: 'authored', name: 'Authored by me', query: 'group:authored', builtIn: true },
  { id: 'notifications', name: 'Notifications', query: 'group:notifications', builtIn: true },
];

function isViewTab(entry: unknown): entry is WorkViewTab {
  if (!entry || typeof entry !== 'object') return false;
  const candidate = entry as Partial<WorkViewTab>;
  return typeof candidate.id === 'string' && typeof candidate.name === 'string' && typeof candidate.query === 'string';
}

function readCustomViews(): WorkViewTab[] {
  try {
    const raw = localStorage.getItem(CUSTOM_VIEWS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isViewTab).map((view) => ({ id: view.id, name: view.name, query: view.query, builtIn: false }));
  } catch {
    return [];
  }
}

function writeCustomViews(views: WorkViewTab[]): void {
  try {
    localStorage.setItem(CUSTOM_VIEWS_KEY, JSON.stringify(views));
  } catch {
    return;
  }
}

function uniqueViewName(base: string, existing: WorkViewTab[]): string {
  const names = new Set(existing.map((view) => view.name));
  if (!names.has(base)) return base;
  let index = 2;
  while (names.has(`${base} (${index})`)) index += 1;
  return `${base} (${index})`;
}

export function useMyWorkViews() {
  const [customViews, setCustomViews] = useState<WorkViewTab[]>(() => readCustomViews());

  const views: WorkViewTab[] = [...BUILT_IN_MY_WORK_VIEWS, ...customViews];

  const createView = useCallback((name: string, query: string): WorkViewTab => {
    const trimmed = name.trim() || 'New view';
    const created: WorkViewTab = {
      id: `view-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      name: trimmed,
      query,
      builtIn: false,
    };
    setCustomViews((current) => {
      const named = { ...created, name: uniqueViewName(trimmed, [...BUILT_IN_MY_WORK_VIEWS, ...current]) };
      const updated = [...current, named];
      writeCustomViews(updated);
      return updated;
    });
    return created;
  }, []);

  const deleteView = useCallback((id: string) => {
    setCustomViews((current) => {
      const updated = current.filter((view) => view.id !== id);
      writeCustomViews(updated);
      return updated;
    });
  }, []);

  return { views, createView, deleteView };
}

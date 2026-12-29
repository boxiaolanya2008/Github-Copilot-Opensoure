import {
  CLOUD_PROJECT_CHANGED_EVENT,
  type CloudProject,
  type CloudProjectChangeEvent,
  type CloudProjectCreateInput,
  type CloudProjectCreateResult,
  type CloudProjectDeleteResult,
  type CloudProjectPatch,
  type CloudProjectsListResult,
  type CloudProjectUpdateResult,
} from '@shared/domain/cloudProjects';
import { createStore, useStore } from '../../lib/store';
import { invoke, rpcErrorMessage, subscribe } from '../../lib/transport';

export interface CloudProjectNotice {
  tone: 'success' | 'error';
  message: string;
}

export interface CloudProjectsState {
  projects: CloudProject[];
  loading: boolean;
  loaded: boolean;
  error: string | null;
  busy: boolean;
  notice: CloudProjectNotice | null;
}

const initialState: CloudProjectsState = {
  projects: [],
  loading: false,
  loaded: false,
  error: null,
  busy: false,
  notice: null,
};

const store = createStore<CloudProjectsState>(initialState);

function sortProjects(projects: CloudProject[]): CloudProject[] {
  return [...projects].sort((a, b) => a.repo.localeCompare(b.repo) || a.agent.localeCompare(b.agent));
}

function upsertProject(projects: CloudProject[], project: CloudProject): CloudProject[] {
  const without = projects.filter((item) => item.id !== project.id && !(item.repo === project.repo && item.agent === project.agent));
  return sortProjects([...without, project]);
}

function applyChangeEvent(event: CloudProjectChangeEvent): void {
  const state = store.getState();
  if (event.action === 'deleted') {
    store.setState({ projects: state.projects.filter((item) => item.id !== event.id) });
    return;
  }
  if (event.project) {
    store.setState({ projects: upsertProject(state.projects, event.project) });
  }
}

let eventsBound = false;

export function bindCloudProjectEvents(): void {
  if (eventsBound) return;
  eventsBound = true;
  subscribe(CLOUD_PROJECT_CHANGED_EVENT, (payload) => {
    if (payload && typeof payload === 'object') applyChangeEvent(payload as CloudProjectChangeEvent);
  });
}

export const cloudProjectsStore = store;

export function useCloudProjectsStore<U>(selector: (state: CloudProjectsState) => U): U {
  return useStore(store, selector);
}

export async function loadCloudProjects(): Promise<void> {
  const current = store.getState();
  if (current.loading) return;
  store.setState({ loading: true, error: null });
  try {
    const result = await invoke<CloudProjectsListResult>('cloudProjects.list');
    store.setState({ projects: sortProjects(result?.projects ?? []), loading: false, loaded: true, error: null });
  } catch (err) {
    store.setState({ loading: false, error: rpcErrorMessage(err) });
  }
}

export async function createCloudProject(input: CloudProjectCreateInput): Promise<CloudProject | null> {
  store.setState({ busy: true });
  try {
    const result = await invoke<CloudProjectCreateResult>('cloudProjects.create', input);
    store.setState((state) => ({
      projects: upsertProject(state.projects, result.project),
      busy: false,
      notice: { tone: 'success', message: `Created cloud project "${result.project.settings.name}".` },
    }));
    return result.project;
  } catch (err) {
    store.setState({ busy: false, notice: { tone: 'error', message: rpcErrorMessage(err) } });
    return null;
  }
}

export async function updateCloudProject(id: string, patch: CloudProjectPatch): Promise<CloudProject | null> {
  store.setState({ busy: true });
  try {
    const result = await invoke<CloudProjectUpdateResult>('cloudProjects.update', { id, patch });
    store.setState((state) => ({
      projects: upsertProject(state.projects, result.project),
      busy: false,
      notice: { tone: 'success', message: 'Changes saved.' },
    }));
    return result.project;
  } catch (err) {
    store.setState({ busy: false, notice: { tone: 'error', message: rpcErrorMessage(err) } });
    return null;
  }
}

export async function deleteCloudProject(id: string): Promise<boolean> {
  store.setState({ busy: true });
  try {
    const result = await invoke<CloudProjectDeleteResult>('cloudProjects.delete', { id });
    store.setState((state) => ({
      projects: state.projects.filter((item) => item.id !== id),
      busy: false,
      notice: result.deleted ? { tone: 'success', message: 'Cloud project deleted.' } : null,
    }));
    return true;
  } catch (err) {
    store.setState({ busy: false, notice: { tone: 'error', message: rpcErrorMessage(err) } });
    return false;
  }
}

export function clearCloudProjectNotice(): void {
  store.setState({ notice: null });
}

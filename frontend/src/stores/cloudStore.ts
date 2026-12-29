import { createStore, useStore } from '@/lib/store';
import { onServerEvent, wsInvoke } from '@/protocol/client';
import {
  CLOUD_COMMANDS,
  CLOUD_EVENTS,
  type CloudCreateFactoryInput,
  type CloudCreateProjectInput,
  type CloudDreamRun,
  type CloudFactory,
  type CloudProject,
  type CloudStartDreamInput,
  type CloudStartWorkflowRunInput,
  type CloudStatus,
  type CloudTakeoffProject,
  type CloudUser,
  type CloudWorkflow,
  type CloudWorkflowRun,
} from '@shared/domain/cloud';
import type { ServerEvent } from '@shared/protocol';

export type CloudConnectionStatus = 'unknown' | 'signed_out' | 'signed_in' | 'error';

export interface CloudStoreState {
  status: CloudConnectionStatus;
  user: CloudUser | null;
  baseUrl: string | null;
  loading: boolean;
  error: string | null;
  projects: CloudProject[];
  workflows: CloudWorkflow[];
  runs: CloudWorkflowRun[];
  takeoffProjects: CloudTakeoffProject[];
  dreams: CloudDreamRun[];
  factories: CloudFactory[];
}

const INITIAL_STATE: CloudStoreState = {
  status: 'unknown',
  user: null,
  baseUrl: null,
  loading: false,
  error: null,
  projects: [],
  workflows: [],
  runs: [],
  takeoffProjects: [],
  dreams: [],
  factories: [],
};

export const cloudStore = createStore<CloudStoreState>(INITIAL_STATE, 'CloudStore');

export function useCloudStore<U>(selector: (state: CloudStoreState) => U): U {
  return useStore(cloudStore, selector);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return 'The cloud request failed. Check your connection and try again.';
}

// Backends may return either the payload directly or wrap it in `{ data: ... }`.
function unwrapData(payload: unknown): unknown {
  if (isRecord(payload) && 'data' in payload && payload.data !== undefined && payload.data !== null) {
    return payload.data;
  }
  return payload;
}

function toList<T>(payload: unknown, keys: string[]): T[] {
  const value = unwrapData(payload);
  if (Array.isArray(value)) return value as T[];
  if (!isRecord(value)) return [];
  if (Array.isArray(value.items)) return value.items as T[];
  for (const key of keys) {
    if (Array.isArray(value[key])) return value[key] as T[];
  }
  return [];
}

function toItem<T>(payload: unknown, keys: string[]): T | null {
  const value = unwrapData(payload);
  if (!isRecord(value)) return null;
  for (const key of keys) {
    if (isRecord(value[key])) return value[key] as T;
  }
  if ('item' in value && isRecord(value.item)) return value.item as T;
  return value as T;
}

function pickUser(source: unknown): CloudUser | null {
  if (!isRecord(source)) return null;
  const candidate = source.user ?? source.account;
  if (isRecord(candidate)) return candidate as unknown as CloudUser;
  if (typeof source.login === 'string') return source as unknown as CloudUser;
  return null;
}

function upsertById<T extends { id: string }>(items: T[], item: T): T[] {
  const exists = items.some((entry) => entry.id === item.id);
  return exists ? items.map((entry) => (entry.id === item.id ? item : entry)) : [...items, item];
}

export async function refreshStatus(): Promise<CloudConnectionStatus> {
  cloudStore.setState({ loading: true, error: null });
  try {
    const payload = unwrapData(await wsInvoke<CloudStatus>(CLOUD_COMMANDS.status));
    const record = isRecord(payload) ? payload : {};
    const authenticated = record.authenticated === true || record.signedIn === true;
    const baseUrl = typeof record.baseUrl === 'string' && record.baseUrl ? record.baseUrl : cloudStore.getState().baseUrl;
    if (authenticated) {
      const user = pickUser(record) ?? cloudStore.getState().user;
      cloudStore.setState({ status: 'signed_in', user, baseUrl, loading: false, error: null });
    } else {
      cloudStore.setState({ status: 'signed_out', user: null, baseUrl, loading: false, error: null });
    }
    return cloudStore.getState().status;
  } catch (error) {
    cloudStore.setState({ status: 'error', loading: false, error: errorMessage(error) });
    return 'error';
  }
}

export async function completeAuth(ticket: string, state?: string): Promise<CloudUser | null> {
  const trimmed = ticket.trim();
  if (!trimmed) {
    cloudStore.setState({ status: 'error', loading: false, error: 'A sign-in ticket is required.' });
    return null;
  }
  cloudStore.setState({ loading: true, error: null });
  try {
    const params: Record<string, unknown> = { ticket: trimmed };
    const trimmedState = state?.trim();
    if (trimmedState) params.state = trimmedState;
    const payload = unwrapData(
      await wsInvoke(CLOUD_COMMANDS.authComplete, params, { queueIfDisconnected: false }),
    );
    const user = pickUser(payload) ?? cloudStore.getState().user;
    const baseUrl = isRecord(payload) && typeof payload.baseUrl === 'string' ? payload.baseUrl : cloudStore.getState().baseUrl;
    cloudStore.setState({ status: 'signed_in', user, baseUrl, loading: false, error: null });
    return user;
  } catch (error) {
    cloudStore.setState({ status: 'error', loading: false, error: errorMessage(error) });
    return null;
  }
}

export async function refreshMe(): Promise<CloudUser | null> {
  cloudStore.setState({ loading: true, error: null });
  try {
    const payload = unwrapData(await wsInvoke(CLOUD_COMMANDS.me));
    const user = pickUser(payload) ?? (isRecord(payload) ? (payload as unknown as CloudUser) : null);
    if (!user) throw new Error('The cloud profile response did not include a user.');
    cloudStore.setState({ status: 'signed_in', user, loading: false, error: null });
    return user;
  } catch (error) {
    cloudStore.setState({ loading: false, error: errorMessage(error) });
    return null;
  }
}

export async function logout(): Promise<void> {
  cloudStore.setState({ loading: true, error: null });
  let failure: string | null = null;
  try {
    await wsInvoke(CLOUD_COMMANDS.logout, {}, { queueIfDisconnected: false });
  } catch (error) {
    failure = errorMessage(error);
  }
  cloudStore.setState({
    status: 'signed_out',
    user: null,
    loading: false,
    error: failure,
    projects: [],
    workflows: [],
    runs: [],
    takeoffProjects: [],
    dreams: [],
    factories: [],
  });
}

export async function loadProjects(): Promise<CloudProject[]> {
  cloudStore.setState({ loading: true, error: null });
  try {
    const list = toList<CloudProject>(await wsInvoke(CLOUD_COMMANDS.listProjects), ['projects']);
    cloudStore.setState({ projects: list, loading: false, error: null });
    return list;
  } catch (error) {
    cloudStore.setState({ loading: false, error: errorMessage(error) });
    return cloudStore.getState().projects;
  }
}

export async function createProject(input: CloudCreateProjectInput): Promise<CloudProject | null> {
  cloudStore.setState({ loading: true, error: null });
  try {
    const payload = await wsInvoke(CLOUD_COMMANDS.createProject, {
      name: input.name,
      description: input.description,
      goal: input.goal,
      repository: input.repository ?? null,
    });
    const project = toItem<CloudProject>(payload, ['project']);
    if (!project || typeof project.id !== 'string') throw new Error('The cloud project response was invalid.');
    cloudStore.setState((state) => ({
      projects: upsertById(state.projects, project),
      loading: false,
      error: null,
    }));
    return project;
  } catch (error) {
    cloudStore.setState({ loading: false, error: errorMessage(error) });
    return null;
  }
}

function collectRuns(payload: unknown): CloudWorkflowRun[] {
  const value = unwrapData(payload);
  if (isRecord(value) && Array.isArray(value.runs)) return value.runs as CloudWorkflowRun[];
  return [];
}

export async function loadWorkflows(): Promise<CloudWorkflow[]> {
  cloudStore.setState({ loading: true, error: null });
  try {
    const payload = await wsInvoke(CLOUD_COMMANDS.listWorkflows);
    const workflows = toList<CloudWorkflow>(payload, ['workflows']);
    const runs = collectRuns(payload);
    cloudStore.setState((state) => ({
      workflows,
      runs: runs.length > 0 ? runs.reduce<CloudWorkflowRun[]>((acc, run) => upsertById(acc, run), state.runs) : state.runs,
      loading: false,
      error: null,
    }));
    return workflows;
  } catch (error) {
    cloudStore.setState({ loading: false, error: errorMessage(error) });
    return cloudStore.getState().workflows;
  }
}

export async function startWorkflowRun(input: CloudStartWorkflowRunInput): Promise<CloudWorkflowRun | null> {
  cloudStore.setState({ loading: true, error: null });
  try {
    const payload = await wsInvoke(CLOUD_COMMANDS.startWorkflowRun, {
      workflow_id: input.workflowId,
      branch: input.branch,
      prompt: input.prompt,
    });
    const run = toItem<CloudWorkflowRun>(payload, ['run']);
    if (!run || typeof run.id !== 'string') throw new Error('The cloud workflow run response was invalid.');
    cloudStore.setState((state) => ({
      runs: upsertById(state.runs, run),
      loading: false,
      error: null,
    }));
    return run;
  } catch (error) {
    cloudStore.setState({ loading: false, error: errorMessage(error) });
    return null;
  }
}

export async function loadTakeoff(): Promise<CloudTakeoffProject[]> {
  cloudStore.setState({ loading: true, error: null });
  try {
    const list = toList<CloudTakeoffProject>(await wsInvoke(CLOUD_COMMANDS.listTakeoffProjects), ['projects', 'takeoffProjects', 'takeoff_projects']);
    cloudStore.setState({ takeoffProjects: list, loading: false, error: null });
    return list;
  } catch (error) {
    cloudStore.setState({ loading: false, error: errorMessage(error) });
    return cloudStore.getState().takeoffProjects;
  }
}

export async function loadDreams(): Promise<CloudDreamRun[]> {
  cloudStore.setState({ loading: true, error: null });
  try {
    const list = toList<CloudDreamRun>(await wsInvoke(CLOUD_COMMANDS.listDreams), ['dreams', 'runs']);
    cloudStore.setState({ dreams: list, loading: false, error: null });
    return list;
  } catch (error) {
    cloudStore.setState({ loading: false, error: errorMessage(error) });
    return cloudStore.getState().dreams;
  }
}

export async function startDream(input: CloudStartDreamInput): Promise<CloudDreamRun | null> {
  cloudStore.setState({ loading: true, error: null });
  try {
    const payload = await wsInvoke(CLOUD_COMMANDS.startDream, {
      scope: input.scope,
      kind: input.kind,
      label: input.label,
      repository: input.repository ?? null,
      prompt: input.prompt,
    });
    const dream = toItem<CloudDreamRun>(payload, ['dream', 'run']);
    if (!dream || typeof dream.id !== 'string') throw new Error('The cloud dream response was invalid.');
    cloudStore.setState((state) => ({
      dreams: upsertById(state.dreams, dream),
      loading: false,
      error: null,
    }));
    return dream;
  } catch (error) {
    cloudStore.setState({ loading: false, error: errorMessage(error) });
    return null;
  }
}

export async function loadFactories(): Promise<CloudFactory[]> {
  cloudStore.setState({ loading: true, error: null });
  try {
    const list = toList<CloudFactory>(await wsInvoke(CLOUD_COMMANDS.listFactories), ['factories', 'softwareFactories']);
    cloudStore.setState({ factories: list, loading: false, error: null });
    return list;
  } catch (error) {
    cloudStore.setState({ loading: false, error: errorMessage(error) });
    return cloudStore.getState().factories;
  }
}

export async function createFactory(input: CloudCreateFactoryInput): Promise<CloudFactory | null> {
  cloudStore.setState({ loading: true, error: null });
  try {
    const payload = await wsInvoke(CLOUD_COMMANDS.createFactory, {
      name: input.name,
      repository: input.repository,
      description: input.description,
    });
    const factory = toItem<CloudFactory>(payload, ['factory']);
    if (!factory || typeof factory.id !== 'string') throw new Error('The cloud factory response was invalid.');
    cloudStore.setState((state) => ({
      factories: upsertById(state.factories, factory),
      loading: false,
      error: null,
    }));
    return factory;
  } catch (error) {
    cloudStore.setState({ loading: false, error: errorMessage(error) });
    return null;
  }
}

export function clearCloudError(): void {
  cloudStore.setState({ error: null });
}

export function resetCloudStore(): void {
  cloudStore.setState(INITIAL_STATE);
}

function applyStatusEvent(event: ServerEvent): void {
  const authenticated = event.authenticated === true;
  const user = pickUser(event) ?? (authenticated ? pickUser(event.data) : null);
  const baseUrl = typeof event.baseUrl === 'string' && event.baseUrl ? event.baseUrl : cloudStore.getState().baseUrl;
  if (authenticated) {
    cloudStore.setState({
      status: 'signed_in',
      user: user ?? cloudStore.getState().user,
      baseUrl,
      loading: false,
      error: null,
    });
  } else {
    cloudStore.setState({ status: 'signed_out', user: null, baseUrl, loading: false, error: null });
  }
}

function handleCloudEvent(event: ServerEvent): void {
  switch (event.type) {
    case CLOUD_EVENTS.authSucceeded: {
      const user = pickUser(event) ?? pickUser(event.data) ?? pickUser(unwrapData(event));
      const baseUrl = typeof event.baseUrl === 'string' && event.baseUrl ? event.baseUrl : cloudStore.getState().baseUrl;
      cloudStore.setState({ status: 'signed_in', user: user ?? cloudStore.getState().user, baseUrl, loading: false, error: null });
      break;
    }
    case CLOUD_EVENTS.authFailed: {
      const detail = typeof event.error === 'string' ? event.error : typeof event.message === 'string' ? event.message : null;
      cloudStore.setState({ status: 'error', loading: false, error: detail ?? 'Cloud sign-in failed. Please try again.' });
      break;
    }
    case CLOUD_EVENTS.authCancelled:
      cloudStore.setState((state) => ({
        status: state.status === 'signed_in' ? 'signed_in' : 'signed_out',
        loading: false,
        error: null,
      }));
      break;
    case CLOUD_EVENTS.statusChanged:
      applyStatusEvent(event);
      break;
    case CLOUD_EVENTS.sessionExpired:
      cloudStore.setState({
        status: 'signed_out',
        user: null,
        loading: false,
        error: 'Your cloud session expired. Sign in again to continue.',
      });
      break;
    default:
      break;
  }
}

let unbindCloudEvents: (() => void) | null = null;

export function bindCloudEvents(): () => void {
  if (!unbindCloudEvents) {
    const off = onServerEvent(handleCloudEvent);
    unbindCloudEvents = () => {
      off();
      unbindCloudEvents = null;
    };
  }
  return unbindCloudEvents;
}

bindCloudEvents();

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServerEvent } from '../shared/src/protocol';

type ServerEventHandler = (event: ServerEvent) => void;

const invokeMock = vi.fn();
const listeners = new Set<ServerEventHandler>();

vi.mock('@/protocol/client', () => ({
  wsInvoke: (...args: unknown[]) => invokeMock(...args),
  onServerEvent: (handler: ServerEventHandler) => {
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  },
}));

const cloud = await import('../frontend/src/stores/cloudStore');

function emitEvent(event: ServerEvent) {
  for (const listener of Array.from(listeners)) listener(event);
}

const user = { id: 'u1', login: 'octocat', name: 'The Octocat', email: 'octocat@example.com' };
const project = { id: 'p1', name: 'Demo project' };
const workflow = { id: 'w1', name: 'Nightly build' };
const run = { id: 'r1', workflowId: 'w1', status: 'running' };

describe('cloudStore state machine', () => {
  beforeEach(() => {
    invokeMock.mockReset();
    cloud.resetCloudStore();
  });

  it('starts from an idle unknown state', () => {
    const state = cloud.cloudStore.getState();
    expect(state.status).toBe('unknown');
    expect(state.user).toBeNull();
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
    expect(state.projects).toEqual([]);
    expect(state.workflows).toEqual([]);
    expect(state.runs).toEqual([]);
    expect(state.takeoffProjects).toEqual([]);
    expect(state.dreams).toEqual([]);
    expect(state.factories).toEqual([]);
  });

  it('refreshStatus moves signed_out to signed_in when the backend reports an authenticated session', async () => {
    invokeMock.mockResolvedValueOnce({ authenticated: false, baseUrl: 'http://kcool.work' });
    await expect(cloud.refreshStatus()).resolves.toBe('signed_out');
    expect(invokeMock).toHaveBeenLastCalledWith('cloud_status');
    expect(cloud.cloudStore.getState().status).toBe('signed_out');
    expect(cloud.cloudStore.getState().baseUrl).toBe('http://kcool.work');

    invokeMock.mockResolvedValueOnce({ data: { authenticated: true, user, baseUrl: 'http://kcool.work' } });
    await expect(cloud.refreshStatus()).resolves.toBe('signed_in');
    const state = cloud.cloudStore.getState();
    expect(state.status).toBe('signed_in');
    expect(state.user).toEqual(user);
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
  });

  it('refreshStatus records errors without throwing', async () => {
    invokeMock.mockRejectedValueOnce(new Error('socket closed'));
    await expect(cloud.refreshStatus()).resolves.toBe('error');
    const state = cloud.cloudStore.getState();
    expect(state.status).toBe('error');
    expect(state.error).toBe('socket closed');
    expect(state.loading).toBe(false);
  });

  it('completeAuth sends the trimmed ticket to cloud_auth_complete and signs in', async () => {
    invokeMock.mockResolvedValueOnce({ data: { authenticated: true, user, account: user, baseUrl: 'http://kcool.work' } });
    const result = await cloud.completeAuth('  ticket-abc  ');
    expect(result).toEqual(user);
    expect(invokeMock).toHaveBeenCalledWith('cloud_auth_complete', { ticket: 'ticket-abc' }, { queueIfDisconnected: false });
    const state = cloud.cloudStore.getState();
    expect(state.status).toBe('signed_in');
    expect(state.user).toEqual(user);
    expect(state.baseUrl).toBe('http://kcool.work');
    expect(state.error).toBeNull();
  });

  it('completeAuth forwards the pending state to cloud_auth_complete when provided', async () => {
    invokeMock.mockResolvedValueOnce({ data: { authenticated: true, user, account: user } });
    await expect(cloud.completeAuth('ticket-abc', '  state-42  ')).resolves.toEqual(user);
    expect(invokeMock).toHaveBeenCalledWith(
      'cloud_auth_complete',
      { ticket: 'ticket-abc', state: 'state-42' },
      { queueIfDisconnected: false },
    );
    expect(cloud.cloudStore.getState().status).toBe('signed_in');
  });

  it('completeAuth omits a blank state and surfaces state_mismatch errors', async () => {
    invokeMock.mockResolvedValueOnce({ data: { authenticated: true, user } });
    await cloud.completeAuth('ticket-abc', '   ');
    expect(invokeMock).toHaveBeenLastCalledWith('cloud_auth_complete', { ticket: 'ticket-abc' }, { queueIfDisconnected: false });

    invokeMock.mockRejectedValueOnce(new Error('state_mismatch'));
    await expect(cloud.completeAuth('ticket-abc', 'wrong-state')).resolves.toBeNull();
    expect(cloud.cloudStore.getState().status).toBe('error');
    expect(cloud.cloudStore.getState().error).toBe('state_mismatch');
  });

  it('completeAuth rejects an empty ticket without invoking the backend', async () => {
    const result = await cloud.completeAuth('   ');
    expect(result).toBeNull();
    expect(invokeMock).not.toHaveBeenCalled();
    const state = cloud.cloudStore.getState();
    expect(state.status).toBe('error');
    expect(state.error).toBeTruthy();
  });

  it('completeAuth records backend failures and stays usable', async () => {
    invokeMock.mockRejectedValueOnce(new Error('ticket_expired'));
    await expect(cloud.completeAuth('expired')).resolves.toBeNull();
    expect(cloud.cloudStore.getState().status).toBe('error');
    expect(cloud.cloudStore.getState().error).toBe('ticket_expired');
    expect(cloud.cloudStore.getState().loading).toBe(false);
  });

  it('logout calls cloud_logout and clears user and cached cloud data', async () => {
    cloud.cloudStore.setState({
      status: 'signed_in',
      user,
      projects: [project] as never,
      workflows: [workflow] as never,
      runs: [run] as never,
      takeoffProjects: [{ id: 't1' }] as never,
      dreams: [{ id: 'd1' }] as never,
      factories: [{ id: 'f1' }] as never,
    });
    invokeMock.mockResolvedValueOnce({ ok: true });
    await cloud.logout();
    expect(invokeMock).toHaveBeenCalledWith('cloud_logout', {}, { queueIfDisconnected: false });
    const state = cloud.cloudStore.getState();
    expect(state.status).toBe('signed_out');
    expect(state.user).toBeNull();
    expect(state.projects).toEqual([]);
    expect(state.workflows).toEqual([]);
    expect(state.runs).toEqual([]);
    expect(state.takeoffProjects).toEqual([]);
    expect(state.dreams).toEqual([]);
    expect(state.factories).toEqual([]);
    expect(state.error).toBeNull();
  });

  it('logout still signs out locally when the backend call fails', async () => {
    cloud.cloudStore.setState({ status: 'signed_in', user, projects: [project] as never });
    invokeMock.mockRejectedValueOnce(new Error('cloud_unavailable'));
    await expect(cloud.logout()).resolves.toBeUndefined();
    const state = cloud.cloudStore.getState();
    expect(state.status).toBe('signed_out');
    expect(state.user).toBeNull();
    expect(state.projects).toEqual([]);
    expect(state.error).toBe('cloud_unavailable');
  });

  it('refreshMe updates the signed-in user from a wrapped payload', async () => {
    invokeMock.mockResolvedValueOnce({ data: { user } });
    await expect(cloud.refreshMe()).resolves.toEqual(user);
    expect(invokeMock).toHaveBeenLastCalledWith('cloud_me');
    expect(cloud.cloudStore.getState().status).toBe('signed_in');
    expect(cloud.cloudStore.getState().user).toEqual(user);
  });

  it('refreshMe records an error when the profile is unavailable', async () => {
    invokeMock.mockRejectedValueOnce(new Error('unauthorized'));
    await expect(cloud.refreshMe()).resolves.toBeNull();
    expect(cloud.cloudStore.getState().error).toBe('unauthorized');
    expect(cloud.cloudStore.getState().loading).toBe(false);
  });

  it('loadProjects fills the project list from either shape and falls back on failure', async () => {
    invokeMock.mockResolvedValueOnce({ data: { projects: [project] } });
    await expect(cloud.loadProjects()).resolves.toEqual([project]);
    expect(invokeMock).toHaveBeenLastCalledWith('cloud_list_projects');
    expect(cloud.cloudStore.getState().projects).toEqual([project]);

    invokeMock.mockRejectedValueOnce(new Error('network_error'));
    const result = await cloud.loadProjects();
    expect(result).toEqual([project]);
    const state = cloud.cloudStore.getState();
    expect(state.error).toBe('network_error');
    expect(state.loading).toBe(false);
    expect(state.projects).toEqual([project]);
  });

  it('createProject upserts the created project and rejects invalid responses', async () => {
    invokeMock.mockResolvedValueOnce({ item: project, source: 'local' });
    await expect(cloud.createProject({ name: 'Demo project' })).resolves.toEqual(project);
    expect(invokeMock).toHaveBeenLastCalledWith('cloud_create_project', {
      name: 'Demo project',
      description: undefined,
      goal: undefined,
      repository: null,
    });
    expect(cloud.cloudStore.getState().projects).toEqual([project]);

    const updated = { id: 'p1', name: 'Renamed project' };
    invokeMock.mockResolvedValueOnce({ project: updated });
    await expect(cloud.createProject({ name: 'Renamed project' })).resolves.toEqual(updated);
    expect(cloud.cloudStore.getState().projects).toEqual([updated]);

    invokeMock.mockResolvedValueOnce({});
    await expect(cloud.createProject({ name: 'Broken' })).resolves.toBeNull();
    expect(cloud.cloudStore.getState().error).toBeTruthy();
    expect(cloud.cloudStore.getState().projects).toEqual([updated]);
  });

  it('loadWorkflows and startWorkflowRun merge workflows and runs', async () => {
    invokeMock.mockResolvedValueOnce({ data: { workflows: [workflow], runs: [run] } });
    await expect(cloud.loadWorkflows()).resolves.toEqual([workflow]);
    expect(cloud.cloudStore.getState().workflows).toEqual([workflow]);
    expect(cloud.cloudStore.getState().runs).toEqual([run]);

    const nextRun = { id: 'r2', workflowId: 'w1', status: 'queued' };
    invokeMock.mockResolvedValueOnce({ run: nextRun });
    await expect(cloud.startWorkflowRun({ workflowId: 'w1', branch: 'main' })).resolves.toEqual(nextRun);
    expect(invokeMock).toHaveBeenLastCalledWith('cloud_start_workflow_run', {
      workflow_id: 'w1',
      branch: 'main',
      prompt: undefined,
    });
    expect(cloud.cloudStore.getState().runs).toEqual([run, nextRun]);

    invokeMock.mockRejectedValueOnce(new Error('cloud_unavailable'));
    await expect(cloud.startWorkflowRun({ workflowId: 'w1' })).resolves.toBeNull();
    expect(cloud.cloudStore.getState().error).toBe('cloud_unavailable');
  });

  it('loads takeoff projects, dreams and factories with failure fallback', async () => {
    invokeMock.mockResolvedValueOnce({ data: { projects: [{ id: 't1' }] } });
    await expect(cloud.loadTakeoff()).resolves.toEqual([{ id: 't1' }]);
    expect(invokeMock).toHaveBeenLastCalledWith('cloud_list_takeoff_projects');

    invokeMock.mockResolvedValueOnce({ dreams: [{ id: 'd1' }] });
    await expect(cloud.loadDreams()).resolves.toEqual([{ id: 'd1' }]);
    expect(invokeMock).toHaveBeenLastCalledWith('cloud_list_dreams');

    invokeMock.mockResolvedValueOnce({ factories: [{ id: 'f1' }] });
    await expect(cloud.loadFactories()).resolves.toEqual([{ id: 'f1' }]);
    expect(invokeMock).toHaveBeenLastCalledWith('cloud_list_factories');

    invokeMock.mockRejectedValueOnce(new Error('offline'));
    await expect(cloud.loadFactories()).resolves.toEqual([{ id: 'f1' }]);
    expect(cloud.cloudStore.getState().error).toBe('offline');
  });

  it('startDream and createFactory upsert into the store', async () => {
    invokeMock.mockResolvedValueOnce({ run: { id: 'd2', kind: 'repository' } });
    await expect(cloud.startDream({ scope: 'repository', kind: 'repository' as never })).resolves.toEqual({
      id: 'd2',
      kind: 'repository',
    });
    expect(invokeMock).toHaveBeenLastCalledWith('cloud_start_dream', {
      scope: 'repository',
      kind: 'repository',
      label: undefined,
      repository: null,
      prompt: undefined,
    });
    expect(cloud.cloudStore.getState().dreams).toEqual([{ id: 'd2', kind: 'repository' }]);

    invokeMock.mockResolvedValueOnce({ factory: { id: 'f2', name: 'Factory' } });
    await expect(
      cloud.createFactory({ name: 'Factory', repository: { owner: 'octo', name: 'repo' } as never }),
    ).resolves.toEqual({ id: 'f2', name: 'Factory' });
    expect(cloud.cloudStore.getState().factories).toEqual([{ id: 'f2', name: 'Factory' }]);
  });

  it('clearCloudError clears the error flag', () => {
    cloud.cloudStore.setState({ error: 'boom' });
    cloud.clearCloudError();
    expect(cloud.cloudStore.getState().error).toBeNull();
  });
});

describe('cloudStore server events', () => {
  beforeEach(() => {
    cloud.resetCloudStore();
  });

  it('signs in on cloud_auth_succeeded and signs out on cloud_session_expired', () => {
    expect(listeners.size).toBeGreaterThan(0);
    emitEvent({ type: 'cloud_auth_succeeded', user });
    expect(cloud.cloudStore.getState().status).toBe('signed_in');
    expect(cloud.cloudStore.getState().user).toEqual(user);

    emitEvent({ type: 'cloud_session_expired' });
    const state = cloud.cloudStore.getState();
    expect(state.status).toBe('signed_out');
    expect(state.user).toBeNull();
    expect(state.error).toBeTruthy();
  });

  it('records errors on cloud_auth_failed and reacts to cloud_status_changed', () => {
    emitEvent({ type: 'cloud_auth_failed', error: 'ticket_invalid' });
    expect(cloud.cloudStore.getState().status).toBe('error');
    expect(cloud.cloudStore.getState().error).toBe('ticket_invalid');

    emitEvent({ type: 'cloud_status_changed', authenticated: true, user });
    expect(cloud.cloudStore.getState().status).toBe('signed_in');
    expect(cloud.cloudStore.getState().user).toEqual(user);

    emitEvent({ type: 'cloud_status_changed', authenticated: false });
    expect(cloud.cloudStore.getState().status).toBe('signed_out');
    expect(cloud.cloudStore.getState().user).toBeNull();
  });

  it('bindCloudEvents is idempotent and returns the shared unbind function', () => {
    const before = listeners.size;
    const first = cloud.bindCloudEvents();
    const second = cloud.bindCloudEvents();
    expect(listeners.size).toBe(before);
    expect(first).toBe(second);
  });
});

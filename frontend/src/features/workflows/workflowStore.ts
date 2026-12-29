import { createStore, useStore } from '@/lib/store';
import type { CloudWorkflow, CloudWorkflowRun, Workflow, WorkflowGroup, WorkflowRun } from '@shared/domain/workflows';
import * as api from './workflowApi';

export interface WorkflowDomainState {
  workflows: Workflow[];
  cloudWorkflows: CloudWorkflow[];
  runs: Record<string, WorkflowRun[]>;
  cloudRunsByWorkflow: Record<string, CloudWorkflowRun[]>;
  groups: WorkflowGroup[];
  hasLoaded: boolean;
  isLoading: boolean;
  isCloudLoading: boolean;
  groupsLoading: boolean;
  loadError: string | null;
  cloudError: string | null;
  groupError: string | null;
}

const initialState: WorkflowDomainState = {
  workflows: [],
  cloudWorkflows: [],
  runs: {},
  cloudRunsByWorkflow: {},
  groups: [],
  hasLoaded: false,
  isLoading: false,
  isCloudLoading: false,
  groupsLoading: false,
  loadError: null,
  cloudError: null,
  groupError: null,
};

export const workflowStore = createStore<WorkflowDomainState>(initialState);

export function useWorkflowDomain<U>(selector: (state: WorkflowDomainState) => U): U {
  return useStore(workflowStore, selector);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function loadWorkflows(): Promise<void> {
  workflowStore.setState({ isLoading: true, loadError: null });
  try {
    const workflows = await api.listWorkflows();
    workflowStore.setState({ workflows, isLoading: false, hasLoaded: true, loadError: null });
  } catch (error) {
    workflowStore.setState({ isLoading: false, hasLoaded: true, loadError: errorMessage(error) });
  }
}

export async function loadCloudWorkflows(): Promise<void> {
  workflowStore.setState({ isCloudLoading: true, cloudError: null });
  try {
    const cloudWorkflows = await api.listCloudWorkflows();
    workflowStore.setState({ cloudWorkflows, isCloudLoading: false, cloudError: null });
  } catch (error) {
    workflowStore.setState({ isCloudLoading: false, cloudError: errorMessage(error) });
  }
}

export async function loadGroups(): Promise<void> {
  workflowStore.setState({ groupsLoading: true, groupError: null });
  try {
    const groups = await api.listAutomationGroups();
    workflowStore.setState({ groups, groupsLoading: false, groupError: null });
  } catch (error) {
    workflowStore.setState({ groupsLoading: false, groupError: errorMessage(error) });
  }
}

export async function loadRuns(workflowId: string): Promise<void> {
  try {
    const runs = await api.listWorkflowRuns(workflowId);
    workflowStore.setState((state) => ({ runs: { ...state.runs, [workflowId]: runs } }));
  } catch {
    workflowStore.setState((state) => ({ runs: { ...state.runs, [workflowId]: state.runs[workflowId] ?? [] } }));
  }
}

export async function loadAllRuns(): Promise<void> {
  try {
    const runs = await api.listWorkflowRuns();
    const grouped: Record<string, WorkflowRun[]> = {};
    for (const run of runs) (grouped[run.workflowId] ??= []).push(run);
    workflowStore.setState({ runs: grouped });
  } catch {
    // Keep previously loaded runs when the request fails.
  }
}

export async function loadCloudRuns(workflowId: string): Promise<CloudWorkflowRun[]> {
  try {
    const runs = await api.listCloudWorkflowRuns(workflowId);
    workflowStore.setState((state) => ({ cloudRunsByWorkflow: { ...state.cloudRunsByWorkflow, [workflowId]: runs } }));
    return runs;
  } catch {
    return workflowStore.getState().cloudRunsByWorkflow[workflowId] ?? [];
  }
}

export async function refreshWorkflowDomain(): Promise<void> {
  await Promise.all([loadWorkflows(), loadCloudWorkflows(), loadGroups(), loadAllRuns()]);
}

export async function createWorkflow(input: Record<string, unknown>): Promise<Workflow> {
  const result = await api.createWorkflow(input);
  if (result.workflow && 'source' in result.workflow) {
    workflowStore.setState((state) => ({ workflows: [result.workflow as Workflow, ...state.workflows] }));
  } else {
    await loadCloudWorkflows();
  }
  return result.workflow;
}

export async function updateWorkflowById(id: string, patch: Record<string, unknown>): Promise<void> {
  const updated = await api.updateWorkflow(id, patch);
  workflowStore.setState((state) => ({ workflows: state.workflows.map((w) => (w.id === id ? updated : w)) }));
}

export async function updateCloudWorkflowById(id: string, patch: Record<string, unknown>): Promise<void> {
  const updated = await api.updateCloudWorkflow(id, patch);
  workflowStore.setState((state) => ({ cloudWorkflows: state.cloudWorkflows.map((w) => (w.id === id ? updated : w)) }));
}

export async function toggleWorkflowEnabled(id: string): Promise<void> {
  const workflow = workflowStore.getState().workflows.find((w) => w.id === id);
  if (!workflow) return;
  await updateWorkflowById(id, { disabled: !workflow.disabled });
}

export async function toggleCloudWorkflowEnabled(id: string): Promise<void> {
  const workflow = workflowStore.getState().cloudWorkflows.find((w) => w.id === id);
  if (!workflow) return;
  await updateCloudWorkflowById(id, { disabled: !workflow.disabled });
}

export async function removeWorkflow(id: string): Promise<void> {
  await api.deleteWorkflow(id);
  workflowStore.setState((state) => ({
    workflows: state.workflows.filter((w) => w.id !== id),
    runs: Object.fromEntries(Object.entries(state.runs).filter(([key]) => key !== id)),
    groups: state.groups.map((group) => ({ ...group, memberIds: group.memberIds.filter((memberId) => memberId !== id) })),
  }));
}

export async function removeCloudWorkflow(id: string): Promise<void> {
  await api.deleteCloudWorkflow(id);
  workflowStore.setState((state) => ({
    cloudWorkflows: state.cloudWorkflows.filter((w) => w.id !== id),
    cloudRunsByWorkflow: Object.fromEntries(Object.entries(state.cloudRunsByWorkflow).filter(([key]) => key !== id)),
  }));
}

export async function runWorkflow(id: string): Promise<WorkflowRun> {
  const run = await api.runWorkflowNow(id);
  workflowStore.setState((state) => ({
    runs: { ...state.runs, [id]: [run, ...(state.runs[id] ?? [])] },
  }));
  return run;
}

export async function runCloudWorkflow(id: string): Promise<CloudWorkflowRun> {
  const run = await api.runCloudWorkflowNow(id);
  workflowStore.setState((state) => ({
    cloudRunsByWorkflow: { ...state.cloudRunsByWorkflow, [id]: [run, ...(state.cloudRunsByWorkflow[id] ?? [])] },
  }));
  return run;
}

export async function stopRun(runId: string, workflowId: string, cloud = false): Promise<void> {
  const run = await api.cancelWorkflowRun(runId);
  if (cloud) {
    workflowStore.setState((state) => ({
      cloudRunsByWorkflow: {
        ...state.cloudRunsByWorkflow,
        [workflowId]: (state.cloudRunsByWorkflow[workflowId] ?? []).map((item) => (item.id === runId ? { ...item, status: run.status } : item)),
      },
    }));
  } else {
    workflowStore.setState((state) => ({
      runs: {
        ...state.runs,
        [workflowId]: (state.runs[workflowId] ?? []).map((item) => (item.id === runId ? { ...item, status: run.status, finishedAt: run.finishedAt } : item)),
      },
    }));
  }
}

export async function removeRun(runId: string, workflowId: string): Promise<void> {
  await api.deleteWorkflowRun(runId);
  workflowStore.setState((state) => ({
    runs: { ...state.runs, [workflowId]: (state.runs[workflowId] ?? []).filter((item) => item.id !== runId) },
  }));
}

export async function createGroup(name: string, description?: string): Promise<WorkflowGroup> {
  const group = await api.createAutomationGroup({ name, description });
  workflowStore.setState((state) => ({ groups: [...state.groups, group] }));
  return group;
}

export async function updateGroup(id: string, patch: { name?: string; description?: string }): Promise<WorkflowGroup> {
  const group = await api.updateAutomationGroup(id, patch);
  workflowStore.setState((state) => ({ groups: state.groups.map((g) => (g.id === id ? group : g)) }));
  return group;
}

export async function removeGroup(id: string): Promise<void> {
  await api.deleteAutomationGroup(id);
  workflowStore.setState((state) => ({ groups: state.groups.filter((g) => g.id !== id) }));
}

export async function changeGroupMembership(automationId: string, groupId: string, attached: boolean): Promise<void> {
  const group = workflowStore.getState().groups.find((g) => g.id === groupId);
  const membership = await api.changeGroupMembership({ automationId, tagId: groupId, attached, expectedVersion: group?.version });
  workflowStore.setState((state) => ({
    groups: state.groups.map((g) =>
      g.id === groupId
        ? {
            ...g,
            memberIds: attached ? [...new Set([...g.memberIds, automationId])] : g.memberIds.filter((id) => id !== automationId),
            version: membership.tag_membership_version,
          }
        : g,
    ),
    workflows: state.workflows.map((w) =>
      w.id === automationId
        ? { ...w, groupIds: attached ? [...new Set([...(w.groupIds ?? []), groupId])] : (w.groupIds ?? []).filter((id) => id !== groupId) }
        : w,
    ),
  }));
}

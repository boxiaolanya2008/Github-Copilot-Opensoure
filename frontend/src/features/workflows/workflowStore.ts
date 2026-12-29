import { onServerEvent } from '@/protocol/client';
import { createStore, useStore } from '@/lib/store';
import { WORKFLOW_EVENTS, type Workflow, type WorkflowGroup, type WorkflowRun } from '@shared/domain/workflows';
import * as api from './workflowApi';

export interface WorkflowDomainState {
  workflows: Workflow[];
  runs: Record<string, WorkflowRun[]>;
  groups: WorkflowGroup[];
  hasLoaded: boolean;
  isLoading: boolean;
  groupsLoading: boolean;
  loadError: string | null;
  runsError: string | null;
  groupError: string | null;
}

const initialState: WorkflowDomainState = {
  workflows: [],
  runs: {},
  groups: [],
  hasLoaded: false,
  isLoading: false,
  groupsLoading: false,
  loadError: null,
  runsError: null,
  groupError: null,
};

export const workflowStore = createStore<WorkflowDomainState>(initialState);

export function useWorkflowDomain<U>(selector: (state: WorkflowDomainState) => U): U {
  return useStore(workflowStore, selector);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function sortRuns(runs: WorkflowRun[]): WorkflowRun[] {
  return [...runs].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
}

function upsertRun(runs: Record<string, WorkflowRun[]>, run: WorkflowRun): Record<string, WorkflowRun[]> {
  const existing = runs[run.workflowId] ?? [];
  const index = existing.findIndex((item) => item.id === run.id);
  const next = index === -1 ? [run, ...existing] : existing.map((item) => (item.id === run.id ? run : item));
  return { ...runs, [run.workflowId]: sortRuns(next) };
}

onServerEvent((event) => {
  const record = event as Record<string, unknown>;
  if (typeof record.type !== 'string') return;
  if (record.type === WORKFLOW_EVENTS.workflowRunDeleted) {
    const runId = typeof record.runId === 'string' ? record.runId : '';
    if (!runId) return;
    workflowStore.setState((state) => ({
      runs: Object.fromEntries(
        Object.entries(state.runs).map(([workflowId, runs]) => [workflowId, runs.filter((run) => run.id !== runId)]),
      ),
    }));
    return;
  }
  const run = record.run as WorkflowRun | undefined;
  if (!run || typeof run.id !== 'string' || typeof run.workflowId !== 'string') return;
  if (
    record.type === WORKFLOW_EVENTS.workflowRunStarted ||
    record.type === WORKFLOW_EVENTS.workflowRunUpdated ||
    record.type === WORKFLOW_EVENTS.workflowRunCompleted
  ) {
    workflowStore.setState((state) => ({ runs: upsertRun(state.runs, run) }));
  }
});

export async function loadWorkflows(): Promise<void> {
  workflowStore.setState({ isLoading: true, loadError: null });
  try {
    const workflows = await api.listWorkflows();
    workflowStore.setState({ workflows, isLoading: false, hasLoaded: true, loadError: null });
  } catch (error) {
    workflowStore.setState({ isLoading: false, hasLoaded: true, loadError: errorMessage(error) });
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
    workflowStore.setState((state) => ({ runs: { ...state.runs, [workflowId]: runs }, runsError: null }));
  } catch (error) {
    workflowStore.setState({ runsError: errorMessage(error) });
  }
}

export async function loadAllRuns(): Promise<void> {
  try {
    const runs = await api.listWorkflowRuns();
    const grouped: Record<string, WorkflowRun[]> = {};
    for (const run of runs) (grouped[run.workflowId] ??= []).push(run);
    workflowStore.setState({ runs: grouped, runsError: null });
  } catch (error) {
    workflowStore.setState({ runsError: errorMessage(error) });
  }
}

export async function refreshWorkflowDomain(): Promise<void> {
  await Promise.all([loadWorkflows(), loadGroups(), loadAllRuns()]);
}

export async function createWorkflow(input: Record<string, unknown>): Promise<Workflow> {
  const result = await api.createWorkflow(input);
  workflowStore.setState((state) => {
    const exists = state.workflows.some((item) => item.id === result.workflow.id);
    const workflows = exists ? state.workflows.map((item) => (item.id === result.workflow.id ? result.workflow : item)) : [...state.workflows, result.workflow];
    const runs = result.run ? upsertRun(state.runs, result.run) : state.runs;
    return { workflows, runs };
  });
  return result.workflow;
}

export async function updateWorkflowById(id: string, patch: Record<string, unknown>): Promise<void> {
  const updated = await api.updateWorkflow(id, patch);
  workflowStore.setState((state) => ({ workflows: state.workflows.map((w) => (w.id === id ? updated : w)) }));
}

export async function toggleWorkflowEnabled(id: string): Promise<void> {
  const workflow = workflowStore.getState().workflows.find((w) => w.id === id);
  if (!workflow) return;
  await updateWorkflowById(id, { disabled: !workflow.disabled });
}

export async function removeWorkflow(id: string): Promise<void> {
  await api.deleteWorkflow(id);
  workflowStore.setState((state) => ({
    workflows: state.workflows.filter((w) => w.id !== id),
    runs: Object.fromEntries(Object.entries(state.runs).filter(([key]) => key !== id)),
    groups: state.groups.map((group) => ({ ...group, memberIds: group.memberIds.filter((memberId) => memberId !== id) })),
  }));
}

export async function runWorkflow(id: string): Promise<WorkflowRun> {
  const run = await api.runWorkflowNow(id);
  workflowStore.setState((state) => ({
    runs: upsertRun(state.runs, run),
    workflows: state.workflows.map((w) => (w.id === id ? { ...w, lastRunAt: run.startedAt } : w)),
  }));
  return run;
}

export async function stopRun(runId: string): Promise<WorkflowRun> {
  const run = await api.cancelWorkflowRun(runId);
  workflowStore.setState((state) => ({ runs: upsertRun(state.runs, run) }));
  return run;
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

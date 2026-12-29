import { wsInvoke } from '@/protocol/client';
import {
  WORKFLOW_RPC,
  type ProjectTemplate,
  type Workflow,
  type WorkflowGroup,
  type WorkflowRun,
} from '@shared/domain/workflows';

function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export async function listWorkflows(): Promise<Workflow[]> {
  const response = await wsInvoke<{ workflows?: unknown }>(WORKFLOW_RPC.listWorkflows);
  return asList(response?.workflows) as Workflow[];
}

export async function listWorkflowRuns(workflowId?: string): Promise<WorkflowRun[]> {
  const response = await wsInvoke<{ runs?: unknown }>(WORKFLOW_RPC.listWorkflowRuns, workflowId ? { workflow_id: workflowId } : {});
  return asList(response?.runs) as WorkflowRun[];
}

export async function getWorkflowRun(runId: string): Promise<WorkflowRun> {
  const response = await wsInvoke<{ run: WorkflowRun }>(WORKFLOW_RPC.getWorkflowRun, { run_id: runId });
  return response.run;
}

export async function createWorkflow(params: Record<string, unknown>): Promise<{ workflow: Workflow; run?: WorkflowRun }> {
  return await wsInvoke<{ workflow: Workflow; run?: WorkflowRun }>(WORKFLOW_RPC.createWorkflow, params);
}

export async function updateWorkflow(id: string, patch: Record<string, unknown>): Promise<Workflow> {
  const response = await wsInvoke<{ workflow: Workflow }>(WORKFLOW_RPC.updateWorkflow, { id, ...patch });
  return response.workflow;
}

export async function deleteWorkflow(id: string): Promise<void> {
  await wsInvoke(WORKFLOW_RPC.deleteWorkflow, { id });
}

export async function runWorkflowNow(id: string): Promise<WorkflowRun> {
  const response = await wsInvoke<{ run: WorkflowRun }>(WORKFLOW_RPC.runWorkflowNow, { id });
  return response.run;
}

export async function cancelWorkflowRun(runId: string): Promise<WorkflowRun> {
  const response = await wsInvoke<{ run: WorkflowRun }>(WORKFLOW_RPC.cancelWorkflowRun, { run_id: runId });
  return response.run;
}

export async function deleteWorkflowRun(runId: string): Promise<void> {
  await wsInvoke(WORKFLOW_RPC.deleteWorkflowRun, { run_id: runId });
}

export interface GroupMembership {
  automation_id: string;
  tag_ids: string[];
  tag_membership_version: number;
}

export async function listAutomationGroups(): Promise<WorkflowGroup[]> {
  const response = await wsInvoke<{ groups?: unknown }>(WORKFLOW_RPC.automationGrouping, { operation: 'list_groups' });
  return asList(response?.groups) as WorkflowGroup[];
}

export async function createAutomationGroup(params: { name: string; description?: string; repository?: { owner: string; name: string } }): Promise<WorkflowGroup> {
  const response = await wsInvoke<{ group: WorkflowGroup }>(WORKFLOW_RPC.automationGrouping, { operation: 'create_group', ...params });
  return response.group;
}

export async function updateAutomationGroup(id: string, params: { name?: string; description?: string }): Promise<WorkflowGroup> {
  const response = await wsInvoke<{ group: WorkflowGroup }>(WORKFLOW_RPC.automationGrouping, { operation: 'update_group', group_id: id, ...params });
  return response.group;
}

export async function deleteAutomationGroup(id: string): Promise<void> {
  await wsInvoke(WORKFLOW_RPC.automationGrouping, { operation: 'delete_group', group_id: id });
}

export async function changeGroupMembership(params: {
  automationId: string;
  tagId: string;
  attached: boolean;
  expectedVersion?: number;
}): Promise<GroupMembership> {
  const response = await wsInvoke<{ membership: GroupMembership }>(WORKFLOW_RPC.automationGrouping, {
    operation: 'change_membership',
    automation_id: params.automationId,
    tag_id: params.tagId,
    attached: params.attached,
    expected_version: params.expectedVersion,
  });
  return response.membership;
}

export async function getProjectTemplates(): Promise<ProjectTemplate[]> {
  const response = await wsInvoke<{ templates?: unknown }>(WORKFLOW_RPC.getProjectTemplates);
  return asList(response?.templates) as ProjectTemplate[];
}

export interface WorkspaceOption {
  id: string;
  name?: string;
  path?: string;
  displayPath?: string;
}

export async function listWorkspaceOptions(): Promise<WorkspaceOption[]> {
  const response = await wsInvoke<{ workspaces?: unknown }>('list_workspaces');
  return asList(response?.workspaces) as WorkspaceOption[];
}

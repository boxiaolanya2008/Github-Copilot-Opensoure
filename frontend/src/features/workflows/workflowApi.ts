import { wsInvoke } from '@/protocol/client';
import {
  WORKFLOW_RPC,
  type CloudProject,
  type CloudRunMessage,
  type CloudWorkflow,
  type CloudWorkflowRun,
  type DreamMemoryChange,
  type DreamRun,
  type FactoryImprovementProposal,
  type ProjectTemplate,
  type SoftwareFactory,
  type TakeoffAutomation,
  type TakeoffProjectSettings,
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

export async function listCloudWorkflows(): Promise<CloudWorkflow[]> {
  const response = await wsInvoke<{ workflows?: unknown }>(WORKFLOW_RPC.listCloudWorkflows);
  return asList(response?.workflows) as CloudWorkflow[];
}

export async function listWorkflowRuns(workflowId?: string): Promise<WorkflowRun[]> {
  const response = await wsInvoke<{ runs?: unknown }>(WORKFLOW_RPC.listWorkflowRuns, workflowId ? { workflow_id: workflowId } : {});
  return asList(response?.runs) as WorkflowRun[];
}

export async function listCloudWorkflowRuns(workflowId: string): Promise<CloudWorkflowRun[]> {
  const response = await wsInvoke<{ runs?: unknown }>(WORKFLOW_RPC.listCloudWorkflowRuns, { workflow_id: workflowId });
  return asList(response?.runs) as CloudWorkflowRun[];
}

export async function getCloudWorkflow(workflowId: string): Promise<{ workflow: CloudWorkflow; runs: CloudWorkflowRun[] }> {
  const response = await wsInvoke<{ workflow: CloudWorkflow; runs?: unknown }>(WORKFLOW_RPC.getCloudWorkflow, { id: workflowId });
  return { workflow: response.workflow, runs: asList(response.runs) as CloudWorkflowRun[] };
}

export async function getCloudRunConversation(runId: string): Promise<{ messages: CloudRunMessage[]; status: CloudWorkflowRun['status'] } | null> {
  const response = await wsInvoke<{ conversation?: { messages?: unknown; status?: CloudWorkflowRun['status'] } | null }>(
    WORKFLOW_RPC.getCloudWorkflowRunConversation,
    { run_id: runId },
  );
  if (!response?.conversation) return null;
  return {
    messages: asList(response.conversation.messages) as CloudRunMessage[],
    status: response.conversation.status ?? 'unavailable',
  };
}

export async function createWorkflow(params: Record<string, unknown>): Promise<{ workflow: Workflow; run?: WorkflowRun }> {
  const response = await wsInvoke<{ workflow: Workflow; run?: WorkflowRun }>(WORKFLOW_RPC.createWorkflow, params);
  return response;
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

export async function updateCloudWorkflow(id: string, patch: Record<string, unknown>): Promise<CloudWorkflow> {
  const response = await wsInvoke<{ workflow: CloudWorkflow }>(WORKFLOW_RPC.updateCloudWorkflow, { id, ...patch });
  return response.workflow;
}

export async function deleteCloudWorkflow(id: string): Promise<void> {
  await wsInvoke(WORKFLOW_RPC.deleteCloudWorkflow, { id });
}

export async function runCloudWorkflowNow(workflowId: string): Promise<CloudWorkflowRun> {
  const response = await wsInvoke<{ run: CloudWorkflowRun }>(WORKFLOW_RPC.runCloudWorkflowNow, { workflow_id: workflowId });
  return response.run;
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
  repository?: { owner: string; name: string };
}): Promise<GroupMembership> {
  const response = await wsInvoke<{ membership: GroupMembership }>(WORKFLOW_RPC.automationGrouping, {
    operation: 'change_membership',
    automation_id: params.automationId,
    tag_id: params.tagId,
    attached: params.attached,
    expected_version: params.expectedVersion,
    repository: params.repository,
  });
  return response.membership;
}

export async function getProjectTemplates(): Promise<ProjectTemplate[]> {
  const response = await wsInvoke<{ templates?: unknown }>(WORKFLOW_RPC.getProjectTemplates);
  return asList(response?.templates) as ProjectTemplate[];
}

export async function listCloudProjects(): Promise<CloudProject[]> {
  const response = await wsInvoke<{ projects?: unknown }>(WORKFLOW_RPC.listCloudProjects);
  return asList(response?.projects) as CloudProject[];
}

export async function getCloudProject(projectId: string): Promise<CloudProject> {
  const response = await wsInvoke<{ project: CloudProject }>(WORKFLOW_RPC.getCloudProject, { project_id: projectId });
  return response.project;
}

export async function createCloudProject(params: Record<string, unknown>): Promise<CloudProject> {
  const response = await wsInvoke<{ project: CloudProject }>(WORKFLOW_RPC.createCloudProject, params);
  return response.project;
}

export async function updateCloudProject(projectId: string, patch: Record<string, unknown>): Promise<CloudProject> {
  const response = await wsInvoke<{ project: CloudProject }>(WORKFLOW_RPC.updateCloudProject, { project_id: projectId, ...patch });
  return response.project;
}

export async function deleteCloudProject(projectId: string): Promise<void> {
  await wsInvoke(WORKFLOW_RPC.deleteCloudProject, { project_id: projectId });
}

export async function listDreamSummaries(params: { accountId?: string; scope?: string } = {}): Promise<DreamRun[]> {
  const response = await wsInvoke<{ runs?: unknown }>(WORKFLOW_RPC.listDreamSummaries, {
    account_id: params.accountId,
    scope: params.scope,
  });
  return asList(response?.runs) as DreamRun[];
}

export async function getDreamMemoryChanges(runId: string, cursor?: string): Promise<{ changes: DreamMemoryChange[]; nextCursor: string | null }> {
  const response = await wsInvoke<{ changes?: unknown; next_cursor?: string | null }>(WORKFLOW_RPC.getDreamMemoryMutations, {
    run_id: runId,
    cursor,
  });
  return { changes: asList(response?.changes) as DreamMemoryChange[], nextCursor: response?.next_cursor ?? null };
}

export async function listSoftwareFactories(): Promise<SoftwareFactory[]> {
  const response = await wsInvoke<{ factories?: unknown }>(WORKFLOW_RPC.listSoftwareFactories);
  return asList(response?.factories) as SoftwareFactory[];
}

export async function getFactoryLoop(factoryId: string): Promise<{ factory: SoftwareFactory; proposals: FactoryImprovementProposal[] }> {
  const response = await wsInvoke<{ factory: SoftwareFactory; proposals?: unknown }>(WORKFLOW_RPC.getSoftwareFactoryLoop, { factory_id: factoryId });
  return { factory: response.factory, proposals: asList(response.proposals) as FactoryImprovementProposal[] };
}

export async function listFactoryProposals(factoryId?: string): Promise<FactoryImprovementProposal[]> {
  const response = await wsInvoke<{ proposals?: unknown }>(WORKFLOW_RPC.getFactoryAutomationProposals, factoryId ? { factory_id: factoryId } : {});
  return asList(response?.proposals) as FactoryImprovementProposal[];
}

export async function decideFactoryProposal(proposalId: string, decision: 'apply' | 'dismiss', reason?: string): Promise<FactoryImprovementProposal> {
  const response = await wsInvoke<{ proposal: FactoryImprovementProposal }>(WORKFLOW_RPC.decideFactoryAutomationProposal, {
    id: proposalId,
    decision,
    reason,
  });
  return response.proposal;
}

export async function takeoffProjectLoop(projectId: string): Promise<{ project: CloudProject; automations: TakeoffAutomation[] }> {
  const response = await wsInvoke<{ project: CloudProject; automations?: unknown }>(WORKFLOW_RPC.takeoffProjectLoop, { project_id: projectId });
  return { project: response.project, automations: asList(response.automations) as TakeoffAutomation[] };
}

export async function takeoffListRepositories(): Promise<CloudProject['repositories']> {
  const response = await wsInvoke<{ repositories?: unknown }>(WORKFLOW_RPC.takeoffListRepositories);
  return asList(response?.repositories) as CloudProject['repositories'];
}

export async function takeoffGetSettings(projectId: string): Promise<TakeoffProjectSettings> {
  const response = await wsInvoke<{ settings: TakeoffProjectSettings }>(WORKFLOW_RPC.takeoffGetSettings, { project_id: projectId });
  return response.settings;
}

export async function takeoffUpdateSettings(projectId: string, patch: Record<string, unknown>): Promise<TakeoffProjectSettings> {
  const response = await wsInvoke<{ settings: TakeoffProjectSettings }>(WORKFLOW_RPC.takeoffUpdateSettings, { project_id: projectId, ...patch });
  return response.settings;
}

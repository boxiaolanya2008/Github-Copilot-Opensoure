import { invoke, rpcErrorMessage, subscribe } from '@/lib/transport';
import {
  WORKFLOW_EVENT_NAMES,
  WORKFLOW_RPC,
  type AutomationsListResult,
  type DreamingGetParams,
  type DreamingGetResult,
  type FactoriesCreateParams,
  type FactoriesCreateResult,
  type FactoriesListResult,
  type FactoriesUpdateParams,
  type FactoriesUpdateResult,
  type ProjectProfileGetResult,
  type ProjectProfileListResult,
  type ProjectProfilePatch,
  type ProjectProfileUpdateParams,
  type ProjectProfileUpdateResult,
  type TemplatesListResult,
  type Workflow,
  type WorkflowPatch,
  type WorkflowRun,
  type WorkflowTemplate,
  type WorkflowsChangedEvent,
  type WorkflowsCreateParams,
  type WorkflowsCreateResult,
  type WorkflowsGetParams,
  type WorkflowsGetResult,
  type WorkflowsListParams,
  type WorkflowsListResult,
  type WorkflowsRunNowResult,
  type WorkflowsRunUpdatedEvent,
  type WorkflowsRunsParams,
  type WorkflowsRunsResult,
  type WorkflowsUpdateResult,
  type AutomationSummary,
  type SoftwareFactory,
  type ProjectProfile,
  type MemoryChange,
  type DreamingRun,
} from '@shared/domain/workflows';

export type { AutomationSummary, SoftwareFactory, ProjectProfile, MemoryChange, DreamingRun, Workflow, WorkflowRun, WorkflowTemplate };

export function describeError(error: unknown): string {
  return rpcErrorMessage(error);
}

export function listWorkflows(params?: WorkflowsListParams): Promise<Workflow[]> {
  return invoke<WorkflowsListResult>(WORKFLOW_RPC.list, params ?? {}).then((result) => result.workflows);
}

export function getWorkflow(id: string): Promise<WorkflowsGetResult> {
  return invoke<WorkflowsGetResult>(WORKFLOW_RPC.get, { id } satisfies WorkflowsGetParams);
}

export function createWorkflow(params: WorkflowsCreateParams): Promise<Workflow> {
  return invoke<WorkflowsCreateResult>(WORKFLOW_RPC.create, params).then((result) => result.workflow);
}

export function updateWorkflow(id: string, patch: WorkflowPatch): Promise<Workflow> {
  return invoke<WorkflowsUpdateResult>(WORKFLOW_RPC.update, { id, patch }).then((result) => result.workflow);
}

export function deleteWorkflow(id: string): Promise<void> {
  return invoke<{ id: string; deleted: boolean }>(WORKFLOW_RPC.delete, { id }).then(() => undefined);
}

export function listWorkflowRuns(params?: WorkflowsRunsParams): Promise<WorkflowRun[]> {
  return invoke<WorkflowsRunsResult>(WORKFLOW_RPC.runs, params ?? {}).then((result) => result.runs);
}

export function runWorkflowNow(workflowId: string): Promise<WorkflowsRunNowResult> {
  return invoke<WorkflowsRunNowResult>(WORKFLOW_RPC.runNow, { workflowId });
}

export function listTemplates(): Promise<WorkflowTemplate[]> {
  return invoke<TemplatesListResult>(WORKFLOW_RPC.templatesList).then((result) => result.templates);
}

export function listAutomations(): Promise<AutomationsListResult> {
  return invoke<AutomationsListResult>(WORKFLOW_RPC.automationsList);
}

export function getDreaming(params: DreamingGetParams): Promise<DreamingGetResult> {
  return invoke<DreamingGetResult>(WORKFLOW_RPC.dreamingGet, params);
}

export function listFactories(): Promise<FactoriesListResult> {
  return invoke<FactoriesListResult>(WORKFLOW_RPC.factoriesList);
}

export function createFactory(params: FactoriesCreateParams): Promise<SoftwareFactory> {
  return invoke<FactoriesCreateResult>(WORKFLOW_RPC.factoriesCreate, params).then((result) => result.factory);
}

export function updateFactory(id: string, patch: FactoriesUpdateParams['patch']): Promise<SoftwareFactory> {
  return invoke<FactoriesUpdateResult>(WORKFLOW_RPC.factoriesUpdate, { id, patch }).then((result) => result.factory);
}

export function listProjectProfiles(): Promise<ProjectProfileListResult> {
  return invoke<ProjectProfileListResult>(WORKFLOW_RPC.projectProfileList);
}

export function getProjectProfile(projectId: string): Promise<ProjectProfileGetResult> {
  return invoke<ProjectProfileGetResult>(WORKFLOW_RPC.projectProfileGet, { projectId });
}

export function updateProjectProfile(projectId: string, patch: ProjectProfileUpdateParams['patch']): Promise<ProjectProfile> {
  return invoke<ProjectProfileUpdateResult>(WORKFLOW_RPC.projectProfileUpdate, { projectId, patch }).then((result) => result.profile);
}

export function subscribeRunUpdated(handler: (event: WorkflowsRunUpdatedEvent) => void): () => void {
  return subscribe(WORKFLOW_EVENT_NAMES.runUpdated, (payload) => handler(payload as WorkflowsRunUpdatedEvent));
}

export function subscribeWorkflowChanged(handler: (event: WorkflowsChangedEvent) => void): () => void {
  return subscribe(WORKFLOW_EVENT_NAMES.changed, (payload) => handler(payload as WorkflowsChangedEvent));
}

export type { WorkflowPatch, ProjectProfilePatch };

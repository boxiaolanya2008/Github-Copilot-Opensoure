import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  describeWorkflowRunTrigger,
  describeWorkflowTriggerSummary,
  repositoryFullName,
  workflowRunStatusLabel,
  workflowTriggerLabel,
  type CloudWorkflow,
  type CloudWorkflowRun,
  type Workflow,
  type WorkflowGroup,
  type WorkflowRun,
} from '@shared/domain/workflows';
import { cx, timeAgo } from '@/lib/utils';
import { WorkflowDialog, type WorkflowDialogDraft } from './WorkflowDialog';
import {
  changeGroupMembership,
  createGroup,
  loadCloudRuns,
  removeCloudWorkflow,
  removeGroup,
  removeWorkflow,
  runCloudWorkflow,
  runWorkflow,
  stopRun,
  toggleCloudWorkflowEnabled,
  toggleWorkflowEnabled,
  updateGroup,
  useWorkflowDomain,
  refreshWorkflowDomain,
  loadGroups,
  loadWorkflows,
  loadCloudWorkflows,
} from './workflowStore';

type StatusFilter = 'all' | 'enabled' | 'disabled';

interface DialogState {
  open: boolean;
  editing?: Workflow | CloudWorkflow | null;
  initial?: WorkflowDialogDraft;
}

function statusClass(status: string): string {
  if (status === 'running' || status === 'pending' || status === 'queued') return 'text-attention';
  if (status === 'succeeded') return 'text-success';
  if (status === 'failed') return 'text-danger';
  return 'text-muted';
}

function WorkflowRow({
  workflow,
  lastRun,
  busy,
  onEdit,
  onRun,
  onToggle,
  onDelete,
}: {
  workflow: Workflow;
  lastRun?: WorkflowRun;
  busy: boolean;
  onEdit: () => void;
  onRun: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <div data-testid="automation-list-row" className="@container/row relative w-full min-w-0 rounded-medium bg-default px-4 pt-2.5 pb-2 group/run-row">
      <div className="grid min-w-0 grid-cols-1 items-center gap-y-1 @sm/row:grid-cols-[minmax(0,1fr)_fit-content(50%)] @sm/row:gap-x-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className={cx('flex h-5 shrink-0 items-center gap-1 text-body-small', workflow.disabled ? 'text-muted' : 'text-default')}>
            <span aria-hidden="true" className="size-1.5 rounded-full bg-neutral-emphasis" />
            {workflow.disabled ? 'Disabled' : 'Enabled'}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span data-testid="automation-card-title" className="min-w-0 truncate font-medium text-default">
              {workflow.name}
            </span>
            <span className="min-w-0 truncate text-body-small text-muted">
              {describeWorkflowTriggerSummary(workflow.triggers)}
              {workflow.repository ? ` · ${repositoryFullName(workflow.repository)}` : ''}
            </span>
          </div>
        </div>
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5 text-body-small text-muted">
            {lastRun ? (
              <>
                <span>Last run: </span>
                <span className={statusClass(lastRun.status)}>{workflowRunStatusLabel(lastRun.status)}</span>
              </>
            ) : (
              <span>No runs yet</span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" className="rounded-medium px-2 py-1 text-body-small text-default hover:bg-muted" onClick={onRun} disabled={busy || workflow.disabled}>
              Run
            </button>
            <button type="button" className="rounded-medium px-2 py-1 text-body-small text-default hover:bg-muted" onClick={onEdit} disabled={busy}>
              Edit...
            </button>
            <button type="button" className="rounded-medium px-2 py-1 text-body-small text-default hover:bg-muted" onClick={onToggle} disabled={busy}>
              {workflow.disabled ? 'Enable' : 'Disable'}
            </button>
            <button type="button" className="rounded-medium px-2 py-1 text-body-small text-danger hover:bg-muted" onClick={onDelete} disabled={busy}>
              Delete
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CloudWorkflowRow({
  workflow,
  lastRun,
  busy,
  onEdit,
  onRun,
  onStop,
  onToggle,
  onDelete,
}: {
  workflow: CloudWorkflow;
  lastRun?: CloudWorkflowRun;
  busy: boolean;
  onEdit: () => void;
  onRun: () => void;
  onStop: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const canStop = lastRun && (lastRun.status === 'running' || lastRun.status === 'queued' || lastRun.status === 'pending');
  return (
    <div data-testid="automation-list-row" className="@container/row relative w-full min-w-0 rounded-medium bg-default px-4 pt-2.5 pb-2 group/run-row">
      <div className="grid min-w-0 grid-cols-1 items-center gap-y-1 @sm/row:grid-cols-[minmax(0,1fr)_fit-content(50%)] @sm/row:gap-x-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className={cx('flex h-5 shrink-0 items-center gap-1 text-body-small', workflow.disabled ? 'text-muted' : 'text-default')}>
            <span aria-hidden="true" className="size-1.5 rounded-full bg-neutral-emphasis" />
            {workflow.disabled ? 'Disabled' : 'Cloud'}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <Link to={`/cloud/${encodeURIComponent(workflow.id)}`} className="min-w-0 truncate font-medium text-default">
              {workflow.name}
            </Link>
            <span className="min-w-0 truncate text-body-small text-muted">
              {workflow.triggers.map((trigger) => trigger.label ?? trigger.event ?? 'Manual').join(', ') || 'Manual'} · {repositoryFullName(workflow.repository)}
            </span>
          </div>
        </div>
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5 text-body-small text-muted">
            {lastRun ? (
              <>
                <span>Last run: </span>
                <span className={statusClass(lastRun.status)}>{workflowRunStatusLabel(lastRun.status)}</span>
              </>
            ) : (
              <span>No runs yet</span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {canStop ? (
              <button type="button" className="rounded-medium px-2 py-1 text-body-small text-default hover:bg-muted" onClick={onStop} disabled={busy}>
                Stop
              </button>
            ) : (
              <button type="button" className="rounded-medium px-2 py-1 text-body-small text-default hover:bg-muted" onClick={onRun} disabled={busy || workflow.disabled}>
                Run
              </button>
            )}
            <button type="button" className="rounded-medium px-2 py-1 text-body-small text-default hover:bg-muted" onClick={onEdit} disabled={busy}>
              Edit...
            </button>
            <button type="button" className="rounded-medium px-2 py-1 text-body-small text-default hover:bg-muted" onClick={onToggle} disabled={busy}>
              {workflow.disabled ? 'Enable' : 'Disable'}
            </button>
            <button type="button" className="rounded-medium px-2 py-1 text-body-small text-danger hover:bg-muted" onClick={onDelete} disabled={busy}>
              Delete
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function GroupCard({
  group,
  workflows,
  onUpdated,
}: {
  group: WorkflowGroup;
  workflows: Workflow[];
  onUpdated: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description ?? '');
  const [selectedId, setSelectedId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const members = workflows.filter((w) => group.memberIds.includes(w.id));
  const candidates = workflows.filter((w) => !group.memberIds.includes(w.id));

  useEffect(() => {
    setName(group.name);
    setDescription(group.description ?? '');
  }, [group.name, group.description]);

  const saveGroup = async () => {
    setBusy(true);
    setError(null);
    try {
      await updateGroup(group.id, { name: name.trim(), description: description.trim() || undefined });
      setEditing(false);
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const deleteGroup = async () => {
    setBusy(true);
    setError(null);
    try {
      await removeGroup(group.id);
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  const addMember = async () => {
    if (!selectedId) return;
    setBusy(true);
    setError(null);
    try {
      await changeGroupMembership(selectedId, group.id, true);
      setSelectedId('');
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const removeMember = async (automationId: string) => {
    setBusy(true);
    setError(null);
    try {
      await changeGroupMembership(automationId, group.id, false);
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="automation-group-summary" className="flex min-w-0 flex-col gap-2 rounded-medium border border-muted p-4">
      {editing ? (
        <div className="flex min-w-0 flex-col gap-2">
          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-body-ui font-medium text-default">Name</span>
            <input
              className="rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-body-ui font-medium text-default">Description</span>
            <textarea
              className="rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
          <div className="flex gap-2">
            <button type="button" className="rounded-medium px-3 py-1.5 text-body-ui text-default hover:bg-muted" onClick={() => setEditing(false)} disabled={busy}>
              Cancel
            </button>
            <button type="button" className="rounded-medium bg-button-primary-rest px-3 py-1.5 text-body-ui font-medium text-default" onClick={() => void saveGroup()} disabled={busy || !name.trim()}>
              {busy ? 'Saving group' : 'Save'}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="min-w-0 truncate font-semibold text-default">{group.name}</span>
            <span className="text-body-small text-muted">{group.description || 'Automations that work together in this group.'}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" className="rounded-medium px-2 py-1 text-body-small text-default hover:bg-muted" onClick={() => setEditing(true)} disabled={busy}>
              Edit group
            </button>
            <button type="button" className="rounded-medium px-2 py-1 text-body-small text-danger hover:bg-muted" onClick={() => void deleteGroup()} disabled={busy}>
              Delete group
            </button>
          </div>
        </div>
      )}
      <div className="flex flex-col gap-1">
        {members.length === 0 ? (
          <p className="text-body-small text-muted">Set up automations to do this group&apos;s work.</p>
        ) : (
          members.map((member) => (
            <div key={member.id} className="flex min-w-0 items-center justify-between gap-2 rounded-medium border border-muted px-3 py-1.5">
              <Link to={`/workflows`} className="min-w-0 truncate text-body-ui text-default">
                {member.name}
              </Link>
              <button type="button" className="shrink-0 rounded-medium px-2 py-0.5 text-body-small text-muted hover:bg-muted" onClick={() => void removeMember(member.id)} disabled={busy}>
                Remove
              </button>
            </div>
          ))
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Add automation to group"
          className="w-48 max-w-full rounded-medium border border-default bg-default px-2 py-1 text-body-small text-default"
          value={selectedId}
          onChange={(event) => setSelectedId(event.target.value)}
          disabled={busy || candidates.length === 0}
        >
          <option value="">Add existing automation...</option>
          {candidates.map((candidate) => (
            <option key={candidate.id} value={candidate.id}>
              {candidate.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="rounded-medium border border-default px-2 py-1 text-body-small text-default hover:bg-muted disabled:opacity-50"
          onClick={() => void addMember()}
          disabled={busy || !selectedId}
        >
          Add automation to group
        </button>
      </div>
      {error ? <p className="text-body-small text-danger">{error}</p> : null}
    </div>
  );
}

export function WorkflowsGallery() {
  const workflows = useWorkflowDomain((s) => s.workflows);
  const cloudWorkflows = useWorkflowDomain((s) => s.cloudWorkflows);
  const runs = useWorkflowDomain((s) => s.runs);
  const cloudRuns = useWorkflowDomain((s) => s.cloudRunsByWorkflow);
  const groups = useWorkflowDomain((s) => s.groups);
  const isLoading = useWorkflowDomain((s) => s.isLoading);
  const isCloudLoading = useWorkflowDomain((s) => s.isCloudLoading);
  const loadError = useWorkflowDomain((s) => s.loadError);
  const cloudError = useWorkflowDomain((s) => s.cloudError);
  const groupError = useWorkflowDomain((s) => s.groupError);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [dialog, setDialog] = useState<DialogState>({ open: false });
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [actionError, setActionError] = useState<string | null>(null);
  const [newGroupName, setNewGroupName] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);

  useEffect(() => {
    void refreshWorkflowDomain();
  }, []);

  useEffect(() => {
    for (const workflow of cloudWorkflows) {
      if (!cloudRuns[workflow.id]) void loadCloudRuns(workflow.id);
    }
  }, [cloudWorkflows, cloudRuns]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return workflows.filter((workflow) => {
      if (statusFilter === 'enabled' && workflow.disabled) return false;
      if (statusFilter === 'disabled' && !workflow.disabled) return false;
      if (!q) return true;
      return [workflow.name, workflow.description ?? '', workflow.prompt].some((value) => value.toLowerCase().includes(q));
    });
  }, [workflows, query, statusFilter]);

  const filteredCloud = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cloudWorkflows.filter((workflow) => {
      if (statusFilter === 'enabled' && workflow.disabled) return false;
      if (statusFilter === 'disabled' && !workflow.disabled) return false;
      if (!q) return true;
      return [workflow.name, workflow.description ?? '', workflow.prompt].some((value) => value.toLowerCase().includes(q));
    });
  }, [cloudWorkflows, query, statusFilter]);

  const markBusy = (id: string, busy: boolean) => {
    setBusyIds((current) => {
      const next = new Set(current);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const withAction = async (id: string, action: () => Promise<void>) => {
    markBusy(id, true);
    setActionError(null);
    try {
      await action();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      markBusy(id, false);
    }
  };

  const lastRunFor = (workflowId: string): WorkflowRun | undefined => runs[workflowId]?.[0];
  const lastCloudRunFor = (workflowId: string): CloudWorkflowRun | undefined => cloudRuns[workflowId]?.[0];
  const hasAny = workflows.length > 0 || cloudWorkflows.length > 0;
  const filtersActive = query.trim().length > 0 || statusFilter !== 'all';

  const createGroupNow = async () => {
    if (!newGroupName.trim()) return;
    setCreatingGroup(true);
    setActionError(null);
    try {
      await createGroup(newGroupName.trim());
      setNewGroupName('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setCreatingGroup(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-muted px-4 py-3">
        <h1 className="text-title-medium font-semibold text-default">Automations</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/templates" className="rounded-medium px-3 py-1.5 text-body-ui text-default hover:bg-muted">
            Templates
          </Link>
          <a href="#groups" className="rounded-medium px-3 py-1.5 text-body-ui text-default hover:bg-muted">
            Groups
          </a>
          <Link to="/dreaming/octocat/personal/dr_personal_1" className="rounded-medium px-3 py-1.5 text-body-ui text-default hover:bg-muted">
            Dreaming
          </Link>
          <button
            type="button"
            data-testid="automation-new-action"
            className="rounded-medium bg-button-primary-rest px-3 py-1.5 text-body-ui font-medium text-default"
            onClick={() => setDialog({ open: true })}
          >
            New automation
          </button>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2 border-b border-muted px-4 py-2">
        <input
          type="search"
          aria-label="Find an automation"
          placeholder="Find an automation"
          className="w-48 max-w-full rounded-medium border border-default bg-default px-3 py-1.5 text-body-ui text-default"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <select
          aria-label="All statuses"
          className="w-48 max-w-full rounded-medium border border-default bg-default px-2 py-1.5 text-body-ui text-default"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
        >
          <option value="all">All statuses</option>
          <option value="enabled">Enabled</option>
          <option value="disabled">Disabled</option>
        </select>
        {filtersActive ? (
          <button
            type="button"
            className="rounded-medium px-2 py-1.5 text-body-small text-default hover:bg-muted"
            onClick={() => {
              setQuery('');
              setStatusFilter('all');
            }}
          >
            Clear filters
          </button>
        ) : null}
        <button
          type="button"
          className="ml-auto rounded-medium px-2 py-1.5 text-body-small text-muted hover:bg-muted"
          onClick={() => void refreshWorkflowDomain()}
        >
          Refresh automations
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        {loadError ? (
          <div className="flex items-center justify-between gap-3 rounded-medium border border-muted p-4">
            <div className="flex min-w-0 flex-col gap-1">
              <span className="font-medium text-default">Couldn&apos;t load automations</span>
              <span className="text-body-small text-muted">Something went wrong loading your automations. Check your connection and try again.</span>
            </div>
            <button type="button" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default" onClick={() => void loadWorkflows()}>
              Try again
            </button>
          </div>
        ) : null}
        {actionError ? <p className="text-body-small text-danger">{actionError}</p> : null}
        {isLoading && !hasAny ? (
          <div className="flex min-h-32 items-center justify-center text-body-ui text-muted">Loading automations...</div>
        ) : null}
        {!isLoading && !loadError && workflows.length === 0 && cloudWorkflows.length === 0 ? (
          <div className="flex min-h-32 flex-col items-center justify-center gap-2 text-center">
            <span className="font-medium text-default">No automations to show.</span>
            <span className="text-body-small text-muted">Set up automations to do this group&apos;s work.</span>
            <button
              type="button"
              className="rounded-medium bg-button-primary-rest px-3 py-1.5 text-body-ui font-medium text-default"
              onClick={() => setDialog({ open: true })}
            >
              Set up automations
            </button>
          </div>
        ) : null}

        {filtered.length === 0 && filteredCloud.length === 0 && hasAny ? (
          <div className="flex min-h-32 flex-col items-center justify-center gap-2 text-center">
            <span className="font-medium text-default">No automations found</span>
            <span className="text-body-small text-muted">Try a different search or adjust your filters.</span>
            {filtersActive ? (
              <button
                type="button"
                className="rounded-medium px-3 py-1.5 text-body-ui text-default hover:bg-muted"
                onClick={() => {
                  setQuery('');
                  setStatusFilter('all');
                }}
              >
                Clear filters
              </button>
            ) : null}
          </div>
        ) : null}

        {filtered.length > 0 ? (
          <section className="flex min-w-0 flex-col gap-1">
            <h2 className="px-2 text-body-small font-medium text-muted">Local</h2>
            {filtered.map((workflow) => (
              <WorkflowRow
                key={workflow.id}
                workflow={workflow}
                lastRun={lastRunFor(workflow.id)}
                busy={busyIds.has(workflow.id)}
                onEdit={() => setDialog({ open: true, editing: workflow })}
                onRun={() =>
                  void withAction(workflow.id, async () => {
                    await runWorkflow(workflow.id);
                  })
                }
                onToggle={() =>
                  void withAction(workflow.id, async () => {
                    await toggleWorkflowEnabled(workflow.id);
                  })
                }
                onDelete={() =>
                  void withAction(workflow.id, async () => {
                    await removeWorkflow(workflow.id);
                  })
                }
              />
            ))}
          </section>
        ) : null}

        {isCloudLoading && cloudWorkflows.length === 0 ? (
          <div className="flex min-h-32 items-center justify-center text-body-ui text-muted">Loading cloud automations...</div>
        ) : null}
        {cloudError ? (
          <div className="flex items-center justify-between gap-3 rounded-medium border border-muted p-4">
            <span className="min-w-0 break-words text-body-small text-default">Cloud automations couldn&apos;t be loaded. {cloudError}</span>
            <button type="button" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default" onClick={() => void loadCloudWorkflows()}>
              Try again
            </button>
          </div>
        ) : null}
        {filteredCloud.length > 0 ? (
          <section className="flex min-w-0 flex-col gap-1">
            <h2 className="px-2 text-body-small font-medium text-muted">Cloud</h2>
            {filteredCloud.map((workflow) => {
              const lastRun = lastCloudRunFor(workflow.id);
              return (
                <CloudWorkflowRow
                  key={workflow.id}
                  workflow={workflow}
                  lastRun={lastRun}
                  busy={busyIds.has(workflow.id)}
                  onEdit={() => setDialog({ open: true, editing: workflow })}
                  onRun={() =>
                    void withAction(workflow.id, async () => {
                      await runCloudWorkflow(workflow.id);
                    })
                  }
                  onStop={() =>
                    lastRun
                      ? void withAction(workflow.id, async () => {
                          await stopRun(lastRun.id, workflow.id, true);
                        })
                      : undefined
                  }
                  onToggle={() =>
                    void withAction(workflow.id, async () => {
                      await toggleCloudWorkflowEnabled(workflow.id);
                    })
                  }
                  onDelete={() =>
                    void withAction(workflow.id, async () => {
                      await removeCloudWorkflow(workflow.id);
                    })
                  }
                />
              );
            })}
          </section>
        ) : null}

        <section id="groups" className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-body-ui font-semibold text-default">Groups</h2>
            <span className="text-body-small text-muted">Related automations that can share context and build on each other&apos;s work.</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              className="w-48 max-w-full rounded-medium border border-default bg-default px-3 py-1.5 text-body-ui text-default"
              placeholder="Name"
              aria-label="Group name"
              value={newGroupName}
              onChange={(event) => setNewGroupName(event.target.value)}
              disabled={creatingGroup}
            />
            <button
              type="button"
              className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default hover:bg-muted disabled:opacity-50"
              onClick={() => void createGroupNow()}
              disabled={creatingGroup || !newGroupName.trim()}
            >
              Create group
            </button>
          </div>
          {groupError ? (
            <div className="flex items-center justify-between gap-3 rounded-medium border border-muted p-3">
              <span className="min-w-0 break-words text-body-small text-danger">{groupError}</span>
              <button type="button" className="rounded-medium border border-default px-2 py-1 text-body-small text-default" onClick={() => void loadGroups()}>
                Retry
              </button>
            </div>
          ) : null}
          {groups.length === 0 ? (
            <p className="text-body-small text-muted">No automations found. Set up groups to do this group&apos;s work.</p>
          ) : (
            <div className="flex min-w-0 flex-col gap-2">
              {groups.map((group) => (
                <GroupCard key={group.id} group={group} workflows={workflows} onUpdated={() => void refreshWorkflowDomain()} />
              ))}
            </div>
          )}
        </section>
      </div>

      <WorkflowDialog
        open={dialog.open}
        editing={dialog.editing}
        initial={dialog.initial}
        onClose={() => setDialog({ open: false })}
      />
    </div>
  );
}

export function workflowRunSummary(run: WorkflowRun): string {
  const parts = [workflowRunStatusLabel(run.status), describeWorkflowRunTrigger(run.trigger), run.startedAt ? timeAgo(run.startedAt) : ''];
  return parts.filter(Boolean).join(' · ');
}

export function workflowTriggerSummary(workflow: Workflow): string {
  return workflow.triggers.map(workflowTriggerLabel).join(', ') || 'Manual';
}

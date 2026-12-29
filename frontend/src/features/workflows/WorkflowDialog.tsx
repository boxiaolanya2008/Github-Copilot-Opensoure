import { useEffect, useState } from 'react';
import { effectiveWorkflowSteps, workflowStepKindLabel, type Workflow, type WorkflowStepKind } from '@shared/domain/workflows';
import { cx } from '@/lib/utils';
import { listWorkspaceOptions, type WorkspaceOption } from './workflowApi';
import { createWorkflow, removeWorkflow, updateWorkflowById } from './workflowStore';

export type IntervalValue = 'manual' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'cron';

export interface WorkflowPreset {
  name: string;
  prompt: string;
  interval: IntervalValue;
  schedule_day?: number;
  schedule_hour?: number;
}

interface StepDraft {
  kind: WorkflowStepKind;
  title: string;
  prompt: string;
  command: string;
  cwd: string;
}

interface WorkflowDialogProps {
  open: boolean;
  editing?: Workflow | null;
  preset?: WorkflowPreset | null;
  onClose: () => void;
  onDeleted?: () => void;
}

const INTERVAL_OPTIONS: Array<{ value: IntervalValue; label: string }> = [
  { value: 'manual', label: 'Manual' },
  { value: 'hourly', label: 'Hourly' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'cron', label: 'CRON' },
];

const DAY_OPTIONS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function editingInterval(workflow: Workflow | null | undefined): IntervalValue {
  if (!workflow) return 'manual';
  const trigger = workflow.triggers.find((t) => t.kind === 'scheduled');
  if (!trigger?.cron) return 'manual';
  if (trigger.label === 'Daily') return 'daily';
  if (trigger.label === 'Weekly') return 'weekly';
  if (trigger.label === 'Hourly') return 'hourly';
  if (trigger.label === 'Monthly') return 'monthly';
  return 'cron';
}

function emptyStep(kind: WorkflowStepKind = 'prompt'): StepDraft {
  return { kind, title: '', prompt: '', command: '', cwd: '' };
}

function stepsFromWorkflow(workflow: Workflow | null | undefined): StepDraft[] {
  if (!workflow) return [emptyStep()];
  const steps = effectiveWorkflowSteps(workflow);
  if (steps.length === 0) return [emptyStep()];
  return steps.map((step) => ({
    kind: step.kind,
    title: step.title ?? '',
    prompt: step.prompt ?? '',
    command: step.command ?? '',
    cwd: step.cwd ?? '',
  }));
}

export function WorkflowDialog({ open, editing, preset, onClose, onDeleted }: WorkflowDialogProps) {
  const [name, setName] = useState('');
  const [steps, setSteps] = useState<StepDraft[]>([emptyStep()]);
  const [workspaceId, setWorkspaceId] = useState('');
  const [workspaces, setWorkspaces] = useState<WorkspaceOption[]>([]);
  const [interval, setInterval] = useState<IntervalValue>('manual');
  const [scheduleDay, setScheduleDay] = useState(1);
  const [scheduleHour, setScheduleHour] = useState(9);
  const [cron, setCron] = useState('');
  const [requireWriteAccess, setRequireWriteAccess] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(editing?.name ?? preset?.name ?? '');
    setSteps(
      editing || !preset
        ? stepsFromWorkflow(editing)
        : [{ kind: 'prompt', title: '', prompt: preset.prompt, command: '', cwd: '' }],
    );
    setWorkspaceId(editing?.workspaceId ?? '');
    setInterval(editing ? editingInterval(editing) : (preset?.interval ?? 'manual'));
    setScheduleDay(preset?.schedule_day ?? 1);
    setScheduleHour(preset?.schedule_hour ?? 9);
    setCron(editing?.triggers.find((t) => t.kind === 'scheduled')?.cron ?? '');
    setRequireWriteAccess(editing?.requireActorWritePermission ?? false);
    setConfirmingDelete(false);
    setError(null);
    listWorkspaceOptions()
      .then(setWorkspaces)
      .catch(() => setWorkspaces([]));
  }, [open, editing, preset]);

  if (!open) return null;

  const isEdit = Boolean(editing);
  const stepsValid = steps.length > 0 && steps.every((step) => (step.kind === 'prompt' ? step.prompt.trim().length > 0 : step.command.trim().length > 0));
  const canSave = name.trim().length > 0 && stepsValid && !saving;

  const updateStep = (index: number, patch: Partial<StepDraft>) => {
    setSteps((current) => current.map((step, i) => (i === index ? { ...step, ...patch } : step)));
  };

  const removeStep = (index: number) => {
    setSteps((current) => current.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    if (!canSave) return;
    if (steps.some((step) => step.kind === 'run_command') && !workspaceId) {
      setError('Choose a workspace to run commands in.');
      return;
    }
    setSaving(true);
    setError(null);
    const payloadSteps = steps.map((step) => {
      const base: Record<string, unknown> = { kind: step.kind };
      if (step.title.trim()) base.title = step.title.trim();
      if (step.kind === 'prompt') base.prompt = step.prompt;
      else {
        base.command = step.command;
        if (step.cwd.trim()) base.cwd = step.cwd.trim();
      }
      return base;
    });
    const firstPrompt = steps.find((step) => step.kind === 'prompt')?.prompt ?? '';
    const triggerParams = {
      interval,
      schedule_day: scheduleDay,
      schedule_hour: scheduleHour,
      cron: interval === 'cron' ? cron : undefined,
    };
    try {
      if (editing) {
        await updateWorkflowById(editing.id, {
          name: name.trim(),
          prompt: firstPrompt,
          steps: payloadSteps,
          workspace_id: workspaceId || null,
          ...triggerParams,
          require_actor_write_permission: requireWriteAccess,
        });
      } else {
        await createWorkflow({
          name: name.trim(),
          prompt: firstPrompt,
          steps: payloadSteps,
          workspace_id: workspaceId || null,
          ...triggerParams,
          require_actor_write_permission: requireWriteAccess,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing) return;
    setSaving(true);
    setError(null);
    try {
      await removeWorkflow(editing.id);
      setConfirmingDelete(false);
      onDeleted?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const knownWorkspace = workspaces.some((workspace) => workspace.id === workspaceId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? 'Edit automation' : 'New automation'}
        className="flex max-h-[85vh] w-full max-w-2xl min-w-0 flex-col overflow-hidden rounded-large border border-default bg-default shadow-floating-large"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-muted px-4 py-3">
          <h2 className="text-title-medium font-semibold text-default">{isEdit ? 'Edit automation' : 'New automation'}</h2>
          <button type="button" className="rounded-medium px-2 py-1 text-body-ui text-muted hover:bg-muted" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="text-body-ui font-medium text-default">Name</span>
            <input
              className="rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
              placeholder="e.g., Daily code review"
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={saving}
            />
          </label>

          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-body-ui font-medium text-default">Steps</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className="rounded-medium border border-default px-2 py-1 text-body-small text-default hover:bg-muted"
                  onClick={() => setSteps((current) => [...current, emptyStep('prompt')])}
                  disabled={saving || steps.length >= 20}
                >
                  Add prompt
                </button>
                <button
                  type="button"
                  className="rounded-medium border border-default px-2 py-1 text-body-small text-default hover:bg-muted"
                  onClick={() => setSteps((current) => [...current, emptyStep('run_command')])}
                  disabled={saving || steps.length >= 20}
                >
                  Add command
                </button>
              </div>
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              {steps.map((step, index) => (
                <div key={index} className="flex min-w-0 flex-col gap-2 rounded-medium border border-muted p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-body-small font-medium text-muted">
                      {index + 1}. {workflowStepKindLabel(step.kind)}
                    </span>
                    <button
                      type="button"
                      className="rounded-medium px-2 py-0.5 text-body-small text-danger hover:bg-muted"
                      onClick={() => removeStep(index)}
                      disabled={saving || steps.length <= 1}
                    >
                      Remove
                    </button>
                  </div>
                  {step.kind === 'prompt' ? (
                    <textarea
                      className="min-h-20 rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
                      placeholder="Describe what this step should do."
                      value={step.prompt}
                      onChange={(event) => updateStep(index, { prompt: event.target.value })}
                      disabled={saving}
                    />
                  ) : (
                    <div className="flex flex-col gap-2">
                      <input
                        className="rounded-medium border border-default bg-default px-3 py-2 font-mono text-body-ui text-default"
                        placeholder="e.g., npm test"
                        value={step.command}
                        onChange={(event) => updateStep(index, { command: event.target.value })}
                        disabled={saving}
                      />
                      <input
                        className="rounded-medium border border-default bg-default px-3 py-1.5 text-body-small text-default"
                        placeholder="Working directory inside the workspace (optional)"
                        value={step.cwd}
                        onChange={(event) => updateStep(index, { cwd: event.target.value })}
                        disabled={saving}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="text-body-ui font-medium text-default">Workspace</span>
            <select
              className="w-full max-w-full rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
              value={workspaceId}
              onChange={(event) => setWorkspaceId(event.target.value)}
              disabled={saving}
            >
              <option value="">No workspace</option>
              {workspaceId && !knownWorkspace ? <option value={workspaceId}>Missing workspace</option> : null}
              {workspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.name || workspace.displayPath || workspace.id}
                </option>
              ))}
            </select>
            <span className="text-body-small text-muted">Command steps run in this workspace folder.</span>
          </label>

          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="text-body-ui font-medium text-default">Interval</span>
            <select
              id="workflow-interval"
              className="w-48 max-w-full rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
              value={interval}
              onChange={(event) => setInterval(event.target.value as IntervalValue)}
              disabled={saving}
            >
              {INTERVAL_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          {interval === 'weekly' ? (
            <div className="flex flex-wrap gap-3">
              <label className="flex min-w-0 flex-col gap-1.5">
                <span className="text-body-ui font-medium text-default">Day of week</span>
                <select
                  className="w-48 max-w-full rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
                  value={scheduleDay}
                  onChange={(event) => setScheduleDay(Number(event.target.value))}
                  disabled={saving}
                >
                  {DAY_OPTIONS.map((day, index) => (
                    <option key={day} value={index}>
                      {day}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex min-w-0 flex-col gap-1.5">
                <span className="text-body-ui font-medium text-default">Time of day</span>
                <select
                  className="w-48 max-w-full rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
                  value={scheduleHour}
                  onChange={(event) => setScheduleHour(Number(event.target.value))}
                  disabled={saving}
                >
                  {Array.from({ length: 24 }, (_, hour) => (
                    <option key={hour} value={hour}>
                      {hour.toString().padStart(2, '0')}:00
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
          {interval === 'daily' || interval === 'monthly' ? (
            <label className="flex min-w-0 flex-col gap-1.5">
              <span className="text-body-ui font-medium text-default">Time of day</span>
              <select
                className="w-48 max-w-full rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
                value={scheduleHour}
                onChange={(event) => setScheduleHour(Number(event.target.value))}
                disabled={saving}
              >
                {Array.from({ length: 24 }, (_, hour) => (
                  <option key={hour} value={hour}>
                    {hour.toString().padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {interval === 'cron' ? (
            <label className="flex min-w-0 flex-col gap-1.5">
              <span className="text-body-ui font-medium text-default">Expression</span>
              <input
                className="rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
                placeholder="0 9 * * *"
                value={cron}
                onChange={(event) => setCron(event.target.value)}
                disabled={saving}
              />
            </label>
          ) : null}
          <label className="flex min-w-0 items-start gap-2 text-body-ui text-default">
            <input type="checkbox" checked={requireWriteAccess} onChange={(event) => setRequireWriteAccess(event.target.checked)} disabled={saving} />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-medium">Require write access to trigger</span>
              <span className="text-body-small text-muted">
                When on, the automation only runs if the user who triggered the event has write access to the repository. Leave off to let any
                actor trigger it.
              </span>
            </span>
          </label>
          {error ? <p className="text-body-small text-danger">{error}</p> : null}
        </div>
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-muted px-4 py-3">
          <div>
            {isEdit ? (
              <button
                type="button"
                className={cx('rounded-medium px-3 py-2 text-body-ui', 'text-danger hover:bg-muted')}
                onClick={() => setConfirmingDelete(true)}
                disabled={saving}
              >
                Delete automation
              </button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="rounded-medium px-3 py-2 text-body-ui text-default hover:bg-muted" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button
              type="button"
              className="rounded-medium bg-button-primary-rest px-3 py-2 text-body-ui font-medium text-default disabled:opacity-50"
              onClick={() => void handleSave()}
              disabled={!canSave}
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      </div>
      {confirmingDelete ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4">
          <div role="alertdialog" aria-modal="true" className="flex w-full max-w-md flex-col gap-3 rounded-large border border-default bg-default p-4 shadow-floating-large">
            <h3 className="text-title-medium font-semibold text-default">Delete automation?</h3>
            <p className="text-body-ui text-default">
              Permanently deletes this automation and all its run history. This can&apos;t be undone.
            </p>
            {error ? <p className="text-body-small text-danger">{error}</p> : null}
            <div className="flex justify-end gap-2">
              <button type="button" className="rounded-medium px-3 py-2 text-body-ui text-default hover:bg-muted" onClick={() => setConfirmingDelete(false)} disabled={saving}>
                Cancel
              </button>
              <button
                type="button"
                className="rounded-medium bg-button-danger-rest px-3 py-2 text-body-ui font-medium text-default"
                onClick={() => void handleDelete()}
                disabled={saving}
              >
                Delete automation
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

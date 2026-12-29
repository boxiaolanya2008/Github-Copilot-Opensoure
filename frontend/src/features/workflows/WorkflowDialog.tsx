import { useEffect, useState } from 'react';
import type { CloudWorkflow, Workflow } from '@shared/domain/workflows';
import { cx } from '@/lib/utils';
import { createWorkflow, removeCloudWorkflow, removeWorkflow, updateCloudWorkflowById, updateWorkflowById } from './workflowStore';

export interface WorkflowDialogDraft {
  name?: string;
  prompt?: string;
  description?: string;
  interval?: 'manual' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'cron';
  schedule_day?: number;
  schedule_hour?: number;
  schedule_minute?: number;
  cron?: string;
  runInCloud?: boolean;
  requireWriteAccess?: boolean;
  repository?: { owner: string; name: string } | null;
}

interface WorkflowDialogProps {
  open: boolean;
  editing?: Workflow | CloudWorkflow | null;
  initial?: WorkflowDialogDraft;
  onClose: () => void;
  onDeleted?: () => void;
}

const INTERVAL_OPTIONS: Array<{ value: NonNullable<WorkflowDialogDraft['interval']>; label: string }> = [
  { value: 'manual', label: 'Manual' },
  { value: 'hourly', label: 'Hourly' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'cron', label: 'CRON' },
];

const DAY_OPTIONS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function isCloudEditing(editing: Workflow | CloudWorkflow | null | undefined): editing is CloudWorkflow {
  return Boolean(editing && 'currentRevisionId' in editing && !('source' in editing));
}

function editingInterval(editing: Workflow | CloudWorkflow | null | undefined): NonNullable<WorkflowDialogDraft['interval']> {
  if (!editing) return 'manual';
  if ('source' in editing) {
    const trigger = editing.triggers.find((t) => t.kind === 'scheduled');
    if (!trigger?.cron) return 'manual';
    if (trigger.label === 'Daily') return 'daily';
    if (trigger.label === 'Weekly') return 'weekly';
    if (trigger.label === 'Hourly') return 'hourly';
    if (trigger.label === 'Monthly') return 'monthly';
    return 'cron';
  }
  const trigger = editing.triggers.find((t) => t.event === 'schedule');
  if (!trigger?.cron) return editing.triggers.length > 0 ? 'manual' : 'manual';
  return 'daily';
}

export function WorkflowDialog({ open, editing, initial, onClose, onDeleted }: WorkflowDialogProps) {
  const [name, setName] = useState('');
  const [prompt, setPrompt] = useState('');
  const [interval, setInterval] = useState<NonNullable<WorkflowDialogDraft['interval']>>('manual');
  const [scheduleDay, setScheduleDay] = useState(1);
  const [scheduleHour, setScheduleHour] = useState(9);
  const [cron, setCron] = useState('');
  const [runInCloud, setRunInCloud] = useState(false);
  const [requireWriteAccess, setRequireWriteAccess] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(editing?.name ?? initial?.name ?? '');
    setPrompt(editing?.prompt ?? initial?.prompt ?? '');
    setInterval(initial?.interval ?? editingInterval(editing));
    setScheduleDay(initial?.schedule_day ?? 1);
    setScheduleHour(initial?.schedule_hour ?? 9);
    setCron(initial?.cron ?? '');
    setRunInCloud(false);
    setRequireWriteAccess(editing?.requireActorWritePermission ?? initial?.requireWriteAccess ?? false);
    setConfirmingDelete(false);
    setError(null);
  }, [open, editing, initial]);

  if (!open) return null;

  const isEdit = Boolean(editing);
  const isCloud = isCloudEditing(editing);
  const canSave = name.trim().length > 0 && prompt.trim().length > 0 && !saving;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    setError(null);
    const triggerParams = {
      interval,
      schedule_day: scheduleDay,
      schedule_hour: scheduleHour,
      cron: interval === 'cron' ? cron : undefined,
    };
    try {
      if (editing && isCloud) {
        await updateCloudWorkflowById(editing.id, {
          name: name.trim(),
          prompt,
          require_actor_write_permission: requireWriteAccess,
        });
      } else if (editing) {
        await updateWorkflowById(editing.id, {
          name: name.trim(),
          prompt,
          ...triggerParams,
          require_actor_write_permission: requireWriteAccess,
        });
      } else {
        const repository = initial?.repository ?? { owner: 'octocat', name: 'github-app' };
        await createWorkflow({
          name: name.trim(),
          prompt,
          description: initial?.description,
          run_in_cloud: runInCloud,
          repository,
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
      if (isCloud) await removeCloudWorkflow(editing.id);
      else await removeWorkflow(editing.id);
      setConfirmingDelete(false);
      onDeleted?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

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
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="text-body-ui font-medium text-default">Instructions for each run</span>
            <textarea
              className="min-h-24 rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
              placeholder="Describe what this automation should do."
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              disabled={saving}
            />
          </label>
          <div className="flex flex-col gap-1.5">
            <label className="text-body-ui font-medium text-default" htmlFor="workflow-interval">
              Interval
            </label>
            <select
              id="workflow-interval"
              className="w-48 max-w-full rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
              value={interval}
              onChange={(event) => setInterval(event.target.value as NonNullable<WorkflowDialogDraft['interval']>)}
              disabled={saving || isCloud}
            >
              {INTERVAL_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          {interval === 'weekly' ? (
            <div className="flex flex-wrap gap-3">
              <label className="flex min-w-0 flex-col gap-1.5">
                <span className="text-body-ui font-medium text-default">Day of week</span>
                <select
                  className="w-48 max-w-full rounded-medium border border-default bg-default px-3 py-2 text-body-ui text-default"
                  value={scheduleDay}
                  onChange={(event) => setScheduleDay(Number(event.target.value))}
                  disabled={saving || isCloud}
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
                  disabled={saving || isCloud}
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
                disabled={saving || isCloud}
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
                disabled={saving || isCloud}
              />
            </label>
          ) : null}
          {!isEdit ? (
            <label className="flex min-w-0 items-start gap-2 text-body-ui text-default">
              <input type="checkbox" checked={runInCloud} onChange={(event) => setRunInCloud(event.target.checked)} disabled={saving} />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="font-medium">Run in the cloud</span>
                <span className="text-body-small text-muted">Run even when your computer is off, triggered by events or on a schedule.</span>
              </span>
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

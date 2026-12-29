import { useEffect, useState, type FormEvent } from 'react';
import { Button, Dialog, Field, Input, Select, Textarea } from '@/components/ui';
import {
  REPOSITORY_EVENT_OPTIONS,
  WEEKDAY_LABELS,
  WORKFLOW_STEP_KINDS,
  WORKFLOW_STEP_KIND_LABELS,
  WORKFLOW_TRIGGER_KINDS,
  WORKFLOW_TRIGGER_KIND_LABELS,
  normalizeWorkflowTrigger,
  type Workflow,
  type WorkflowStep,
  type WorkflowStepKind,
  type WorkflowTrigger,
  type WorkflowTriggerKind,
} from '@shared/domain/workflows';
import { uid } from '@/lib/utils';

export interface WorkflowEditorInput {
  name: string;
  description: string;
  trigger: WorkflowTrigger;
  steps: WorkflowStep[];
}

export interface WorkflowEditorDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  initial?: Workflow | null;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: WorkflowEditorInput) => void;
}

const TRIGGER_HINTS: Record<WorkflowTriggerKind, string> = {
  manual: 'Runs only when you start it from the gallery or a run page.',
  hourly: 'Runs at the start of every hour.',
  daily: 'Runs once a day at the chosen time.',
  weekly: 'Runs once a week on the chosen day and time.',
  'repository-event': "Starts when the selected repository event happens. Events Copilot creates don't start it.",
};

export function WorkflowEditorDialog({ open, mode, initial, saving, error, onClose, onSubmit }: WorkflowEditorDialogProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [trigger, setTrigger] = useState<WorkflowTrigger>({ kind: 'manual' });
  const [steps, setSteps] = useState<WorkflowStep[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);
  const initialId = initial?.id ?? null;

  useEffect(() => {
    if (!open) return;
    setLocalError(null);
    if (mode === 'edit' && initial) {
      setName(initial.name);
      setDescription(initial.description);
      setTrigger(normalizeWorkflowTrigger(initial.trigger));
      setSteps(initial.steps.map((step) => ({ ...step })));
      return;
    }
    setName('');
    setDescription('');
    setTrigger({ kind: 'manual' });
    setSteps([{ id: uid('step'), title: 'Gather context', kind: 'prompt', detail: '' }]);
  }, [open, mode, initialId]);

  const changeTriggerKind = (kind: WorkflowTriggerKind) => {
    setTrigger(
      normalizeWorkflowTrigger({
        ...trigger,
        kind,
        hour: trigger.hour ?? 9,
        minute: trigger.minute ?? 0,
        dayOfWeek: trigger.dayOfWeek ?? 1,
        event: trigger.event ?? REPOSITORY_EVENT_OPTIONS[0],
      }),
    );
  };

  const updateStep = (id: string, patch: Partial<WorkflowStep>) => {
    setSteps((previous) => previous.map((step) => (step.id === id ? { ...step, ...patch } : step)));
  };

  const moveStep = (index: number, delta: number) => {
    setSteps((previous) => {
      const target = index + delta;
      if (target < 0 || target >= previous.length) return previous;
      const next = [...previous];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const addStep = () => {
    setSteps((previous) => [...previous, { id: uid('step'), title: `Step ${previous.length + 1}`, kind: 'prompt', detail: '' }]);
  };

  const removeStep = (id: string) => {
    setSteps((previous) => previous.filter((step) => step.id !== id));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setLocalError('Workflow name is required.');
      return;
    }
    setLocalError(null);
    onSubmit({
      name: trimmedName,
      description: description.trim(),
      trigger: normalizeWorkflowTrigger(trigger),
      steps: steps.map((step) => ({
        ...step,
        title: step.title.trim() || 'Untitled step',
        detail: step.detail.trim(),
        tool: step.kind === 'tool' ? step.tool?.trim() || undefined : undefined,
      })),
    });
  };

  const message = localError ?? error;

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={mode === 'create' ? 'New automation' : 'Edit automation'}
      description="Describe what this automation should do and when it should run."
      size="lg"
      hideClose={saving}
      footer={
        <div className="wf-dialog-actions">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="wf-editor-form" loading={saving}>
            {mode === 'create' ? 'Create automation' : 'Save changes'}
          </Button>
        </div>
      }
    >
      <form id="wf-editor-form" className="wf-editor-form" onSubmit={handleSubmit} noValidate>
        {message ? (
          <p className="wf-inline-error" role="alert">
            {message}
          </p>
        ) : null}
        <Field label="Workflow name" htmlFor="wf-editor-name" required>
          <Input
            id="wf-editor-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Weekly issue triage"
            autoComplete="off"
            invalid={Boolean(localError) && !name.trim()}
          />
        </Field>
        <Field label="Description" htmlFor="wf-editor-description" hint="Shown in the automation gallery and run pages.">
          <Textarea
            id="wf-editor-description"
            rows={2}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What should this automation keep an eye on?"
          />
        </Field>
        <Field label="Trigger" htmlFor="wf-editor-trigger" hint={TRIGGER_HINTS[trigger.kind]}>
          <Select
            id="wf-editor-trigger"
            value={trigger.kind}
            onChange={(event) => changeTriggerKind(event.target.value as WorkflowTriggerKind)}
            options={WORKFLOW_TRIGGER_KINDS.map((kind) => ({ value: kind, label: WORKFLOW_TRIGGER_KIND_LABELS[kind] }))}
          />
        </Field>
        {trigger.kind === 'repository-event' ? (
          <Field label="Event" htmlFor="wf-editor-event">
            <Select
              id="wf-editor-event"
              value={trigger.event ?? REPOSITORY_EVENT_OPTIONS[0]}
              onChange={(event) => setTrigger({ ...trigger, kind: 'repository-event', event: event.target.value })}
              options={REPOSITORY_EVENT_OPTIONS.map((eventName) => ({ value: eventName, label: eventName }))}
            />
          </Field>
        ) : null}
        {trigger.kind === 'daily' || trigger.kind === 'weekly' ? (
          <div className="wf-editor-schedule">
            {trigger.kind === 'weekly' ? (
              <Field label="Day of week" htmlFor="wf-editor-day">
                <Select
                  id="wf-editor-day"
                  value={String(trigger.dayOfWeek ?? 1)}
                  onChange={(event) => setTrigger({ ...trigger, dayOfWeek: Number(event.target.value) })}
                  options={WEEKDAY_LABELS.map((label, index) => ({ value: String(index), label }))}
                />
              </Field>
            ) : null}
            <Field label="Hour" htmlFor="wf-editor-hour">
              <Input
                id="wf-editor-hour"
                type="number"
                min={0}
                max={23}
                value={String(trigger.hour ?? 9)}
                onChange={(event) => setTrigger({ ...trigger, hour: Number(event.target.value) })}
              />
            </Field>
            <Field label="Minute" htmlFor="wf-editor-minute">
              <Input
                id="wf-editor-minute"
                type="number"
                min={0}
                max={59}
                value={String(trigger.minute ?? 0)}
                onChange={(event) => setTrigger({ ...trigger, minute: Number(event.target.value) })}
              />
            </Field>
          </div>
        ) : null}

        <div className="wf-editor-steps">
          <div className="wf-editor-steps-head">
            <span className="ui-field-label">Steps</span>
            <Button size="sm" onClick={addStep}>
              Add step
            </Button>
          </div>
          {steps.length === 0 ? <p className="wf-muted">No steps yet. Add a step to describe what the automation does.</p> : null}
          {steps.map((step, index) => (
            <div className="wf-step-editor" key={step.id}>
              <div className="wf-step-editor-head">
                <span className="wf-step-number" aria-hidden="true">
                  {index + 1}
                </span>
                <Input
                  aria-label={`Step ${index + 1} title`}
                  value={step.title}
                  onChange={(event) => updateStep(step.id, { title: event.target.value })}
                  placeholder="Step title"
                />
                <Select
                  aria-label={`Step ${index + 1} kind`}
                  value={step.kind}
                  onChange={(event) => {
                    const kind = event.target.value as WorkflowStepKind;
                    updateStep(step.id, { kind, tool: kind === 'tool' ? step.tool ?? 'shell' : undefined });
                  }}
                  options={WORKFLOW_STEP_KINDS.map((kind) => ({ value: kind, label: WORKFLOW_STEP_KIND_LABELS[kind] }))}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => moveStep(index, -1)}
                  disabled={index === 0}
                  aria-label={`Move step ${index + 1} up`}
                >
                  ↑
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => moveStep(index, 1)}
                  disabled={index === steps.length - 1}
                  aria-label={`Move step ${index + 1} down`}
                >
                  ↓
                </Button>
                <Button variant="ghost" size="sm" onClick={() => removeStep(step.id)} aria-label={`Remove step ${index + 1}`}>
                  ✕
                </Button>
              </div>
              <Textarea
                aria-label={`Step ${index + 1} detail`}
                rows={2}
                value={step.detail}
                onChange={(event) => updateStep(step.id, { detail: event.target.value })}
                placeholder="Describe what this step should do."
              />
              {step.kind === 'tool' ? (
                <Input
                  aria-label={`Step ${index + 1} tool`}
                  value={step.tool ?? ''}
                  onChange={(event) => updateStep(step.id, { tool: event.target.value })}
                  placeholder="Tool name, e.g. shell or github/label_issue"
                />
              ) : null}
            </div>
          ))}
        </div>
      </form>
    </Dialog>
  );
}

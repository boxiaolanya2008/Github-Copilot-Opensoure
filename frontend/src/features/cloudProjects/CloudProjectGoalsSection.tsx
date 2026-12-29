import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CLOUD_PROJECT_MAX_METRICS,
  GOAL_METRIC_KINDS,
  GOAL_METRIC_WINDOWS,
  createDefaultGoalMetric,
  metricKindLabel,
  metricUnitForKind,
  validateGoalMetricInput,
  validateGoalText,
  type CloudProject,
  type CloudProjectGoalMetric,
  type CloudProjectGoalsPatch,
  type CloudProjectMetricKind,
  type CloudProjectMetricWindow,
} from '@shared/domain/cloudProjects';

export interface CloudProjectGoalsSectionProps {
  project: CloudProject;
  busy: boolean;
  onSave: (patch: CloudProjectGoalsPatch) => Promise<CloudProject | null>;
}

interface MetricFormState {
  metricId: string | null;
  name: string;
  metric: CloudProjectMetricKind;
  target: string;
  window: CloudProjectMetricWindow;
}

function unitSuffix(metric: CloudProjectMetricKind): string {
  const unit = metricUnitForKind(metric);
  if (unit === '%') return '%';
  if (unit === 'per_day') return ' / day';
  return '';
}

export function CloudProjectGoalsSection({ project, busy, onSave }: CloudProjectGoalsSectionProps) {
  const [draftText, setDraftText] = useState(project.goals.text);
  const [goalError, setGoalError] = useState<string | null>(null);
  const [metricForm, setMetricForm] = useState<MetricFormState | null>(null);
  const [metricError, setMetricError] = useState<string | null>(null);
  const [savingGoal, setSavingGoal] = useState(false);
  const [savingMetrics, setSavingMetrics] = useState(false);

  const goalText = project.goals.text;
  useEffect(() => {
    setDraftText(goalText);
    setGoalError(null);
  }, [project.id, goalText]);

  const dirtyText = draftText !== goalText;
  const byteLength = useMemo(() => new TextEncoder().encode(draftText).length, [draftText]);
  const overLimit = byteLength > project.goals.maxBytes;
  const metrics = project.goals.metrics;
  const metricsFull = metrics.length >= CLOUD_PROJECT_MAX_METRICS;

  const saveGoalText = async () => {
    const problem = validateGoalText(draftText, project.goals.maxBytes);
    if (problem) {
      setGoalError(problem);
      return;
    }
    setGoalError(null);
    setSavingGoal(true);
    await onSave({ text: draftText });
    setSavingGoal(false);
  };

  const openAddMetric = () => {
    setMetricError(null);
    setMetricForm({
      metricId: null,
      name: metricKindLabel('success_rate'),
      metric: 'success_rate',
      target: '95',
      window: 'week',
    });
  };

  const openEditMetric = (metric: CloudProjectGoalMetric) => {
    setMetricError(null);
    setMetricForm({
      metricId: metric.id,
      name: metric.name,
      metric: metric.metric,
      target: String(metric.target),
      window: metric.window,
    });
  };

  const handleMetricKindChange = (nextKind: CloudProjectMetricKind) => {
    setMetricForm((current) => {
      if (!current) return current;
      const previousDefaultName = metricKindLabel(current.metric);
      const nextUnit = metricUnitForKind(nextKind);
      const nextName = !current.name.trim() || current.name === previousDefaultName ? metricKindLabel(nextKind) : current.name;
      const parsedTarget = Number(current.target);
      const nextTarget = nextUnit === '%' && (!Number.isFinite(parsedTarget) || parsedTarget > 100) ? '95' : current.target;
      return { ...current, metric: nextKind, name: nextName, target: nextTarget };
    });
  };

  const submitMetric = async (event: FormEvent) => {
    event.preventDefault();
    if (!metricForm) return;
    const target = Number(metricForm.target);
    const problem = validateGoalMetricInput({
      name: metricForm.name,
      metric: metricForm.metric,
      target,
      window: metricForm.window,
    });
    if (problem) {
      setMetricError(problem);
      return;
    }
    const nextMetric: CloudProjectGoalMetric = metricForm.metricId
      ? {
          id: metricForm.metricId,
          name: metricForm.name.trim(),
          metric: metricForm.metric,
          target,
          window: metricForm.window,
          unit: metricUnitForKind(metricForm.metric),
        }
      : createDefaultGoalMetric(metricForm.metric, {
          name: metricForm.name.trim(),
          target,
          window: metricForm.window,
        });
    const nextMetrics = metricForm.metricId
      ? metrics.map((metric) => (metric.id === metricForm.metricId ? nextMetric : metric))
      : [...metrics, nextMetric];
    if (nextMetrics.length > CLOUD_PROJECT_MAX_METRICS) {
      setMetricError(`A project can track at most ${CLOUD_PROJECT_MAX_METRICS} goal metrics.`);
      return;
    }
    setMetricError(null);
    setSavingMetrics(true);
    const saved = await onSave({ metrics: nextMetrics });
    setSavingMetrics(false);
    if (saved) setMetricForm(null);
  };

  const removeMetric = async (metric: CloudProjectGoalMetric) => {
    setMetricError(null);
    setSavingMetrics(true);
    const saved = await onSave({ metrics: metrics.filter((item) => item.id !== metric.id) });
    setSavingMetrics(false);
    if (saved && metricForm?.metricId === metric.id) setMetricForm(null);
  };

  const saving = busy || savingGoal || savingMetrics;

  return (
    <section className="cloud-projects-section" aria-labelledby={`goal-heading-${project.id}`}>
      <div className="cloud-projects-section-head">
        <h2 id={`goal-heading-${project.id}`} className="cloud-projects-section-title">
          Goal
        </h2>
        <span className="ui-field-hint">What this project's agent should work toward.</span>
      </div>

      <div className="ui-field">
        <label className="ui-field-label" htmlFor={`goal-text-${project.id}`}>
          Project goal
        </label>
        <textarea
          id={`goal-text-${project.id}`}
          className="ui-textarea"
          value={draftText}
          rows={5}
          disabled={saving}
          aria-invalid={overLimit || Boolean(goalError)}
          placeholder="e.g., Make checkout reliable: no failed payouts and p95 checkout under 2s."
          onChange={(event) => {
            setDraftText(event.target.value);
            setGoalError(null);
          }}
        />
        <div className="cloud-projects-goal-meta">
          <span className={overLimit ? 'cloud-projects-over-limit' : 'ui-field-hint'}>
            {byteLength.toLocaleString()} / {project.goals.maxBytes.toLocaleString()} bytes
          </span>
          {project.goals.updatedAt ? (
            <span className="ui-field-hint">
              Last updated by {project.goals.updatedBy === 'agent' ? "the project's agent" : 'you'} on{' '}
              {new Date(project.goals.updatedAt).toLocaleString()}
            </span>
          ) : null}
        </div>
        {goalError ? (
          <span className="cloud-projects-field-error" role="alert">
            {goalError}
          </span>
        ) : null}
        <div className="cloud-projects-actions-row">
          <button type="button" className="ui-btn ui-btn--primary ui-btn--sm" disabled={!dirtyText || saving || overLimit} onClick={() => void saveGoalText()}>
            {savingGoal ? 'Saving…' : 'Save goal'}
          </button>
          <button
            type="button"
            className="ui-btn ui-btn--sm"
            disabled={!dirtyText || saving}
            onClick={() => {
              setDraftText(goalText);
              setGoalError(null);
            }}
          >
            Discard changes
          </button>
          {dirtyText ? <span className="ui-badge ui-badge--warning">Unsaved changes</span> : null}
        </div>
      </div>

      <div className="cloud-projects-subsection">
        <div className="cloud-projects-section-head">
          <div>
            <h3 className="cloud-projects-subsection-title">Goal metrics</h3>
            <span className="ui-field-hint">Measure this project's runs and merges against targets.</span>
          </div>
          <button
            type="button"
            className="ui-btn ui-btn--sm"
            disabled={metricsFull || saving || metricForm?.metricId === null}
            title={metricsFull ? `A project can track at most ${CLOUD_PROJECT_MAX_METRICS} goal metrics.` : undefined}
            onClick={openAddMetric}
          >
            Add a goal metric
          </button>
        </div>

        {metrics.length === 0 ? (
          <div className="ui-empty cloud-projects-metrics-empty">
            <span>No goal metrics yet</span>
            <span className="ui-field-hint">Add a target like a 95% success rate to track this project's progress.</span>
          </div>
        ) : (
          <ul className="cloud-projects-metrics-list">
            {metrics.map((metric) => (
              <li key={metric.id} className="cloud-projects-metric-item" data-goal-metric-id={metric.id}>
                <div className="cloud-projects-metric-main">
                  <span className="cloud-projects-metric-name">{metric.name}</span>
                  <span className="cloud-projects-metric-target">
                    Target {metric.target}
                    {unitSuffix(metric.metric)}
                  </span>
                  <span className="ui-badge">{metricKindLabel(metric.metric)}</span>
                  <span className="ui-badge">{metric.window === 'day' ? 'Last 24 hours' : 'Last 7 days'}</span>
                </div>
                <div className="cloud-projects-metric-actions">
                  <button type="button" className="ui-btn ui-btn--sm ui-btn--ghost" disabled={saving} onClick={() => openEditMetric(metric)}>
                    Edit
                  </button>
                  <button type="button" className="ui-btn ui-btn--sm ui-btn--danger" disabled={saving} onClick={() => void removeMetric(metric)}>
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {metricForm && metricForm.metricId === null ? (
          <form className="cloud-projects-metric-form ui-card" onSubmit={submitMetric} noValidate>
            <span className="cloud-projects-section-caption">Add a goal metric</span>
            <div className="cloud-projects-dialog-row">
              <label className="ui-field">
                <span className="ui-field-label">Name</span>
                <input
                  className="ui-input"
                  value={metricForm.name}
                  maxLength={60}
                  required
                  onChange={(event) => setMetricForm({ ...metricForm, name: event.target.value })}
                />
              </label>
              <label className="ui-field">
                <span className="ui-field-label">Metric</span>
                <select
                  className="ui-select"
                  value={metricForm.metric}
                  onChange={(event) => handleMetricKindChange(event.target.value as CloudProjectMetricKind)}
                >
                  {GOAL_METRIC_KINDS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="cloud-projects-dialog-row">
              <label className="ui-field">
                <span className="ui-field-label">Target {unitSuffix(metricForm.metric)}</span>
                <input
                  className="ui-input"
                  type="number"
                  min={0}
                  max={metricForm.metric === 'success_rate' ? 100 : 1_000_000_000}
                  step="any"
                  value={metricForm.target}
                  required
                  onChange={(event) => setMetricForm({ ...metricForm, target: event.target.value })}
                />
              </label>
              <label className="ui-field">
                <span className="ui-field-label">Window</span>
                <select
                  className="ui-select"
                  value={metricForm.window}
                  onChange={(event) => setMetricForm({ ...metricForm, window: event.target.value as CloudProjectMetricWindow })}
                >
                  {GOAL_METRIC_WINDOWS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {metricError ? (
              <span className="cloud-projects-field-error" role="alert">
                {metricError}
              </span>
            ) : null}
            <div className="cloud-projects-actions-row">
              <button type="submit" className="ui-btn ui-btn--primary ui-btn--sm" disabled={saving}>
                {savingMetrics ? 'Saving…' : 'Add metric'}
              </button>
              <button
                type="button"
                className="ui-btn ui-btn--sm"
                disabled={saving}
                onClick={() => {
                  setMetricForm(null);
                  setMetricError(null);
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : null}

        {metricForm && metricForm.metricId !== null ? (
          <form className="cloud-projects-metric-form ui-card" onSubmit={submitMetric} noValidate>
            <span className="cloud-projects-section-caption">Edit {metricForm.name.trim() || 'metric'}</span>
            <div className="cloud-projects-dialog-row">
              <label className="ui-field">
                <span className="ui-field-label">Name</span>
                <input
                  className="ui-input"
                  value={metricForm.name}
                  maxLength={60}
                  required
                  onChange={(event) => setMetricForm({ ...metricForm, name: event.target.value })}
                />
              </label>
              <label className="ui-field">
                <span className="ui-field-label">Metric</span>
                <select
                  className="ui-select"
                  value={metricForm.metric}
                  onChange={(event) => handleMetricKindChange(event.target.value as CloudProjectMetricKind)}
                >
                  {GOAL_METRIC_KINDS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="cloud-projects-dialog-row">
              <label className="ui-field">
                <span className="ui-field-label">Target {unitSuffix(metricForm.metric)}</span>
                <input
                  className="ui-input"
                  type="number"
                  min={0}
                  max={metricForm.metric === 'success_rate' ? 100 : 1_000_000_000}
                  step="any"
                  value={metricForm.target}
                  required
                  onChange={(event) => setMetricForm({ ...metricForm, target: event.target.value })}
                />
              </label>
              <label className="ui-field">
                <span className="ui-field-label">Window</span>
                <select
                  className="ui-select"
                  value={metricForm.window}
                  onChange={(event) => setMetricForm({ ...metricForm, window: event.target.value as CloudProjectMetricWindow })}
                >
                  {GOAL_METRIC_WINDOWS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {metricError ? (
              <span className="cloud-projects-field-error" role="alert">
                {metricError}
              </span>
            ) : null}
            <div className="cloud-projects-actions-row">
              <button type="submit" className="ui-btn ui-btn--primary ui-btn--sm" disabled={saving}>
                {savingMetrics ? 'Saving…' : 'Save metric'}
              </button>
              <button
                type="button"
                className="ui-btn ui-btn--sm"
                disabled={saving}
                onClick={() => {
                  setMetricForm(null);
                  setMetricError(null);
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : null}
      </div>
    </section>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { WorkflowDialog, type WorkflowPreset } from './WorkflowDialog';

interface AutomationTemplate {
  title: string;
  description: string;
  values: WorkflowPreset;
}

const BUILTIN_AUTOMATION_TEMPLATES: AutomationTemplate[] = [
  {
    title: 'Issue triage',
    description: 'Review the latest GitHub issues and propose priorities and owners.',
    values: {
      name: 'Issue triage',
      prompt: 'Review the latest GitHub issues and propose priorities and owners.',
      interval: 'daily',
      schedule_hour: 9,
    },
  },
  {
    title: 'Changelog draft',
    description: 'Summarize key merged PRs this week into a release-note draft.',
    values: {
      name: 'Changelog draft',
      prompt: 'Summarize key merged PRs this week into a release-note draft.',
      interval: 'weekly',
      schedule_day: 1,
      schedule_hour: 10,
    },
  },
  {
    title: 'Repo audit',
    description: 'Audit open PRs and identify blockers or risky changes.',
    values: {
      name: 'Repo audit',
      prompt: 'Audit open PRs and identify blockers or risky changes.',
      interval: 'manual',
    },
  },
  {
    title: 'Telemetry review',
    description: 'Review a PR for user-facing changes and suggest required telemetry events and properties.',
    values: {
      name: 'Telemetry review',
      prompt:
        'Review the current PR diff for user-facing product changes. Identify whether telemetry is required for new or changed feature usage, feature states, settings enablement, staff/non-staff analysis, unique-user analysis, and user-visible failure states. If telemetry is needed, draft concrete event names, safe low-cardinality properties, restricted properties for sensitive diagnostics, and the frontend or backend owner for each event. If telemetry is not needed, explain why.',
      interval: 'manual',
    },
  },
  {
    title: 'Performance improvements',
    description: 'Identify 10 performance improvements, then open a PR for the highest-impact, lowest-effort one.',
    values: {
      name: 'Performance improvements',
      prompt: 'Identify 10 performance improvements, then open a PR for the highest-impact, lowest-effort one.',
      interval: 'weekly',
      schedule_day: 3,
      schedule_hour: 9,
    },
  },
  {
    title: 'Accessibility audit',
    description: 'Review PRs merged yesterday and summarize any accessibility issues.',
    values: {
      name: 'Accessibility audit',
      prompt: 'Review PRs merged yesterday and summarize any accessibility issues.',
      interval: 'daily',
      schedule_hour: 8,
    },
  },
  {
    title: 'Cost tips',
    description: 'Get personalized tips to reduce token usage and cost.',
    values: {
      name: 'Cost tips',
      prompt: '/chronicle cost-tips',
      interval: 'weekly',
      schedule_day: 1,
      schedule_hour: 9,
    },
  },
];

const TRIGGER_LABELS: Record<WorkflowPreset['interval'], string> = {
  manual: 'Manual',
  hourly: 'Hourly',
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  cron: 'CRON',
};

export function TemplatesContent() {
  const [preset, setPreset] = useState<WorkflowPreset | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <div className="contents">
      <header
        className="flex h-11 shrink-0 items-center gap-1 border-b border-muted px-3 text-body-ui"
        data-tauri-drag-region=""
      >
        <Link
          to="/workflows"
          className="shrink-0 text-muted hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
        >
          Automations
        </Link>
        <span aria-hidden="true" className="shrink-0 text-muted">
          /
        </span>
        <span aria-current="page" className="min-w-0 truncate font-medium text-default">
          Templates
        </span>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="mx-auto w-full max-w-4xl p-6">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {BUILTIN_AUTOMATION_TEMPLATES.map((template) => (
              <button
                key={template.title}
                type="button"
                data-testid="gallery-card"
                onClick={() => {
                  setPreset(template.values);
                  setDialogOpen(true);
                }}
                className="border-overlay border-overlay-default relative flex w-full min-w-0 flex-col gap-0.5 rounded-large bg-default p-3 text-left transition-colors duration-100 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-default"
              >
                <div className="flex w-full items-start gap-2">
                  <span className="min-w-0 flex-1 truncate text-body-ui font-medium text-default">{template.title}</span>
                  <span className="shrink-0 text-body-small text-muted">{TRIGGER_LABELS[template.values.interval]}</span>
                </div>
                <div className="flex-1 text-body-ui text-muted">
                  <p className="line-clamp-2 break-words">{template.description}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
      <WorkflowDialog
        open={dialogOpen}
        preset={preset}
        onClose={() => {
          setDialogOpen(false);
          setPreset(null);
        }}
      />
    </div>
  );
}

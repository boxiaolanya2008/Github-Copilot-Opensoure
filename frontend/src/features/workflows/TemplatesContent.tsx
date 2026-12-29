import { useMemo, useState } from 'react';
import { AUTOMATION_TEMPLATES, type AutomationTemplate } from '@shared/domain/workflows';
import { cx } from '@/lib/utils';
import { WorkflowDialog, type WorkflowDialogDraft } from './WorkflowDialog';
import { useWorkflowDomain } from './workflowStore';

interface SkillEntry {
  id: string;
  name: string;
  description: string;
  scope: 'repository' | 'personal';
  repository?: string;
}

const SKILLS: SkillEntry[] = [
  {
    id: 'skill_issue_triage',
    name: 'Issue triage',
    description: 'Review the latest GitHub issues and propose priorities and owners.',
    scope: 'repository',
    repository: 'octocat/github-app',
  },
  {
    id: 'skill_changelog',
    name: 'Changelog draft',
    description: 'Summarize key merged PRs this week into a release-note draft.',
    scope: 'repository',
    repository: 'octocat/github-app',
  },
  {
    id: 'skill_repo_audit',
    name: 'Repo audit',
    description: 'Audit open PRs and identify blockers or risky changes.',
    scope: 'personal',
  },
];

type ScopeFilter = 'all' | 'repository' | 'personal';

function templateDraft(template: AutomationTemplate): WorkflowDialogDraft {
  return {
    name: template.values.name,
    prompt: template.values.prompt,
    description: template.description,
    interval: template.values.interval,
    schedule_day: template.values.schedule_day,
    schedule_hour: template.values.schedule_hour,
    repository: { owner: 'octocat', name: 'github-app' },
  };
}

export function TemplatesContent() {
  const workflows = useWorkflowDomain((s) => s.workflows);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<ScopeFilter>('all');
  const [repositoryFilter, setRepositoryFilter] = useState('all');
  const [showAllSkills, setShowAllSkills] = useState(false);
  const [dialog, setDialog] = useState<{ open: boolean; initial?: WorkflowDialogDraft }>({ open: false });

  const repositories = useMemo(() => {
    const set = new Set<string>();
    for (const skill of SKILLS) if (skill.repository) set.add(skill.repository);
    for (const workflow of workflows) if (workflow.repository) set.add(`${workflow.repository.owner}/${workflow.repository.name}`);
    return [...set];
  }, [workflows]);

  const filteredSkills = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SKILLS.filter((skill) => {
      if (scope !== 'all' && skill.scope !== scope) return false;
      if (repositoryFilter !== 'all' && skill.repository !== repositoryFilter) return false;
      if (!q) return true;
      return [skill.name, skill.description, skill.repository ?? ''].some((value) => value.toLowerCase().includes(q));
    });
  }, [query, scope, repositoryFilter]);

  const filteredTemplates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return AUTOMATION_TEMPLATES.filter((template) => {
      if (!q) return true;
      return [template.title, template.description].some((value) => value.toLowerCase().includes(q));
    });
  }, [query]);

  const visibleSkills = showAllSkills ? filteredSkills : filteredSkills.slice(0, 3);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-muted px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <h1 className="text-title-medium font-semibold text-default">Templates</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="rounded-medium bg-button-primary-rest px-3 py-1.5 text-body-ui font-medium text-default"
            onClick={() => setDialog({ open: true })}
          >
            New automation
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            aria-label="Search templates"
            placeholder="Search templates"
            className="w-48 max-w-full rounded-medium border border-default bg-default px-3 py-1.5 text-body-ui text-default"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <label className="flex items-center gap-2 text-body-small text-muted">
            <span>Repository</span>
            <select
              className="w-48 max-w-full rounded-medium border border-default bg-default px-2 py-1.5 text-body-ui text-default"
              value={repositoryFilter}
              onChange={(event) => setRepositoryFilter(event.target.value)}
            >
              <option value="all">All repositories</option>
              {repositories.map((repo) => (
                <option key={repo} value={repo}>
                  {repo}
                </option>
              ))}
            </select>
          </label>
        </div>

        <section className="flex min-w-0 flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-body-ui font-semibold text-default">Your skills</h2>
            <span className="text-body-small text-muted">Turn an existing agent skill into an automation.</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { value: 'all', label: 'Skills' },
                { value: 'repository', label: 'Repository' },
                { value: 'personal', label: 'Personal skills' },
              ] as Array<{ value: ScopeFilter; label: string }>
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                className={cx(
                  'rounded-medium border border-default px-3 py-1 text-body-small',
                  scope === option.value ? 'bg-control-transparent-selected text-default' : 'text-muted hover:bg-muted',
                )}
                onClick={() => setScope(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
          {filteredSkills.length === 0 ? (
            <p className="text-body-small text-muted">No skills match the current filters</p>
          ) : (
            <ul className="flex min-w-0 flex-col gap-2">
              {visibleSkills.map((skill) => (
                <li key={skill.id} className="flex min-w-0 items-center justify-between gap-3 rounded-medium border border-muted px-3 py-2">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="min-w-0 break-words font-medium text-default">{skill.name}</span>
                    <span className="line-clamp-2 break-words text-body-small text-muted">{skill.description}</span>
                    <span className="text-caption text-muted">{skill.repository ?? 'Personal skills'}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      className="relative rounded-medium border border-default px-3 py-1 text-body-small text-default after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] hover:bg-muted"
                      onClick={() =>
                        setDialog({
                          open: true,
                          initial: {
                            name: skill.name,
                            prompt: skill.description,
                            interval: 'manual',
                            repository: skill.repository ? (() => {
                              const [owner, name] = (skill.repository as string).split('/');
                              return { owner, name };
                            })() : { owner: 'octocat', name: 'github-app' },
                          },
                        })
                      }
                    >
                      View skill
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {filteredSkills.length > 3 ? (
            <button type="button" className="w-fit rounded-medium px-2 py-1 text-body-small text-default hover:bg-muted" onClick={() => setShowAllSkills((value) => !value)}>
              {showAllSkills ? 'Show less' : `Show all skills (${filteredSkills.length})`}
            </button>
          ) : null}
        </section>

        <section className="flex min-w-0 flex-col gap-2">
          <h2 className="text-body-ui font-semibold text-default">Automations</h2>
          {filteredTemplates.length === 0 ? (
            <p className="text-body-small text-muted">No automations found</p>
          ) : (
            <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {filteredTemplates.map((template) => (
                <li key={template.title} className="flex min-w-0 flex-col gap-1 rounded-medium border border-muted p-3">
                  <span className="min-w-0 break-words font-medium text-default">{template.title}</span>
                  <span className="line-clamp-2 break-words text-body-small text-muted">{template.description}</span>
                  <div className="mt-1 flex items-center gap-2">
                    <button
                      type="button"
                      className="rounded-medium border border-default px-3 py-1 text-body-small text-default hover:bg-muted"
                      onClick={() => setDialog({ open: true, initial: templateDraft(template) })}
                    >
                      Details
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <WorkflowDialog open={dialog.open} initial={dialog.initial} onClose={() => setDialog({ open: false })} />
    </div>
  );
}

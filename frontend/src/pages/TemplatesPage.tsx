import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Banner, Button, EmptyState, ErrorState, Input, PageHeader, Select, Spinner } from '@/components/ui';
import type { WorkflowTemplate, WorkflowTemplateCategory } from '@shared/domain/workflows';
import { createWorkflow, describeError, listTemplates } from '@/features/workflows/api';
import { useRpc } from '@/features/workflows/useRpc';
import { TriggerBadge } from '@/features/workflows/components/WorkflowBadges';
import '@/features/workflows/workflows.css';

type CategoryFilter = 'all' | WorkflowTemplateCategory;
type KindFilter = 'all' | 'template' | 'skill';

const CATEGORIES: CategoryFilter[] = ['all', 'Scheduled', 'Repository events', 'Manual', 'Code review', 'Documentation', 'Maintenance'];

function TemplateCard({
  template,
  busy,
  onUse,
}: {
  template: WorkflowTemplate;
  busy: boolean;
  onUse: (template: WorkflowTemplate) => void;
}) {
  return (
    <article className="wf-template-card">
      <div className="wf-template-head">
        <h3 className="wf-template-name">{template.name}</h3>
        <Badge tone={template.kind === 'skill' ? 'purple' : 'neutral'}>
          {template.kind === 'skill' ? 'Skill' : template.category}
        </Badge>
      </div>
      <p className="wf-template-desc">{template.description}</p>
      <div className="wf-badges">
        <TriggerBadge trigger={template.trigger} />
        <Badge tone="neutral">
          {template.steps.length} {template.steps.length === 1 ? 'step' : 'steps'}
        </Badge>
      </div>
      {template.kind === 'skill' && template.repository ? (
        <span className="wf-mono wf-muted">
          {template.repository} · {template.skillPath ?? 'SKILL.md'}
        </span>
      ) : null}
      <div className="wf-template-tags">
        {template.tags.map((tag) => (
          <span key={tag} className="wf-tag">
            #{tag}
          </span>
        ))}
      </div>
      <div className="wf-template-foot">
        <span className="wf-changes-count">{template.usageCount} uses</span>
        <Button variant="primary" size="sm" loading={busy} onClick={() => onUse(template)}>
          Use template
        </Button>
      </div>
    </article>
  );
}

export default function TemplatesPage() {
  const navigate = useNavigate();
  const state = useRpc(() => listTemplates(), []);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [kind, setKind] = useState<KindFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const templates = useMemo(() => state.data ?? [], [state.data]);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return templates.filter((template) => {
      if (kind !== 'all' && template.kind !== kind) return false;
      if (category !== 'all' && template.category !== category) return false;
      if (!needle) return true;
      return (
        template.name.toLowerCase().includes(needle) ||
        template.description.toLowerCase().includes(needle) ||
        template.tags.some((tag) => tag.toLowerCase().includes(needle)) ||
        (template.repository ?? '').toLowerCase().includes(needle) ||
        (template.skillPath ?? '').toLowerCase().includes(needle)
      );
    });
  }, [templates, kind, category, query]);
  const visibleTemplates = filtered.filter((template) => template.kind === 'template');
  const visibleSkills = filtered.filter((template) => template.kind === 'skill');

  const clearFilters = () => {
    setQuery('');
    setCategory('all');
    setKind('all');
  };

  const handleUse = async (template: WorkflowTemplate) => {
    setBusyId(template.id);
    setActionError(null);
    try {
      const workflow = await createWorkflow({
        name: template.name,
        description: template.description,
        trigger: template.trigger,
        steps: template.steps,
      });
      navigate(`/workflows/${workflow.id}`);
    } catch (error) {
      setActionError(describeError(error));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="page wf-page">
      <PageHeader
        title="Templates"
        description="Turn an existing agent skill into an automation, or start from a proven workflow template."
        actions={
          <Button onClick={state.reload} disabled={state.loading}>
            {state.loading ? 'Refreshing…' : 'Refresh'}
          </Button>
        }
      />

      {actionError ? (
        <Banner tone="danger" title="Couldn't create automation from template" dismissible onDismiss={() => setActionError(null)}>
          {actionError}
        </Banner>
      ) : null}

      <div className="wf-toolbar">
        <Input
          className="wf-search"
          aria-label="Search templates"
          placeholder="Search templates and skills…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Select
          className="wf-toolbar-select"
          aria-label="Filter by source"
          value={kind}
          onChange={(event) => setKind(event.target.value as KindFilter)}
          options={[
            { value: 'all', label: 'All sources' },
            { value: 'template', label: 'Templates' },
            { value: 'skill', label: 'Your skills' },
          ]}
        />
      </div>
      <div className="wf-chip-row" role="group" aria-label="Filter by category">
        {CATEGORIES.map((item) => (
          <button
            key={item}
            type="button"
            className={`wf-chip${category === item ? ' is-active' : ''}`}
            aria-pressed={category === item}
            onClick={() => setCategory(item)}
          >
            {item === 'all' ? 'All categories' : item}
          </button>
        ))}
      </div>

      {state.loading && !state.data ? (
        <div className="wf-card">
          <div className="wf-loading">
            <Spinner size="sm" /> Loading templates…
          </div>
        </div>
      ) : state.error ? (
        <ErrorState title="Couldn't load templates" description={state.error} onRetry={state.reload} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={query.trim() ? `No skills match "${query.trim()}"` : 'No templates match your filters.'}
          description="Try a different search or adjust your filters."
          action={<Button onClick={clearFilters}>Clear filters</Button>}
        />
      ) : (
        <div className="wf-templates-sections">
          {visibleTemplates.length > 0 ? (
            <section aria-label="Templates">
              <div className="wf-section-head">
                <h2>Templates</h2>
                <p>Start from a ready-made automation and customize its steps for your repository.</p>
              </div>
              <div className="wf-grid">
                {visibleTemplates.map((template) => (
                  <TemplateCard key={template.id} template={template} busy={busyId === template.id} onUse={(item) => void handleUse(item)} />
                ))}
              </div>
            </section>
          ) : null}
          {visibleSkills.length > 0 ? (
            <section aria-label="Your skills">
              <div className="wf-section-head">
                <h2>Your skills</h2>
                <p>Turn an existing agent skill into an automation.</p>
              </div>
              <div className="wf-grid">
                {visibleSkills.map((template) => (
                  <TemplateCard key={template.id} template={template} busy={busyId === template.id} onUse={(item) => void handleUse(item)} />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}

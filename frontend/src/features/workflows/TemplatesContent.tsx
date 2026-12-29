import { useEffect, useMemo, useState } from 'react';
import type { ProjectTemplate } from '@shared/domain/workflows';
import { getProjectTemplates } from './workflowApi';
import { WorkflowDialog } from './WorkflowDialog';

export function TemplatesContent() {
  const [templates, setTemplates] = useState<ProjectTemplate[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const load = () => {
    setLoading(true);
    setError(null);
    getProjectTemplates()
      .then((result) => setTemplates(result))
      .catch((err) => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter((template) => [template.name, template.description].some((value) => value.toLowerCase().includes(q)));
  }, [templates, query]);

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
            onClick={() => setDialogOpen(true)}
          >
            New automation
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            aria-label="Search templates"
            placeholder="Search templates"
            className="w-48 max-w-full rounded-medium border border-default bg-default px-3 py-1.5 text-body-ui text-default"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>

        {loading ? (
          <p className="text-body-ui text-muted">Loading templates…</p>
        ) : error ? (
          <div className="flex items-center justify-between gap-3 rounded-medium border border-muted p-4">
            <span className="min-w-0 break-words text-body-small text-danger">{error}</span>
            <button type="button" className="rounded-medium border border-default px-3 py-1.5 text-body-ui text-default" onClick={load}>
              Try again
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex min-h-32 flex-col items-center justify-center gap-2 text-center">
            <span className="font-medium text-default">No templates yet.</span>
            <span className="text-body-small text-muted">Templates you save locally appear here. Create an automation to get started.</span>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {filtered.map((template) => (
              <li key={template.id} className="flex min-w-0 flex-col gap-1 rounded-medium border border-muted p-3">
                <span className="min-w-0 break-words font-medium text-default">{template.name}</span>
                <span className="line-clamp-2 break-words text-body-small text-muted">{template.description}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <WorkflowDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Badge, Button, Field, Input, Select, Textarea } from '@/components/ui';
import {
  FACTORY_AUTONOMY_DESCRIPTIONS,
  FACTORY_AUTONOMY_LABELS,
  FACTORY_AUTONOMY_LEVELS,
  type FactoryAutonomyLevel,
  type FactoryDraft,
} from '@shared/domain/workflows';
import { formatTimestamp } from '@/features/workflows/format';

export interface DraftEditorProps {
  draft: FactoryDraft;
  busy: boolean;
  error: string | null;
  onBack: () => void;
  onSubmit: (patch: { draftTitle: string; draftPrompt: string; autonomy: FactoryAutonomyLevel }, activate: boolean) => void;
}

export function DraftEditor({ draft, busy, error, onBack, onSubmit }: DraftEditorProps) {
  const [title, setTitle] = useState(draft.title);
  const [prompt, setPrompt] = useState(draft.prompt);
  const [autonomy, setAutonomy] = useState<FactoryAutonomyLevel>(draft.autonomy);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setTitle(draft.title);
    setPrompt(draft.prompt);
    setAutonomy(draft.autonomy);
    setLocalError(null);
  }, [draft.id, draft.updatedAt]);

  const submit = (activate: boolean) => {
    const trimmed = title.trim();
    if (!trimmed) {
      setLocalError('Draft title is required.');
      return;
    }
    setLocalError(null);
    onSubmit({ draftTitle: trimmed, draftPrompt: prompt, autonomy }, activate);
  };

  const message = localError ?? error;

  return (
    <div className="sf-card">
      <div className="sf-card-head">
        <div>
          <span className="sf-meta">
            <Badge tone="warning">Draft</Badge>
            <span>Updated {formatTimestamp(draft.updatedAt)}</span>
          </span>
          <h2 className="sf-card-title">{draft.title}</h2>
          <p className="sf-muted">{draft.repository}</p>
        </div>
        <Button variant="ghost" size="sm" onClick={onBack} disabled={busy}>
          ← Back to factories
        </Button>
      </div>

      {message ? (
        <p className="sf-inline-error" role="alert">
          {message}
        </p>
      ) : null}

      <div className="sf-form">
        <Field label="Draft title" htmlFor="sf-draft-title" required>
          <Input
            id="sf-draft-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            invalid={Boolean(localError) && !title.trim()}
            disabled={busy}
          />
        </Field>
        <Field label="Prompt" htmlFor="sf-draft-prompt" hint="The draft prompt the factory uses when it starts working.">
          <Textarea
            id="sf-draft-prompt"
            rows={4}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="Describe what the factory should build or refresh."
            disabled={busy}
          />
        </Field>
        <Field label="Autonomy" htmlFor="sf-draft-autonomy" hint={FACTORY_AUTONOMY_DESCRIPTIONS[autonomy]}>
          <Select
            id="sf-draft-autonomy"
            value={autonomy}
            disabled={busy}
            onChange={(event) => setAutonomy(event.target.value as FactoryAutonomyLevel)}
            options={FACTORY_AUTONOMY_LEVELS.map((level) => ({ value: level, label: FACTORY_AUTONOMY_LABELS[level] }))}
          />
        </Field>
        <div className="sf-form-actions">
          <Button onClick={() => submit(false)} disabled={busy}>
            Save draft
          </Button>
          <Button variant="primary" loading={busy} onClick={() => submit(true)}>
            Start factory
          </Button>
        </div>
      </div>
    </div>
  );
}

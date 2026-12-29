import { useMemo, useState } from 'react';
import { cx } from '@/lib/utils';

type InstructionMode = 'diff' | 'instructions' | 'full';

interface FactoryPromptComparisonProps {
  current?: string;
  proposed?: string;
  expanded?: boolean;
}

interface DiffPart {
  kind: 'same' | 'added' | 'removed';
  text: string;
}

function buildDiff(current: string, proposed: string): DiffPart[] {
  const currentWords = current.split(/(\s+)/);
  const proposedWords = proposed.split(/(\s+)/);
  const parts: DiffPart[] = [];
  const max = Math.max(currentWords.length, proposedWords.length);
  for (let i = 0; i < max; i += 1) {
    const a = currentWords[i] ?? '';
    const b = proposedWords[i] ?? '';
    if (a === b) {
      if (a) parts.push({ kind: 'same', text: a });
    } else {
      if (a) parts.push({ kind: 'removed', text: a });
      if (b) parts.push({ kind: 'added', text: b });
    }
  }
  return parts;
}

export function FactoryPromptComparison({ current, proposed, expanded = false }: FactoryPromptComparisonProps) {
  const [mode, setMode] = useState<InstructionMode>('diff');
  const [isExpanded, setIsExpanded] = useState(expanded);
  const diff = useMemo(() => buildDiff(current ?? '', proposed ?? ''), [current, proposed]);
  const hasChange = (current ?? '') !== (proposed ?? '');
  const hasCurrent = Boolean(current && current.trim());
  const hasProposed = Boolean(proposed && proposed.trim());

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-body-small font-medium text-muted">Instructions</span>
        <div role="tablist" aria-label="Instruction view" className="flex items-center gap-1">
          {(
            [
              { id: 'diff', label: 'Diff' },
              { id: 'instructions', label: 'Instructions' },
              { id: 'full', label: 'Full instructions' },
            ] as Array<{ id: InstructionMode; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={mode === tab.id}
              className={cx(
                'rounded-medium px-2 py-1 text-body-small',
                mode === tab.id ? 'bg-control-transparent-selected text-default' : 'text-muted hover:bg-muted',
              )}
              onClick={() => setMode(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {!hasProposed && !hasCurrent ? (
        <div className="rounded-medium border border-muted p-3 text-body-small text-muted">
          Instructions for this record are unavailable. Select another revision.
        </div>
      ) : mode === 'diff' ? (
        !hasCurrent ? (
          <div className="rounded-medium border border-muted p-3 text-body-small text-muted">
            No previous instructions available for comparison. Choose Instructions to read this version.
          </div>
        ) : !hasChange ? (
          <div className="rounded-medium border border-muted p-3 text-body-small text-muted">
            No instruction changes. Other automation settings may have changed.
          </div>
        ) : (
          <p className={cx('whitespace-pre-wrap break-words rounded-medium border border-muted p-3 text-body-ui text-default', !isExpanded && 'line-clamp-4')}>
            {diff.map((part, index) => (
              <span
                key={index}
                className={cx(
                  part.kind === 'added' && 'bg-success-muted text-success',
                  part.kind === 'removed' && 'bg-danger-muted text-danger line-through',
                )}
              >
                {part.text}
              </span>
            ))}
          </p>
        )
      ) : mode === 'instructions' ? (
        !hasProposed ? (
          <p className="rounded-medium border border-muted p-3 text-body-small text-muted">No instructions.</p>
        ) : (
          <p className={cx('whitespace-pre-wrap break-words rounded-medium border border-muted p-3 text-body-ui text-muted', !isExpanded && 'line-clamp-4')}>
            {proposed}
          </p>
        )
      ) : (
        <div className="flex min-w-0 flex-col gap-2">
          {hasCurrent ? (
            <div className="flex min-w-0 flex-col gap-1 rounded-medium border border-muted p-3">
              <span className="text-caption text-muted">Current</span>
              <p className="whitespace-pre-wrap break-words text-body-ui text-default">{current}</p>
            </div>
          ) : (
            <p className="text-body-small text-muted">No previous instructions available for comparison. Choose Full instructions to read this revision.</p>
          )}
          {hasProposed ? (
            <div className="flex min-w-0 flex-col gap-1 rounded-medium border border-muted p-3">
              <span className="text-caption text-muted">Proposed</span>
              <p className="whitespace-pre-wrap break-words text-body-ui text-default">{proposed}</p>
            </div>
          ) : null}
        </div>
      )}

      <button
        type="button"
        className="w-fit rounded-medium px-2 py-1 text-body-small text-default hover:bg-muted"
        onClick={() => setIsExpanded((value) => !value)}
      >
        {isExpanded ? 'Show less' : 'Expand instructions'}
      </button>
    </div>
  );
}

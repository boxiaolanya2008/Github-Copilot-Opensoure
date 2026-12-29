import { useId, useMemo, useState } from 'react';
import { cx } from '@/lib/utils';

export type VoiceInspectorOutcome = 'acted' | 'waiting' | 'missed' | 'dropped';

export interface VoiceInspectorPartial {
  atMs: number;
  text: string;
}

export interface VoiceInspectorEntry {
  id: string;
  transcript: string;
  mode: string;
  endedBy: string;
  startedAt: number;
  durationMs: number;
  waitMs: number;
  outcome: VoiceInspectorOutcome;
  partials?: VoiceInspectorPartial[];
  model?: string;
  detail?: string;
}

export interface VoiceInspectorPanelProps {
  entries?: VoiceInspectorEntry[];
  onClose?: () => void;
  className?: string;
}

const OUTCOME_LABEL: Record<VoiceInspectorOutcome, string> = {
  acted: 'Acted',
  waiting: 'Waiting',
  missed: 'Missed',
  dropped: 'Dropped',
};

const OUTCOME_CLASS: Record<VoiceInspectorOutcome, string> = {
  acted: 'text-success',
  waiting: 'text-attention',
  missed: 'text-danger',
  dropped: 'text-muted',
};

function formatInspectorNumber(value: number): string {
  return Number.isFinite(value) ? `${Math.round(value)} ms` : '';
}

function formatInspectorClock(value: number): string {
  return Number.isFinite(value) ? new Date(value).toLocaleString() : '';
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-caption font-medium text-muted">{label}</dt>
      <dd className="text-body-small text-default break-words">{children}</dd>
    </div>
  );
}

export function VoiceInspectorPanel({ entries: entriesProp, onClose, className }: VoiceInspectorPanelProps) {
  const titleId = useId();
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(entriesProp?.[0]?.id ?? null);

  const entries = useMemo(
    () => (entriesProp ?? []).filter((entry) => !dismissed.includes(entry.id)),
    [entriesProp, dismissed],
  );
  const selected = entries.find((entry) => entry.id === selectedId) ?? entries[0] ?? null;

  const clearEntries = () => {
    setDismissed((current) => [...current, ...entries.map((entry) => entry.id)]);
    setSelectedId(null);
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return;
    }
  };

  const summaries = () =>
    entries
      .map(
        (entry) =>
          `${entry.id}, ${entry.transcript || '(no words)'}, ${OUTCOME_LABEL[entry.outcome]}, ${entry.mode}, ended by ${entry.endedBy}, ${formatInspectorNumber(entry.durationMs)}, waited ${formatInspectorNumber(entry.waitMs)}`,
      )
      .join('\n');

  return (
    <section
      aria-labelledby={titleId}
      data-testid="voice-inspector"
      className={cx(
        '@container fixed z-overlay flex flex-col overflow-hidden rounded-large border border-default surface-floating text-default shadow-floating-large',
        className,
      )}
      style={{ position: 'fixed', top: 48, right: 48, width: 864, height: 480 }}
    >
      <header
        className="flex cursor-grab flex-wrap items-center gap-2 border-b border-muted py-1.5 pr-1.5 pl-1.5 active:cursor-grabbing"
        data-testid="voice-inspector-header"
      >
        <h2 id={titleId} className="text-body-ui font-semibold">
          Voice inspector
        </h2>
        <span className="text-body-small text-muted tabular-nums">{entries.length} of 50</span>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
          {entries.length > 0 ? (
            <>
              <button
                type="button"
                className="inline-flex items-center rounded-small px-2 py-1 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                onClick={() => void copyText(summaries())}
              >
                Copy all summaries
              </button>
              <button
                type="button"
                className="inline-flex items-center rounded-small px-2 py-1 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                onClick={() => void copyText(JSON.stringify(entries, null, 2))}
              >
                Copy all records
              </button>
              <button
                type="button"
                className="inline-flex items-center rounded-small px-2 py-1 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
                onClick={clearEntries}
              >
                Clear
              </button>
            </>
          ) : null}
          <button
            type="button"
            aria-label="Reset voice inspector position"
            className="inline-flex items-center rounded-small px-2 py-1 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
            onClick={() => undefined}
          >
            Reset
          </button>
          <button
            type="button"
            aria-label="Close voice inspector"
            className="inline-flex items-center rounded-small px-2 py-1 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
            onClick={onClose}
          >
            Close
          </button>
        </div>
      </header>

      {selected ? (
        <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,9rem)_minmax(0,1fr)] @3xl:grid-cols-[16rem_minmax(0,1fr)] @3xl:grid-rows-1">
          <ul
            aria-label="Voice commands, newest first"
            className="min-h-0 overflow-y-auto border-b border-muted p-1 @3xl:border-r @3xl:border-b-0"
          >
            {entries.map((entry) => {
              const current = entry.id === selected.id;
              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    data-testid="voice-inspector-command"
                    aria-current={current ? 'true' : undefined}
                    aria-label={`${entry.transcript || '(no words)'}, ${OUTCOME_LABEL[entry.outcome]}, ${entry.model ? 'Model' : 'Code'}, ${formatInspectorNumber(entry.durationMs)}`}
                    className={cx(
                      'flex w-full cursor-pointer flex-col gap-0.5 rounded-medium px-2 py-1.5 text-left outline-none hover:bg-muted',
                      current && 'bg-muted',
                      'focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default',
                    )}
                    onClick={() => setSelectedId(entry.id)}
                  >
                    <span className="truncate text-body-ui font-medium">{entry.transcript || '(no words)'}</span>
                    <span className="flex items-center gap-1.5 text-body-small text-muted">
                      <span className={cx('shrink-0', OUTCOME_CLASS[entry.outcome])}>•</span>
                      <span className="truncate">{OUTCOME_LABEL[entry.outcome]}</span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.model ? 'Model' : 'Code'}</span>
                      <span className="ml-auto shrink-0 tabular-nums">{formatInspectorNumber(entry.durationMs)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="flex min-h-0 flex-col gap-3 overflow-y-auto p-3">
            <h3 className="truncate text-body-medium font-semibold" data-selectable="true">
              {JSON.stringify(selected.transcript || '(no words)')}
            </h3>
            <dl className="grid grid-cols-2 gap-3">
              <DetailRow label="Heard">{JSON.stringify(selected.transcript)}</DetailRow>
              <DetailRow label="Mode">{selected.mode}</DetailRow>
              <DetailRow label="Ended by">{selected.endedBy}</DetailRow>
              <DetailRow label="Waited">{formatInspectorNumber(selected.waitMs)}</DetailRow>
              <DetailRow label="Duration">{formatInspectorNumber(selected.durationMs)}</DetailRow>
              <DetailRow label="Started">{formatInspectorClock(selected.startedAt)}</DetailRow>
              <DetailRow label="Result">{selected.detail ?? OUTCOME_LABEL[selected.outcome]}</DetailRow>
              {selected.model ? <DetailRow label="Model">{selected.model}</DetailRow> : null}
              <DetailRow label="Rule">{selected.model ? 'Model' : 'Code'}</DetailRow>
            </dl>
            {selected.partials && selected.partials.length > 0 ? (
              <table className="w-full text-left text-body-small">
                <caption className="pb-1 text-caption font-medium text-muted">
                  {selected.partials.length === 1 ? '1 partial' : `${selected.partials.length} partials`}
                </caption>
                <thead>
                  <tr className="text-caption text-muted">
                    <th scope="col" className="py-1 pr-2 font-medium">
                      At
                    </th>
                    <th scope="col" className="py-1 font-medium">
                      Text
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {selected.partials.map((partial, index) => (
                    <tr key={`${partial.atMs}-${index}`} className="border-t border-muted">
                      <td className="py-1 pr-2 tabular-nums">{formatInspectorNumber(partial.atMs)}</td>
                      <td className="py-1 break-words">{partial.text}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-1 p-6 text-center">
          <p className="text-body-ui font-semibold">No voice commands yet</p>
          <p className="max-w-80 text-body-small text-muted">
            Say a command with the voice key. Each one shows here with why it did what it did.
          </p>
        </div>
      )}
    </section>
  );
}

export default VoiceInspectorPanel;

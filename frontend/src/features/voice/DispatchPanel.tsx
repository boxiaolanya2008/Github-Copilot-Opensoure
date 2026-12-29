import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  DISPATCH_EXAMPLES,
  DISPATCH_NO_MATCH_REASON,
  VOICE_MAX_DISPATCH_BYTES,
  matchDispatchCommand,
  type DispatchRecord,
  type DispatchRunStatus,
} from '@shared/domain/voice';
import { cx, timeAgo } from '@/lib/utils';
import {
  clearDispatchRecords,
  confirmDispatchRecord,
  denyDispatchRecord,
  dismissDispatchError,
  initVoiceStore,
  submitDispatchCommand,
  useVoiceStore,
} from '@/stores/voiceStore';
import { VoiceControlPanel } from './VoiceControlPanel';

export interface DispatchPanelProps {
  className?: string;
}

const RUN_STATUS_LABELS: Record<DispatchRunStatus, string> = {
  applied: 'Applied',
  'pending-confirmation': 'Waiting for confirmation',
  denied: 'Denied',
  unmatched: 'No match',
};

const RUN_STATUS_TONE: Record<DispatchRunStatus, string> = {
  applied: 'ui-badge--success',
  'pending-confirmation': 'ui-badge--warning',
  denied: 'ui-badge--danger',
  unmatched: '',
};

type DispatchFilter = 'all' | 'pending-confirmation' | 'applied' | 'unmatched';

const FILTERS: { value: DispatchFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pending-confirmation', label: 'Pending' },
  { value: 'applied', label: 'Applied' },
  { value: 'unmatched', label: 'No match' },
];

function DispatchRecordRow({ record }: { record: DispatchRecord }) {
  const pending = record.status === 'pending-confirmation';
  return (
    <li className={cx('dispatch-record', `dispatch-record--${record.status}`)}>
      <div className="dispatch-record-top">
        <div className="dispatch-record-text">
          <strong>{record.text}</strong>
          <span className="dispatch-record-source muted">{record.source}</span>
        </div>
        <span className={cx('ui-badge', RUN_STATUS_TONE[record.status])}>{RUN_STATUS_LABELS[record.status]}</span>
      </div>

      {record.action ? (
        <div className="dispatch-record-action">
          <span className="dispatch-action-kind">{record.action.kind}</span>
          <span>{record.action.label}</span>
          <span className="muted">— {record.action.detail}</span>
          {record.action.requiresConfirmation && <span className="ui-badge ui-badge--warning">Needs confirmation: {record.action.decision}</span>}
        </div>
      ) : (
        <p className="dispatch-record-reason muted">{record.reason ?? DISPATCH_NO_MATCH_REASON}</p>
      )}

      <div className="dispatch-record-footer">
        <span className="muted">{timeAgo(record.createdAt)}</span>
        {pending && (
          <div className="dispatch-record-actions">
            <button type="button" className="ui-btn ui-btn--sm ui-btn--primary" onClick={() => confirmDispatchRecord(record.id)}>
              Allow once
            </button>
            <button type="button" className="ui-btn ui-btn--sm ui-btn--danger" onClick={() => denyDispatchRecord(record.id)}>
              Deny
            </button>
          </div>
        )}
      </div>
    </li>
  );
}

export function DispatchPanel({ className }: DispatchPanelProps) {
  useEffect(() => {
    initVoiceStore();
  }, []);

  const records = useVoiceStore((s) => s.dispatchRecords);
  const dispatchError = useVoiceStore((s) => s.dispatchError);
  const [input, setInput] = useState('');
  const [filter, setFilter] = useState<DispatchFilter>('all');

  const trimmed = input.trim();
  const byteLength = useMemo(() => new TextEncoder().encode(trimmed).length, [trimmed]);
  const tooLong = byteLength > VOICE_MAX_DISPATCH_BYTES;
  const preview = useMemo(() => (trimmed && !tooLong ? matchDispatchCommand(trimmed) : null), [trimmed, tooLong]);

  const filteredRecords = useMemo(() => {
    if (filter === 'all') return records;
    return records.filter((record) => record.status === filter);
  }, [records, filter]);

  const pendingCount = records.filter((record) => record.status === 'pending-confirmation').length;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!trimmed || tooLong) return;
    const record = submitDispatchCommand(input, 'typed');
    if (record) setInput('');
  };

  const runPhrase = (phrase: string) => {
    submitDispatchCommand(phrase, 'simulated');
  };

  return (
    <section className={cx('dispatch-panel', className)} aria-label="Dispatch">
      <header className="dispatch-header">
        <div>
          <h2 className="dispatch-title">Dispatch</h2>
          <p className="dispatch-subtitle">Speak or type a command. Risky actions wait for your confirmation before they run.</p>
        </div>
        <div className="dispatch-header-meta">
          {pendingCount > 0 && <span className="ui-badge ui-badge--warning">{pendingCount} pending</span>}
          <span className="ui-badge">{records.length} records</span>
          {records.length > 0 && (
            <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={clearDispatchRecords}>
              Clear records
            </button>
          )}
        </div>
      </header>

      <VoiceControlPanel
        compact
        className="dispatch-voice-control"
        onUseTranscript={(text) => submitDispatchCommand(text, 'browser')}
      />

      <form className="dispatch-form" onSubmit={handleSubmit}>
        <label className="ui-field dispatch-input-field">
          <span className="ui-field-label">Dispatch message</span>
          <textarea
            className="ui-textarea dispatch-input"
            rows={2}
            value={input}
            placeholder="Ask Dispatch or say a command, for example: open settings"
            onChange={(event) => setInput(event.target.value)}
            aria-invalid={tooLong || undefined}
            aria-describedby="dispatch-input-hint"
          />
        </label>
        <div className="dispatch-form-footer">
          <span id="dispatch-input-hint" className={cx('dispatch-hint', tooLong && 'dispatch-hint--error')}>
            {tooLong ? `Enter a nonempty Dispatch message of at most 4 KiB. (${byteLength} bytes)` : `${byteLength}/${VOICE_MAX_DISPATCH_BYTES} bytes`}
          </span>
          <button type="submit" className="ui-btn ui-btn--primary" disabled={!trimmed || tooLong}>
            Send to Dispatch
          </button>
        </div>
        {preview && (
          <div className="dispatch-preview" aria-live="polite">
            {preview.matched && preview.action ? (
              <>
                <span className="ui-badge ui-badge--accent">Proposed</span>
                <span>{preview.action.label}</span>
                <span className="muted">— {preview.action.detail}</span>
                {preview.action.requiresConfirmation && <span className="ui-badge ui-badge--warning">Confirmation required</span>}
              </>
            ) : (
              <>
                <span className="ui-badge">No action</span>
                <span className="muted">{preview.reason ?? DISPATCH_NO_MATCH_REASON}</span>
              </>
            )}
          </div>
        )}
      </form>

      {dispatchError && (
        <div className="ui-banner ui-banner--danger dispatch-error" role="alert">
          <span>{dispatchError}</span>
          <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={dismissDispatchError}>
            Dismiss
          </button>
        </div>
      )}

      <div className="dispatch-examples">
        <div className="dispatch-section-title">Try saying</div>
        <div className="dispatch-example-grid">
          {DISPATCH_EXAMPLES.map((example) => (
            <button
              key={example.phrase}
              type="button"
              className="dispatch-example"
              title={example.description}
              onClick={() => runPhrase(example.phrase)}
            >
              <span className="dispatch-example-phrase">“{example.phrase}”</span>
              <span className="dispatch-example-description muted">{example.description}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="dispatch-records">
        <div className="dispatch-records-header">
          <div className="dispatch-section-title">Dispatch history</div>
          <div className="ui-tabs dispatch-filter-tabs" role="tablist" aria-label="Filter Dispatch history">
            {FILTERS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={filter === option.value}
                className={cx('ui-tab', filter === option.value && 'is-active')}
                onClick={() => setFilter(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="ui-empty dispatch-empty">
            <p>No Dispatch commands yet.</p>
            <p className="muted">Say a phrase above, dictate with the microphone, or type a message to send it to Dispatch.</p>
          </div>
        ) : (
          <ul className="dispatch-record-list">
            {filteredRecords.map((record) => (
              <DispatchRecordRow key={record.id} record={record} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export default DispatchPanel;

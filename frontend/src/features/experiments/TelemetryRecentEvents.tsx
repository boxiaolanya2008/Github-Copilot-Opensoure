import { useCallback, useEffect, useState } from 'react';
import type { TelemetryEventRecord, TelemetryProps } from '@shared/domain/flags';
import { onTelemetryEvent, recentTelemetryEvents, track } from '@/lib/telemetry';

const EVENT_LIMIT = 25;

function formatTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleTimeString();
}

function summarizeProps(props: TelemetryProps): string {
  try {
    const text = JSON.stringify(props);
    return text.length > 160 ? `${text.slice(0, 160)}…` : text;
  } catch {
    return '{}';
  }
}

export function TelemetryRecentEvents() {
  const [events, setEvents] = useState<TelemetryEventRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setEvents(await recentTelemetryEvents(EVENT_LIMIT));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    return onTelemetryEvent((record) => {
      setEvents((previous) => [record, ...previous.filter((entry) => entry.id !== record.id)].slice(0, EVENT_LIMIT));
    });
  }, [load]);

  const sendTestEvent = () => {
    track('settings.experiments.test_event', { source: 'experiments_settings', sentAt: new Date().toISOString() });
  };

  return (
    <section className="exp-section" aria-labelledby="exp-telemetry-heading">
      <div className="exp-section-header">
        <div>
          <h3 id="exp-telemetry-heading" className="exp-section-title">Recent telemetry events</h3>
          <p className="exp-section-desc">
            The latest events recorded by the backend, newest first. Sensitive property keys are redacted before storage.
          </p>
        </div>
        <div className="exp-section-actions">
          <button type="button" className="ui-btn ui-btn--sm" onClick={sendTestEvent}>
            Send test event
          </button>
          <button type="button" className="ui-btn ui-btn--sm" disabled={loading} onClick={() => void load()}>
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>

      {error ? <p className="ui-error" role="alert">{error}</p> : null}

      {events.length === 0 && !loading ? (
        <div className="ui-empty">No telemetry events recorded yet.</div>
      ) : (
        <div className="ui-table-wrap">
          <table className="ui-table exp-events-table">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Event</th>
                <th scope="col">Properties</th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id}>
                  <td className="exp-event-time">{formatTime(event.createdAt)}</td>
                  <td><code className="mono exp-event-name">{event.name}</code></td>
                  <td><code className="mono exp-event-props">{summarizeProps(event.props)}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

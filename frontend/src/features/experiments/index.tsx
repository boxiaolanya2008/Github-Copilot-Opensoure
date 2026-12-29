import { useEffect, useMemo, useState } from 'react';
import {
  EXPERIMENT_GROUP_LABELS,
  EXPERIMENT_GROUP_ORDER,
  type ExperimentGroup,
  type FeatureFlagValue,
} from '@shared/domain/flags';
import { usePageViewTelemetry } from '@/lib/telemetry';
import {
  refreshFeatureFlags,
  setExperimentOverride,
  setFeatureFlag,
  useFeatureFlagStore,
} from '@/stores/featureFlagStore';
import { ExperimentRow } from './ExperimentRow';
import { FlagRow } from './FlagRow';
import { TelemetryRecentEvents } from './TelemetryRecentEvents';
import './experiments.css';

export { ExperimentBadge } from './ExperimentBadge';
export { ExperimentRow } from './ExperimentRow';
export { FlagRow } from './FlagRow';
export { TelemetryRecentEvents } from './TelemetryRecentEvents';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function ExperimentsSettings() {
  usePageViewTelemetry('settings_experiments');
  const experiments = useFeatureFlagStore((state) => state.experiments);
  const records = useFeatureFlagStore((state) => state.records);
  const loaded = useFeatureFlagStore((state) => state.loaded);
  const storeError = useFeatureFlagStore((state) => state.error);

  const [pendingExperimentIds, setPendingExperimentIds] = useState<string[]>([]);
  const [experimentErrors, setExperimentErrors] = useState<Record<string, string>>({});
  const [pendingFlagKeys, setPendingFlagKeys] = useState<string[]>([]);
  const [flagErrors, setFlagErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!loaded) void refreshFeatureFlags();
  }, [loaded]);

  const groupedExperiments = useMemo(() => {
    const sections: Array<{ group: ExperimentGroup; items: typeof experiments }> = [];
    for (const group of EXPERIMENT_GROUP_ORDER) {
      const items = experiments.filter((experiment) => experiment.displayed && experiment.group === group);
      if (items.length > 0) sections.push({ group, items });
    }
    return sections;
  }, [experiments]);

  const handleExperimentOverride = async (id: string, value: boolean | null) => {
    setPendingExperimentIds((previous) => [...previous, id]);
    setExperimentErrors((previous) => {
      const next = { ...previous };
      delete next[id];
      return next;
    });
    try {
      await setExperimentOverride(id, value);
    } catch (error) {
      setExperimentErrors((previous) => ({ ...previous, [id]: errorMessage(error) }));
    } finally {
      setPendingExperimentIds((previous) => previous.filter((entry) => entry !== id));
    }
  };

  const handleSaveFlag = async (key: string, value: FeatureFlagValue, rollout: number) => {
    setPendingFlagKeys((previous) => [...previous, key]);
    setFlagErrors((previous) => {
      const next = { ...previous };
      delete next[key];
      return next;
    });
    try {
      await setFeatureFlag(key, value, rollout);
    } catch (error) {
      setFlagErrors((previous) => ({ ...previous, [key]: errorMessage(error) }));
    } finally {
      setPendingFlagKeys((previous) => previous.filter((entry) => entry !== key));
    }
  };

  return (
    <div className="page exp-page">
      <header className="page-header">
        <h1>Experiments &amp; feature flags</h1>
        <p className="page-subtitle">
          Override experiment assignments and feature flags for this device. Changes are saved on the backend and can be
          reset to their defaults at any time.
        </p>
      </header>

      {storeError ? <p className="ui-error" role="alert">{storeError}</p> : null}

      <section className="exp-section" aria-labelledby="exp-experiments-heading">
        <div className="exp-section-header">
          <div>
            <h2 id="exp-experiments-heading" className="exp-section-title">Experiments</h2>
            <p className="exp-section-desc">
              Each experiment shows its audience, default state, and the override applied to this device.
            </p>
          </div>
        </div>
        {groupedExperiments.map((section) => (
          <div key={section.group} className="exp-group">
            <h3 className="exp-group-title">{EXPERIMENT_GROUP_LABELS[section.group]}</h3>
            <ul className="exp-list">
              {section.items.map((experiment) => (
                <ExperimentRow
                  key={experiment.id}
                  experiment={experiment}
                  pending={pendingExperimentIds.includes(experiment.id)}
                  error={experimentErrors[experiment.id] ?? null}
                  onOverride={(id, value) => void handleExperimentOverride(id, value)}
                />
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="exp-section" aria-labelledby="exp-flags-heading">
        <div className="exp-section-header">
          <div>
            <h2 id="exp-flags-heading" className="exp-section-title">Feature flags</h2>
            <p className="exp-section-desc">
              Flags evaluated by the backend for this device. Rollout limits a boolean flag to a stable share of users.
            </p>
          </div>
        </div>
        {records.length === 0 ? (
          <div className="ui-empty">No feature flags defined.</div>
        ) : (
          <ul className="exp-list">
            {records.map((flag) => (
              <FlagRow
                key={flag.key}
                flag={flag}
                pending={pendingFlagKeys.includes(flag.key)}
                error={flagErrors[flag.key] ?? null}
                onSave={(key, value, rollout) => void handleSaveFlag(key, value, rollout)}
              />
            ))}
          </ul>
        )}
      </section>

      <TelemetryRecentEvents />
    </div>
  );
}

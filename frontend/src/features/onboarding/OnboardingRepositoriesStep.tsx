import { useState } from 'react';
import type { Account } from '@shared/domain/accounts';
import { cx } from '@/lib/utils';
import { filterSampleRepositories, sampleRepositoriesByIds } from './sampleRepositories';
import './onboarding.css';

export interface OnboardingRepositoriesStepProps {
  account: Account | null;
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  onContinue: () => void;
  onSkip: () => void;
  onBack: () => void;
}

export function OnboardingRepositoriesStep({
  account,
  selectedIds,
  onChange,
  onContinue,
  onSkip,
  onBack,
}: OnboardingRepositoriesStepProps) {
  const [query, setQuery] = useState('');
  const filtered = filterSampleRepositories(query);
  const selectedSet = new Set(selectedIds);
  const selectedRepositories = sampleRepositoriesByIds(selectedIds);

  function toggleRepository(id: string): void {
    if (selectedSet.has(id)) onChange(selectedIds.filter((entry) => entry !== id));
    else onChange([...selectedIds, id]);
  }

  return (
    <div className="onboarding-panel onboarding-panel--wide">
      <header className="onboarding-panel-header">
        <p className="onboarding-eyebrow">Repositories</p>
        <h2 className="onboarding-panel-title">Select GitHub repositories</h2>
        <p className="onboarding-panel-description">
          Clone new or select already cloned repositories.
          {account ? ` Signed in as @${account.login}.` : ''}
        </p>
      </header>

      <div className="onboarding-repo-search">
        <input
          className="auth-input"
          type="search"
          placeholder="Search GitHub repositories"
          aria-label="Search GitHub repositories"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      <div className="onboarding-repo-layout">
        <div className="onboarding-repo-list" role="group" aria-label="Suggested repositories">
          <div className="onboarding-repo-list-heading">
            <span>Suggested repositories</span>
            <span className="auth-badge">From GitHub</span>
          </div>
          {filtered.length === 0 ? (
            <div className="auth-empty">No repositories match your search.</div>
          ) : (
            filtered.map((repository) => {
              const selected = selectedSet.has(repository.id);
              return (
                <label
                  key={repository.id}
                  className={cx('onboarding-repo-option', selected && 'is-selected')}
                >
                  <input
                    type="checkbox"
                    className="onboarding-repo-checkbox"
                    checked={selected}
                    onChange={() => toggleRepository(repository.id)}
                  />
                  <span className="onboarding-repo-body">
                    <span className="onboarding-repo-name">{repository.fullName}</span>
                    <span className="onboarding-repo-desc">{repository.description}</span>
                    <span className="onboarding-repo-meta">
                      {repository.language} · ★ {repository.stars.toLocaleString()} · {repository.defaultBranch}
                    </span>
                  </span>
                  {selected && <span className="auth-badge auth-badge--active">Selected</span>}
                </label>
              );
            })
          )}
        </div>

        <aside className="onboarding-repo-summary" aria-label="Selected repositories">
          <h3 className="auth-group-title">Selected ({selectedIds.length})</h3>
          {selectedRepositories.length === 0 ? (
            <p className="auth-small auth-muted">Nothing selected yet.</p>
          ) : (
            <ul className="onboarding-summary-list">
              {selectedRepositories.map((repository) => (
                <li key={repository.id}>{repository.fullName}</li>
              ))}
            </ul>
          )}
          <p className="onboarding-note">You can change repository selection later in Settings.</p>
        </aside>
      </div>

      <div className="onboarding-form-actions">
        <button type="button" className="auth-link" onClick={onSkip}>
          Skip for now
        </button>
        <span className="onboarding-form-spacer" />
        <button type="button" className="ui-btn" onClick={onBack}>
          Back
        </button>
        <button type="button" className="ui-btn ui-btn--primary" disabled={selectedIds.length === 0} onClick={onContinue}>
          Continue
        </button>
      </div>
    </div>
  );
}

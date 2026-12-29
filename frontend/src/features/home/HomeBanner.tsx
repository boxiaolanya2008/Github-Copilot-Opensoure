import { useState } from 'react';
import { Link } from 'react-router-dom';

export const HOME_BANNER_DISMISS_KEY = 'copilot-rebuild.home.banner-dismissed';

function readDismissed(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(HOME_BANNER_DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

export function HomeBanner() {
  const [dismissed, setDismissed] = useState(readDismissed);

  if (dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(HOME_BANNER_DISMISS_KEY, '1');
    } catch {
      return;
    }
  };

  return (
    <section className="home-banner" aria-label="Tip">
      <span className="home-banner-mark" aria-hidden="true">
        ✦
      </span>
      <div className="home-banner-content">
        <span className="home-banner-eyebrow">Tip</span>
        <h2 className="home-banner-title">Find anything with global search</h2>
        <p className="home-banner-text">Search sessions, repositories, pull requests, issues, and projects from one place.</p>
      </div>
      <div className="home-banner-actions">
        <Link to="/search" className="home-button home-button--primary home-button--sm">
          Open search
        </Link>
        <button type="button" className="home-icon-button" onClick={dismiss} aria-label="Dismiss tip">
          ×
        </button>
      </div>
    </section>
  );
}

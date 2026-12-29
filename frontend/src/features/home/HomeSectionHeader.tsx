import type { ReactNode } from 'react';

interface HomeSectionHeaderProps {
  label: string;
  description?: string;
  count?: number;
  action?: ReactNode;
  headingId?: string;
}

export function HomeSectionHeader({ label, description, count, action, headingId }: HomeSectionHeaderProps) {
  return (
    <div className="home-section-header">
      <div className="home-section-heading">
        <h2 id={headingId} className="home-section-title">
          {label}
          {typeof count === 'number' && count > 0 ? <span className="home-section-count">{count}</span> : null}
        </h2>
        {description ? <p className="home-section-description">{description}</p> : null}
      </div>
      {action ? <div className="home-section-action">{action}</div> : null}
    </div>
  );
}

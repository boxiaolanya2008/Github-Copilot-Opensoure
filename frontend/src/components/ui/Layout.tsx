import type { ReactNode } from 'react';
import { cx } from '@/lib/utils';

export interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  description?: ReactNode;
  breadcrumb?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export function PageHeader({ title, subtitle, description, breadcrumb, icon, actions, children, className }: PageHeaderProps) {
  const supporting = subtitle ?? description;
  return (
    <header className={cx('ui-page-header', className)}>
      {breadcrumb !== undefined && <div className="ui-page-header-breadcrumb">{breadcrumb}</div>}
      <div className="ui-page-header-main">
        <div className="ui-page-header-heading">
          {icon !== undefined && <span className="ui-page-header-icon" aria-hidden="true">{icon}</span>}
          <div>
            <h1 className="ui-page-header-title">{title}</h1>
            {supporting !== undefined && <p className="ui-page-header-subtitle">{supporting}</p>}
          </div>
        </div>
        {actions !== undefined && <div className="ui-page-header-actions">{actions}</div>}
      </div>
      {children !== undefined && <div className="ui-page-header-body">{children}</div>}
    </header>
  );
}

export interface SectionTitleProps {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  as?: 'h2' | 'h3' | 'h4';
  className?: string;
  children?: ReactNode;
}

export function SectionTitle({ title, description, actions, as = 'h2', className, children }: SectionTitleProps) {
  const Heading = as;
  return (
    <div className={cx('ui-section-title', className)}>
      <div className="ui-section-title-heading">
        <Heading className="ui-section-title-text">{title}</Heading>
        {description !== undefined && <div className="ui-section-title-description">{description}</div>}
        {children}
      </div>
      {actions !== undefined && <div className="ui-section-title-actions">{actions}</div>}
    </div>
  );
}

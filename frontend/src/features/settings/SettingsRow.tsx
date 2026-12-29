import { useId, type ReactNode } from 'react';

const rowLayout = 'flex flex-col gap-2 @md:flex-row @md:justify-between @md:gap-4';

export interface SettingsHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  headingProps?: { className?: string };
  onClickHeading?: () => void;
  controlAlignment?: 'center' | 'start';
  children?: ReactNode | ((descriptionId: string) => ReactNode);
}

export function SettingsHeader({
  title,
  description,
  headingProps,
  onClickHeading,
  controlAlignment = 'center',
  children,
}: SettingsHeaderProps) {
  const descriptionId = useId();
  const hasControl = children !== undefined && children !== null;
  const layoutClass = `${rowLayout} ${controlAlignment === 'start' ? '@md:items-start' : '@md:items-center'}`;
  const titleClass = `text-body-ui leading-body-ui font-semibold text-default${headingProps?.className ? ` ${headingProps.className}` : ''}`;
  return (
    <div className={layoutClass} data-settings-header="">
      <div className={`min-w-0 flex-1${onClickHeading ? ' select-none' : ''}`} onClick={onClickHeading}>
        <h2 {...headingProps} className={titleClass}>
          {title}
        </h2>
        {description && (
          <p className="mt-0.5 text-body-ui text-muted" id={hasControl ? descriptionId : undefined}>
            {description}
          </p>
        )}
      </div>
      {hasControl && (
        <div className="shrink-0">
          {typeof children === 'function' ? children(descriptionId) : children}
        </div>
      )}
    </div>
  );
}

export interface SettingsRowProps {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode | ((descriptionId: string) => ReactNode);
  onClickTitle?: () => void;
  subSettingId?: string;
  controlAlignment?: 'center' | 'start';
}

export function SettingsRow({
  title,
  description,
  children,
  onClickTitle,
  subSettingId,
  controlAlignment = 'center',
}: SettingsRowProps) {
  const descriptionId = useId();
  const layoutClass = `${rowLayout} ${controlAlignment === 'start' ? '@md:items-start' : '@md:items-center'}`;
  const control = typeof children === 'function' ? children(descriptionId) : children;
  return (
    <div
      className={layoutClass}
      data-settings-row=""
      data-subsetting-id={subSettingId}
    >
      <div className={`min-w-0 flex-1${onClickTitle ? ' select-none' : ''}`} onClick={onClickTitle}>
        <h3 className="text-body-ui text-default">{title}</h3>
        {description && (
          <p className="text-body-ui text-muted" id={typeof children === 'function' ? descriptionId : undefined}>
            {description}
          </p>
        )}
      </div>
      {children !== undefined && children !== null && <div className="shrink-0">{control}</div>}
    </div>
  );
}

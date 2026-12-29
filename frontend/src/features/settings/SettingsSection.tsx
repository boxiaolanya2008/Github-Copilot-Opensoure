import type { ReactNode } from 'react';
import { SettingsHeader } from './SettingsRow';

export interface SettingsSectionMeta {
  id: string;
  title: string;
  description?: string;
}

export interface SettingsSectionProps {
  meta: SettingsSectionMeta;
  control?: ReactNode | ((descriptionId: string) => ReactNode);
  onClickHeading?: () => void;
  renderHeader?: boolean;
  headingProps?: { className?: string };
  children?: ReactNode;
}

export function SettingsSection({
  meta,
  control,
  onClickHeading,
  renderHeader = true,
  headingProps,
  children,
}: SettingsSectionProps) {
  return (
    <section data-section-id={meta.id}>
      {renderHeader && (
        <SettingsHeader
          title={meta.title}
          description={meta.description}
          onClickHeading={onClickHeading}
          headingProps={headingProps}
        >
          {control}
        </SettingsHeader>
      )}
      {children}
    </section>
  );
}

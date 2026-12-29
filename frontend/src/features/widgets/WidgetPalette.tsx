import { useState } from 'react';
import type { SpaceCatalogEntry, SpaceWidgetCatalog } from '@shared/domain/spaces';
import { IconButton, Popover } from '@/components/ui';
import { cx } from '@/lib/utils';
import { WidgetCatalogList } from './WidgetCatalogList';

export interface WidgetPaletteProps {
  catalog: SpaceWidgetCatalog;
  onAdd: (entry: SpaceCatalogEntry) => void;
  align?: 'start' | 'center' | 'end';
  disabled?: boolean;
  label?: string;
  className?: string;
}

export function WidgetPalette({ catalog, onAdd, align = 'center', disabled = false, label = 'Add widget', className }: WidgetPaletteProps) {
  const [open, setOpen] = useState(false);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => !disabled && setOpen(next)}
      align={align === 'end' ? 'end' : 'start'}
      compact
      className={className}
      contentClassName="w-64"
      trigger={
        <IconButton
          variant="invisible"
          size="small"
          aria-label={label}
          disabled={disabled}
          className={cx('bg-default')}
          icon={
            <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
              <path d="M7.25 2h1.5v5.25H14v1.5H8.75V14h-1.5V8.75H2v-1.5h5.25V2z" />
            </svg>
          }
        />
      }
    >
      <WidgetCatalogList
        catalog={catalog}
        onSelect={(entry) => {
          setOpen(false);
          onAdd(entry);
        }}
      />
    </Popover>
  );
}

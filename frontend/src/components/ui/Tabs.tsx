import type { ReactNode } from 'react';
import { cx } from '@/lib/utils';

export interface TabItem {
  id: string;
  label: ReactNode;
  icon?: ReactNode;
  count?: number;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  value: string;
  onChange: (id: string) => void;
  variant?: 'underline' | 'pills';
  ariaLabel?: string;
  className?: string;
}

export function Tabs({ items, value, onChange, variant = 'underline', ariaLabel, className }: TabsProps) {
  return (
    <div role="tablist" aria-label={ariaLabel} className={cx('ui-tabs', variant === 'pills' && 'ui-tabs--pills', className)}>
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={item.disabled}
            tabIndex={active ? 0 : -1}
            className={cx('ui-tab', active && 'is-active')}
            onClick={() => onChange(item.id)}
          >
            {item.icon !== undefined && <span className="ui-tab-icon" aria-hidden="true">{item.icon}</span>}
            {item.label}
            {item.count !== undefined && <span className="ui-tab-count">{item.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

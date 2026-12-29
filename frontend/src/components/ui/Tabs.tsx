import type { ReactNode } from 'react';
import { cn } from './cn';

export interface TabItem<T extends string = string> {
  id: T;
  label: ReactNode;
  icon?: ReactNode;
  counter?: ReactNode;
  disabled?: boolean;
}

export interface TabsProps<T extends string = string> {
  items: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  className?: string;
  'aria-label'?: string;
}

export function Tabs<T extends string = string>({ items, value, onChange, className, ...aria }: TabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={aria['aria-label']}
      className={cn('relative flex min-w-0 items-center gap-0.5 border-b border-muted', className)}
    >
      {items.map((item) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={selected}
            disabled={item.disabled}
            data-selected={selected ? '' : undefined}
            onClick={() => onChange(item.id)}
            className={cn(
              'relative flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 text-body-ui font-normal outline-none',
              'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default',
              'disabled:cursor-not-allowed disabled:text-disabled',
              selected
                ? 'text-default font-medium after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-accent'
                : 'text-muted hover:text-default',
            )}
          >
            {item.icon ? <span className="flex size-4 shrink-0 items-center justify-center">{item.icon}</span> : null}
            <span>{item.label}</span>
            {item.counter !== undefined ? (
              <span className="ml-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[20px] bg-neutral-muted px-[5px] text-body-small font-semibold leading-none text-default">
                {item.counter}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

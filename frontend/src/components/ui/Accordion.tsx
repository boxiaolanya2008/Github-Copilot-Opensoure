import { useState, type ReactNode } from 'react';
import { cx } from '@/lib/utils';

export interface AccordionItemData {
  id: string;
  title: ReactNode;
  subtitle?: ReactNode;
  content: ReactNode;
  disabled?: boolean;
}

export interface AccordionProps {
  items: AccordionItemData[];
  defaultOpenIds?: string[];
  allowMultiple?: boolean;
  value?: string[];
  onChange?: (openIds: string[]) => void;
  className?: string;
}

export function Accordion({ items, defaultOpenIds = [], allowMultiple = true, value, onChange, className }: AccordionProps) {
  const [internalOpen, setInternalOpen] = useState<string[]>(defaultOpenIds);
  const openIds = value ?? internalOpen;

  const toggle = (id: string) => {
    const isOpen = openIds.includes(id);
    const next = isOpen ? openIds.filter((entry) => entry !== id) : allowMultiple ? [...openIds, id] : [id];
    if (value === undefined) setInternalOpen(next);
    onChange?.(next);
  };

  return (
    <div className={cx('ui-accordion', className)}>
      {items.map((item) => {
        const isOpen = openIds.includes(item.id);
        const panelId = `ui-accordion-panel-${item.id}`;
        const triggerId = `ui-accordion-trigger-${item.id}`;
        return (
          <div key={item.id} className={cx('ui-accordion-item', isOpen && 'is-open')}>
            <button
              id={triggerId}
              type="button"
              className="ui-accordion-trigger"
              aria-expanded={isOpen}
              aria-controls={panelId}
              disabled={item.disabled}
              onClick={() => toggle(item.id)}
            >
              <span className="ui-accordion-trigger-text">
                <span>{item.title}</span>
                {item.subtitle !== undefined && <span className="ui-accordion-subtitle">{item.subtitle}</span>}
              </span>
              <span className="ui-accordion-chevron" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </span>
            </button>
            {isOpen && (
              <div id={panelId} role="region" aria-labelledby={triggerId} className="ui-accordion-panel">
                {item.content}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

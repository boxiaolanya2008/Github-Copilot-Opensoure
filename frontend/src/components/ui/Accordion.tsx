import { useState, type ReactNode } from 'react';
import { cn } from './cn';

const ACCORDION_TRIGGER_CLASS =
  'group flex w-full items-center gap-2 rounded-small text-left text-body-ui font-semibold text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';

const ACCORDION_PANEL_CLASS =
  '[&[hidden]:not([hidden="until-found"])]:hidden h-(--accordion-panel-height) flex flex-col overflow-hidden text-body-small transition-[height,opacity] duration-150 ease-out will-change-[opacity] motion-reduce:transition-none data-ending-style:h-0 data-ending-style:opacity-0 data-starting-style:h-0 data-starting-style:opacity-0';

const CHEVRON_CLASS =
  'flex size-4 shrink-0 items-center justify-center text-muted transition-[rotate] duration-150 ease-out motion-reduce:transition-none';

export interface AccordionProps {
  children: ReactNode;
  className?: string;
}

export function Accordion({ children, className }: AccordionProps) {
  return <div className={cn('flex flex-col', className)}>{children}</div>;
}

export interface AccordionItemProps {
  title: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  className?: string;
}

export function AccordionItem({ title, children, defaultOpen = false, open: controlledOpen, onOpenChange, disabled = false, className }: AccordionItemProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const open = controlledOpen ?? uncontrolledOpen;
  const toggle = () => {
    if (disabled) return;
    const next = !open;
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };
  return (
    <div className={cn('group rounded-small', className)} data-open={open ? '' : undefined} data-disabled={disabled ? '' : undefined}>
      <h3 className="m-0">
        <button type="button" aria-expanded={open} disabled={disabled} className={ACCORDION_TRIGGER_CLASS} onClick={toggle}>
          <span className={cn(CHEVRON_CLASS, open && 'rotate-90')} aria-hidden="true">
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M6 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="min-w-0 flex-1">{title}</span>
        </button>
      </h3>
      <div role="region" hidden={!open} className={ACCORDION_PANEL_CLASS}>
        {open ? <div className="pb-2">{children}</div> : null}
      </div>
    </div>
  );
}

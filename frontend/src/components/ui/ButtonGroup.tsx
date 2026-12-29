import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from './cn';

export interface ButtonGroupProps extends HTMLAttributes<HTMLDivElement> {
  children?: ReactNode;
}

export const BUTTON_GROUP_CLASS = [
  'inline-flex',
  '[&_button:not(:first-of-type)]:-ml-[var(--button-group-overlap,1px)]!',
  '[&_button:not(:first-of-type)]:rounded-l-none!',
  '[&_button:not(:last-of-type)]:rounded-r-none!',
  '[&_button:not(:first-of-type):not(:last-of-type)]:rounded-none!',
].join(' ');

export function ButtonGroup({ className, children, ...rest }: ButtonGroupProps) {
  return (
    <div className={cn(BUTTON_GROUP_CLASS, className)} role="group" data-button-group="" {...rest}>
      {children}
    </div>
  );
}

import type { ReactNode } from 'react';

export interface ErrorStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  children?: ReactNode;
}

const ACTION_BUTTON_CLASS = [
  'group relative inline-flex items-center justify-center select-none cursor-default rounded-medium font-semibold align-middle',
  'transition-[background-color,color,border-color,box-shadow] duration-150',
  'focus-visible:outline-focus-default focus-visible:outline-2 focus-visible:-outline-offset-1 focus:z-raised',
  'text-button-default-rest hover:text-button-default-hover active:text-button-default-active',
  'bg-button-default-rest hover:bg-button-default-hover active:bg-button-default-active',
  'border border-button-default-rest hover:border-button-default-hover active:border-button-default-active',
  'shadow-button-default-rest text-body-ui pl-2.5 pr-2 py-1',
].join(' ');

export function ErrorState({ title, description, actionLabel, onAction, children }: ErrorStateProps) {
  return (
    <div role="alert" className="flex flex-1 flex-col items-center overflow-y-auto w-full">
      <div className="flex flex-1 flex-col items-center justify-center px-8 text-center w-full min-w-0">
        <div className="flex max-w-2xl w-full min-w-0 flex-col items-center overflow-x-hidden">
          <h2 className="font-semibold text-default text-title-small">{title}</h2>
          <p className="mt-1.5 text-body-ui text-muted break-words">{description}</p>
          {children ? <div className="mt-4 w-full min-w-0">{children}</div> : null}
          {actionLabel && onAction ? (
            <div className="mt-4 flex gap-2">
              <button type="button" className={ACTION_BUTTON_CLASS} onClick={onAction}>
                <span data-component="content" className="flex items-center gap-2">
                  <span data-component="label" className="flex items-center">
                    {actionLabel}
                  </span>
                </span>
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default ErrorState;

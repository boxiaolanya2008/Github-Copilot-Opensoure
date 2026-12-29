import type { ReactNode, Ref } from 'react';

export interface WidgetStateMessageProps {
  icon?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  id?: string;
  messageRef?: Ref<HTMLParagraphElement>;
}

export function WidgetStateMessage({ icon, children, actions, id, messageRef }: WidgetStateMessageProps) {
  return (
    <div className="relative z-20 flex min-h-40 min-w-0 flex-1 flex-col items-center justify-center gap-2 px-4 py-6 text-center text-muted">
      {icon ? (
        <span className="mb-1 opacity-60" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <p
        id={id}
        ref={messageRef}
        tabIndex={-1}
        data-widget-focus-fallback
        data-selectable="true"
        className="max-w-md wrap-anywhere text-body-small"
      >
        {children}
      </p>
      {actions}
    </div>
  );
}

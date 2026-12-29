import { sessionStatusLabel, sessionStatusTone, type SessionStatus } from '@shared/domain/sessions';

export interface SessionStatusBadgeProps {
  status: SessionStatus;
  subtle?: boolean;
}

export function SessionStatusBadge({ status, subtle }: SessionStatusBadgeProps) {
  const tone = sessionStatusTone(status);
  return (
    <span
      className={`chats-status chats-status--${tone}${subtle ? ' is-subtle' : ''}`}
      data-status={status}
      title={sessionStatusLabel(status)}
    >
      <span className="chats-status-dot" aria-hidden="true" />
      {sessionStatusLabel(status)}
    </span>
  );
}

import type { AnimationEvent, ReactNode } from 'react';
import { DEFAULT_EMPTY_HINTS } from './ConversationTimeline';
import { CopilotMarkIcon } from './icons';

export interface ConversationEmptyStateProps {
  hints?: readonly ReactNode[];
  sessionId?: string;
  className?: string;
}

function hintIndexForSession(sessionId: string | undefined, hintCount: number): number {
  if (!sessionId || hintCount <= 0) return 0;
  let sum = 0;
  for (const char of Array.from(sessionId)) sum += char.charCodeAt(0);
  return sum % hintCount;
}

function finishReveal(event: AnimationEvent<HTMLElement>): void {
  const element = event.currentTarget;
  element.classList.remove('animate-onboarding-word-reveal');
  element.style.opacity = '1';
  element.style.animation = 'none';
  element.style.animationDelay = '';
}

export function ConversationEmptyState({
  hints = DEFAULT_EMPTY_HINTS,
  sessionId,
  className,
}: ConversationEmptyStateProps) {
  const list = hints.length > 0 ? hints : DEFAULT_EMPTY_HINTS;
  const hint = list[hintIndexForSession(sessionId, list.length)];

  return (
    <div className={`flex flex-col items-center ${className ?? ''}`.trim()}>
      <div className="opacity-0 animate-onboarding-word-reveal" onAnimationEnd={finishReveal}>
        <CopilotMarkIcon size={48} className="text-muted opacity-15" />
      </div>
      <div className="absolute mt-16 max-w-xl px-4">
        <p
          data-testid="session-hint-text"
          className="prose text-body-ui text-muted text-center opacity-0 animate-onboarding-word-reveal [&_code]:rounded-small [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5"
          style={{ animationDelay: '80ms' }}
          onAnimationEnd={finishReveal}
        >
          {hint}
        </p>
      </div>
    </div>
  );
}

export default ConversationEmptyState;

import { useEffect, useRef } from 'react';

export interface SearchResultsAnnouncerProps {
  active: boolean;
  interactionKey: unknown;
  literalQuery?: boolean;
  message: string;
  query: string;
  ready: boolean;
  testId?: string;
}

const ANNOUNCE_DELAY_MS = 300;

export function countMessage(count: number, singular: string, plural: string): string {
  if (count === 0) return `No ${plural} found`;
  if (count === 1) return `1 ${singular} found`;
  return `${count} ${plural} found`;
}

export function SearchResultsAnnouncer({
  active,
  interactionKey,
  literalQuery,
  message,
  query,
  ready,
  testId,
}: SearchResultsAnnouncerProps) {
  const regionRef = useRef<HTMLDivElement>(null);
  const trackerRef = useRef<HTMLSpanElement>(null);
  const hasQuery = useRef(false);
  const previousRef = useRef<{ key: unknown; query: string } | null>(null);
  const wasActive = useRef(false);
  const timerRef = useRef<number | null>(null);
  const messageRef = useRef(message);
  messageRef.current = message;

  useEffect(() => {
    const node = trackerRef.current;
    if (!node) return;
    const previous = previousRef.current;
    const changed = previous === null || previous.query !== query || !Object.is(previous.key, interactionKey);
    previousRef.current = { key: interactionKey, query };
    const queryPresent = literalQuery ? query.length > 0 : query.trim().length > 0;
    if (!active || !queryPresent) {
      wasActive.current = false;
      node.textContent = '';
      return;
    }
    if (changed) wasActive.current = true;
    if (!wasActive.current) return;
    if (!ready) {
      node.textContent = '';
      return;
    }
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      const region = regionRef.current;
      if (region && node.isConnected && messageRef.current) region.textContent = messageRef.current;
    }, ANNOUNCE_DELAY_MS);
  }, [active, interactionKey, literalQuery, message, query, ready]);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  return (
    <>
      <span ref={trackerRef} hidden aria-hidden="true" />
      <div
        ref={regionRef}
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
        data-testid={testId}
      />
    </>
  );
}

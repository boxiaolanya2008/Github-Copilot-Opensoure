import { Fragment } from 'react';
import { splitHighlightSegments } from '@shared/domain/search';

export function SearchHighlight({ text, query }: { text: string; query: string }) {
  const segments = splitHighlightSegments(text, query);
  if (segments.length === 1 && !segments[0].match) return <>{text}</>;
  return (
    <>
      {segments.map((segment, index) =>
        segment.match ? (
          <mark key={index} className="rounded-small bg-accent-muted text-accent">
            {segment.text}
          </mark>
        ) : (
          <Fragment key={index}>{segment.text}</Fragment>
        ),
      )}
    </>
  );
}

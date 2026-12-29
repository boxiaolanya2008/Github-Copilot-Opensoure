import { highlightSegments } from '@shared/domain/search';

interface HighlightedTextProps {
  text: string;
  query?: string;
  className?: string;
}

export function HighlightedText({ text, query, className }: HighlightedTextProps) {
  const segments = highlightSegments(text, query);
  if (segments.length === 0) return null;
  return (
    <span className={className}>
      {segments.map((segment, index) =>
        segment.matched ? (
          <mark key={`${index}-${segment.text}`} className="search-highlight">
            {segment.text}
          </mark>
        ) : (
          <span key={`${index}-${segment.text}`}>{segment.text}</span>
        ),
      )}
    </span>
  );
}

import { Link } from 'react-router-dom';
import { SEARCH_KIND_GLYPHS, SEARCH_KIND_LABELS, type SearchResult } from '@shared/domain/search';
import { HighlightedText } from './HighlightedText';
import { humanizeStatus, relativeTimeText, statusTone } from './formatting';

interface SearchResultRowProps {
  result: SearchResult;
  query?: string;
  onOpen?: (result: SearchResult) => void;
  showKind?: boolean;
}

export function SearchResultRow({ result, query, onOpen, showKind = true }: SearchResultRowProps) {
  const time = relativeTimeText(result.updatedAt);
  const status = result.status ?? '';
  return (
    <li className="search-result-item">
      <Link to={result.href} className="search-result" onClick={() => onOpen?.(result)}>
        <span className="search-result-glyph" aria-hidden="true">
          {SEARCH_KIND_GLYPHS[result.kind]}
        </span>
        <span className="search-result-body">
          <span className="search-result-title-row">
            <HighlightedText text={result.title} query={query} className="search-result-title" />
            {status ? <span className={`search-status search-status--${statusTone(status)}`}>{humanizeStatus(status)}</span> : null}
            {showKind ? <span className="search-result-kind">{SEARCH_KIND_LABELS[result.kind]}</span> : null}
          </span>
          {result.subtitle ? (
            <HighlightedText text={result.subtitle} query={query} className="search-result-subtitle" />
          ) : null}
        </span>
        {time ? <span className="search-result-time">{time}</span> : null}
      </Link>
    </li>
  );
}

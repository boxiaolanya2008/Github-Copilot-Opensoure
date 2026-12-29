interface SearchResultsAnnouncerProps {
  message: string;
  active: boolean;
  testId?: string;
}

export function SearchResultsAnnouncer({ message, active, testId = 'search-results-announcer' }: SearchResultsAnnouncerProps) {
  return (
    <div className="search-sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid={testId}>
      {active ? message : ''}
    </div>
  );
}

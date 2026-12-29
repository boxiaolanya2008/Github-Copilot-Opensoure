import { loadRecentFeed } from '@/features/search/searchSources';
import { useFeedResource } from '@/features/search/useFeedResource';

export function useRecentFeed() {
  return useFeedResource(loadRecentFeed);
}

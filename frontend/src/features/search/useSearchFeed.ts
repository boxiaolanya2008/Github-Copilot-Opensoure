import { loadSearchFeed } from '@/features/search/searchSources';
import { useFeedResource } from '@/features/search/useFeedResource';

export function useSearchFeed() {
  return useFeedResource(loadSearchFeed);
}

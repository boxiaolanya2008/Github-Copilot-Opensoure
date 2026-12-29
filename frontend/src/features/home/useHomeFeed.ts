import { loadHomeFeed } from '@/features/search/searchSources';
import { useFeedResource } from '@/features/search/useFeedResource';

export function useHomeFeed() {
  return useFeedResource(loadHomeFeed);
}

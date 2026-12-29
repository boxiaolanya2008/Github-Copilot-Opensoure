const ROUTER_PRELOAD_META = 'copilot-router-preload';

export function scheduleIdleWork(work: () => void, timeoutMs = 2000): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const handle = window.requestIdleCallback(() => work(), { timeout: timeoutMs });
    return () => window.cancelIdleCallback(handle);
  }
  const handle = window.setTimeout(work, Math.min(timeoutMs, 500));
  return () => window.clearTimeout(handle);
}

export function preloadRouterAssets(doc: Document = document): number {
  const listed = doc.querySelector(`meta[name="${ROUTER_PRELOAD_META}"]`)?.getAttribute('content');
  if (!listed) return 0;
  const known = new Set(
    Array.from(doc.querySelectorAll('link[href]'), (link) => link.getAttribute('href')),
  );
  let added = 0;
  for (const asset of listed.split(',')) {
    if (!asset || known.has(asset)) continue;
    known.add(asset);
    const link = doc.createElement('link');
    if (asset.endsWith('.css')) {
      link.rel = 'preload';
      link.setAttribute('as', 'style');
    } else {
      link.rel = 'modulepreload';
      link.crossOrigin = '';
    }
    link.href = asset;
    doc.head.appendChild(link);
    added += 1;
  }
  return added;
}

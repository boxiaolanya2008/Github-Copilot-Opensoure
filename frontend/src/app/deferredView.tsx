import { useEffect, useState, type ComponentType, type ReactNode } from 'react';

export interface DeferredViewProps<P extends object> {
  loader: () => Promise<{ default: ComponentType<P> }>;
  componentProps: P;
  fallback?: ReactNode;
}

export function DeferredView<P extends object>({
  loader,
  componentProps,
  fallback = null,
}: DeferredViewProps<P>) {
  const [LoadedView, setLoadedView] = useState<ComponentType<P> | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    loader()
      .then((module) => {
        if (!cancelled) setLoadedView(() => module.default);
      })
      .catch((error: unknown) => {
        console.error(`[deferred-view] Failed to load view (attempt ${attempt + 1})`, error);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [loader, attempt]);

  if (LoadedView) return <LoadedView {...componentProps} />;

  if (failed) {
    return (
      <div className="shell-deferred-error" role="alert">
        <h3>Couldn't open this view</h3>
        <p>The view failed to load. Try again.</p>
        <button
          type="button"
          className="ui-btn ui-btn--primary"
          onClick={() => {
            setFailed(false);
            setAttempt((value) => value + 1);
          }}
        >
          Retry
        </button>
      </div>
    );
  }

  return <>{fallback}</>;
}

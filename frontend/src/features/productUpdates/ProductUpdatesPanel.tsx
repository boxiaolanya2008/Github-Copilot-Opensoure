import { useCallback, useEffect, useState } from 'react';
import {
  APP_PRODUCT_NAME,
  APP_VERSION,
  DIAGNOSTICS_COMMANDS,
  type ProductUpdatesResponse,
  type UpdatesCheckResponse,
} from '@shared/domain/diagnostics';
import { wsInvoke } from '@/protocol/client';
import { UiButton } from '../diagnostics/ui';
import { ProductUpdateHighlights } from './productHighlightCampaigns';
import type { ProductUpdateDef } from './ProductUpdateSlides';

function toDefs(response: ProductUpdatesResponse, check: UpdatesCheckResponse | null): ProductUpdateDef[] {
  return response.updates.map((update) => ({
    id: update.id,
    name: update.name,
    title: update.title,
    description: update.description,
    highlightArtworkSize: update.highlightArtworkSize,
    action: {
      label: update.actionLabel,
      onClick: () => {
        if (check?.releaseUrl) window.open(check.releaseUrl, '_blank', 'noopener,noreferrer');
      },
    },
  }));
}

export function ProductUpdatesPanel() {
  const [response, setResponse] = useState<ProductUpdatesResponse | null>(null);
  const [check, setCheck] = useState<UpdatesCheckResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const updates = await wsInvoke<ProductUpdatesResponse>(DIAGNOSTICS_COMMANDS.productUpdates);
      setResponse(updates);
      setSelectedId(updates.updates[0]?.id ?? '');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const checkUpdates = useCallback(async () => {
    setChecking(true);
    try {
      const result = await wsInvoke<UpdatesCheckResponse>(DIAGNOSTICS_COMMANDS.updatesCheck);
      setCheck(result);
    } catch (err) {
      setCheck({
        checkedAt: new Date().toISOString(),
        currentVersion: APP_VERSION,
        configured: false,
        available: false,
        latestVersion: null,
        updateAvailable: false,
        error: err instanceof Error ? err.message : String(err),
        updates: [],
      });
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <section aria-busy="true" className="rounded-medium border border-muted p-4 text-body-ui text-muted">
        Loading product updates…
      </section>
    );
  }

  if (error) {
    return (
      <section role="alert" className="rounded-medium border border-danger-muted bg-danger-muted/10 p-4 text-body-ui text-default">
        <p className="font-medium">Couldn&apos;t load product updates</p>
        <p className="mt-1 text-body-small text-muted">{error}</p>
        <UiButton size="small" variant="default" className="mt-3" onClick={() => void load()}>
          Try again
        </UiButton>
      </section>
    );
  }

  const updates = response?.updates ?? [];
  const defs = response ? toDefs(response, check) : [];

  return (
    <section aria-label="Product updates" className="flex flex-col gap-4">
      {defs.length > 0 ? (
        <ProductUpdateHighlights updates={defs} selectedId={selectedId || defs[0].id} onSelect={setSelectedId} />
      ) : (
        <div className="rounded-medium border border-dashed border-default p-4 text-body-ui text-muted">
          <p className="font-medium text-default">No product updates yet</p>
          <p className="mt-1">{response?.notice ?? 'There are no announcements to show right now.'}</p>
        </div>
      )}
      <div className="rounded-medium border border-muted p-4 text-body-small text-muted">
        <p>
          {APP_PRODUCT_NAME} {response?.appVersion ?? check?.currentVersion ?? 'unknown version'}
        </p>
        {check ? (
          <div className="mt-2 space-y-1">
            {check.error ? <p role="alert">{check.error}</p> : null}
            {check.message ? <p>{check.message}</p> : null}
            {check.latestVersion ? (
              <p>
                Latest release: {check.latestVersion}
                {check.releaseUrl ? (
                  <>
                    {' · '}
                    <a className="text-link underline" href={check.releaseUrl} target="_blank" rel="noreferrer">
                      View on GitHub
                    </a>
                  </>
                ) : null}
              </p>
            ) : null}
          </div>
        ) : null}
        <UiButton size="small" variant="default" className="mt-3" disabled={checking} onClick={() => void checkUpdates()}>
          {checking ? 'Checking…' : 'Check for updates'}
        </UiButton>
      </div>
    </section>
  );
}

export default ProductUpdatesPanel;

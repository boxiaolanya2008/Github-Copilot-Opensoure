import { useEffect, useState } from 'react';
import {
  APP_PRODUCT_NAME,
  APP_VERSION,
  DIAGNOSTICS_COMMANDS,
  type HealthCheckResponse,
} from '@shared/domain/diagnostics';
import { wsInvoke } from '@/protocol/client';
import { CloseIcon } from '../diagnostics/icons';
import { UiButton } from '../diagnostics/ui';

export interface AboutDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenLicenseNotices?: () => void;
  version?: string | null;
  isDeveloperBuild?: boolean;
  prNumber?: string | null;
}

export function AboutDialog({
  open,
  onOpenChange,
  onOpenLicenseNotices,
  version,
  isDeveloperBuild = false,
  prNumber = null,
}: AboutDialogProps) {
  const [fetchedVersion, setFetchedVersion] = useState<string | null>(null);
  const [loadingVersion, setLoadingVersion] = useState(false);

  useEffect(() => {
    if (!open || version !== undefined) return;
    let cancelled = false;
    setLoadingVersion(true);
    wsInvoke<HealthCheckResponse>(DIAGNOSTICS_COMMANDS.getHealthcheck)
      .then((health) => {
        if (!cancelled) setFetchedVersion(health?.app?.version ?? null);
      })
      .catch(() => {
        if (!cancelled) setFetchedVersion(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingVersion(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, version]);

  if (!open) return null;
  const resolvedVersion = version !== undefined ? version : fetchedVersion ?? APP_VERSION;
  const versionText = loadingVersion && !resolvedVersion
    ? 'Checking version…'
    : resolvedVersion
      ? `Version ${resolvedVersion}`
      : 'Version unavailable';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true" aria-label="About GitHub Copilot">
      <div className="absolute inset-0 bg-black/40" onClick={() => onOpenChange(false)} aria-hidden="true" />
      <div className="relative flex w-[min(28rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-large bg-default text-default shadow-xl">
        <div className="flex items-center justify-between gap-2 border-b border-muted px-4 py-3">
          <span className="text-body-ui font-medium text-default">About GitHub Copilot</span>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={() => onOpenChange(false)}
            className="inline-flex size-7 items-center justify-center rounded-medium text-muted hover:bg-button-invisible-hover hover:text-default"
          >
            <CloseIcon size={14} />
          </button>
        </div>
        <div className="p-6">
          <div className="flex flex-col items-center gap-4 text-center">
            <img src="/assets/128x128-DDOG_zJ4.png" alt="" width={72} height={72} className="size-18" />
            <div className="space-y-1">
              <h1 className="text-title-medium font-semibold text-default" data-selectable="true">
                {isDeveloperBuild ? `${APP_PRODUCT_NAME} PR` : APP_PRODUCT_NAME}
              </h1>
              {prNumber ? (
                <p className="text-body-ui break-words text-muted" data-selectable="true">
                  PR: {prNumber}
                </p>
              ) : null}
              <p className="text-body-ui text-muted" data-selectable="true">
                {versionText}
              </p>
              <p className="text-body-small text-muted">© GitHub, Inc. All rights reserved.</p>
            </div>
            <button
              type="button"
              onClick={() => onOpenLicenseNotices?.()}
              className="show-underlines-target text-body-ui text-link hover:underline"
            >
              License and Open Source Notices
            </button>
          </div>
        </div>
        <div className="flex justify-end border-t border-muted px-4 py-3">
          <UiButton variant="default" size="medium" onClick={() => onOpenChange(false)}>
            Close
          </UiButton>
        </div>
      </div>
    </div>
  );
}

export default AboutDialog;

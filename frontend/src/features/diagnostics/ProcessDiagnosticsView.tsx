import { useState } from 'react';
import { CopyIcon, RefreshIcon, SpinnerIcon } from './icons';
import { IconButton, UiButton, copyValue } from './ui';
import { ProcessDiagnosticsPanel } from './ProcessDiagnosticsPanel';
import { useProcessDiagnostics } from './diagnosticsHooks';
import { saveDiagnosticsSnapshot } from './diagnosticsSnapshot';
import { showToast } from '@/stores/notificationStore';

export function ProcessDiagnosticsView() {
  const { refresh, snapshot, clearPlatformCache } = useProcessDiagnostics({ enabled: true, intervalMs: 2000 });
  const [saving, setSaving] = useState(false);

  const handleCopy = async () => {
    if (snapshot === null) return;
    await copyValue(
      JSON.stringify(snapshot, null, 2),
      () => showToast({ title: 'Copied process diagnostics to clipboard.', type: 'success' }),
      'Could not copy process diagnostics to clipboard.',
    );
  };

  const handleSave = async () => {
    if (snapshot === null || saving) return;
    setSaving(true);
    await saveDiagnosticsSnapshot('process', JSON.stringify(snapshot, null, 2));
    setSaving(false);
  };

  return (
    <div data-testid="process-diagnostics-view" className="flex h-full flex-col overflow-hidden">
      <header
        className="flex h-11 shrink-0 items-center gap-2 pr-[var(--view-header-trailing-inset,12px)] pl-[var(--content-leading-inset)]"
        aria-label="Process diagnostics"
      >
        <h1 className="min-w-0 truncate text-body-medium font-medium text-default">Process diagnostics</h1>
        <div className="h-full min-w-0 flex-1" data-tauri-drag-region="deep" />
        <div className="flex items-center gap-2">
          <UiButton
            size="small"
            variant="invisible"
            disabled={snapshot === null}
            title={snapshot === null ? 'Wait for process diagnostics to load' : undefined}
            onClick={() => void handleCopy()}
            leadingVisual={<CopyIcon size={16} />}
          >
            Copy snapshot JSON
          </UiButton>
          <UiButton
            size="small"
            variant="invisible"
            disabled={snapshot === null || saving}
            title={snapshot === null ? 'Wait for process diagnostics to load' : saving ? 'Saving process diagnostics' : undefined}
            aria-busy={saving || undefined}
            onClick={() => void handleSave()}
            leadingVisual={saving ? <SpinnerIcon size={16} /> : <CopyIcon size={16} />}
          >
            Save snapshot JSON
          </UiButton>
          <IconButton icon={<RefreshIcon size={16} />} aria-label="Refresh process diagnostics" onClick={() => void refresh()} />
        </div>
      </header>
      <div className="relative min-h-0 flex-1">
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-6 bg-[linear-gradient(to_bottom,var(--background-color-default),transparent)]" />
        <div data-selectable="true" className="h-full overflow-y-auto px-6 pt-8 pb-16">
          <div className="mx-auto flex w-full max-w-5xl flex-col">
            <ProcessDiagnosticsPanel snapshot={snapshot} onClearPlatformCache={() => void clearPlatformCache()} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default ProcessDiagnosticsView;

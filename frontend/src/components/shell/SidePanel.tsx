import type { ReactNode } from 'react';
import { setRightPanelOpen } from '../../app/shellState';
import { useAppStore } from '../../stores/appStore';

export interface SidePanelProps {
  title: string;
  side?: 'left' | 'right';
  onClose?: () => void;
  children: ReactNode;
}

export function SidePanel({ title, side = 'right', onClose, children }: SidePanelProps) {
  return (
    <aside className={`shell-panel shell-panel--${side}`} aria-label={title}>
      <div className="shell-panel-header">
        <span className="shell-panel-title">{title}</span>
        {onClose ? (
          <button type="button" className="ui-icon-btn" onClick={onClose} aria-label={`Close ${title}`}>
            <span aria-hidden="true">✕</span>
          </button>
        ) : null}
      </div>
      <div className="shell-panel-body">{children}</div>
    </aside>
  );
}

function readAccountLabel(account: unknown): string {
  if (!account || typeof account !== 'object') return 'Not signed in';
  const record = account as Record<string, unknown>;
  const candidates = [record.login, record.name, record.email, record.id];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate) return candidate;
    if (typeof candidate === 'number') return String(candidate);
  }
  return 'Signed in';
}

export function WorkspaceDetailsPanel() {
  const bootstrap = useAppStore((state) => state.bootstrap);
  const connection = useAppStore((state) => state.connection);

  return (
    <SidePanel title="Details" onClose={() => setRightPanelOpen(false)}>
      <section className="shell-panel-section">
        <div className="shell-panel-section-title">Account</div>
        <div className="shell-panel-value">{readAccountLabel(bootstrap?.account)}</div>
        {bootstrap ? (
          <div className="shell-panel-meta">{bootstrap.accounts.length} available accounts</div>
        ) : null}
      </section>
      <section className="shell-panel-section">
        <div className="shell-panel-section-title">Connection</div>
        <div className="shell-panel-value">{connection === 'online' ? 'Connected' : connection === 'connecting' ? 'Connecting…' : 'Offline'}</div>
      </section>
      <section className="shell-panel-section">
        <div className="shell-panel-section-title">Workspace</div>
        <div className="shell-panel-meta">
          {bootstrap ? `${bootstrap.recentItems.length} recent items` : 'No workspace data loaded'}
        </div>
      </section>
    </SidePanel>
  );
}

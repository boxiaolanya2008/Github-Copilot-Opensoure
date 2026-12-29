import type { ExtensionItem } from '@shared/domain/extensions';
import { ExtensionIcon } from './ExtensionIcon';
import { PopoverMenu, type PopoverAction } from './PopoverMenu';
import { ToggleSwitch } from './ToggleSwitch';
import { canToggleItem, connectorStatusLabel, itemRowId, mcpStatusLabel } from './constants';

export interface ExtensionRowHandlers {
  onInstall: (item: ExtensionItem) => void;
  onUninstall: (item: ExtensionItem) => void;
  onToggle: (item: ExtensionItem, enabled: boolean) => void;
  onEdit: (item: ExtensionItem) => void;
  onDetails: (item: ExtensionItem) => void;
  onRemove: (item: ExtensionItem) => void;
  onConnect: (item: ExtensionItem) => void;
  onDisconnect: (item: ExtensionItem) => void;
  onDeleteSkill: (item: ExtensionItem) => void;
}

interface ExtensionRowProps extends ExtensionRowHandlers {
  item: ExtensionItem;
  pending: Record<string, string>;
}

function StatusBadge({ tone, children }: { tone: 'success' | 'muted' | 'attention' | 'danger'; children: string }) {
  const color = tone === 'success' ? 'text-success' : tone === 'attention' ? 'text-attention' : tone === 'danger' ? 'text-danger' : 'text-muted';
  return <span className={`inline-flex items-center gap-1 text-caption ${color}`}>{children}</span>;
}

export function ExtensionRow({
  item,
  pending,
  onInstall,
  onUninstall,
  onToggle,
  onEdit,
  onDetails,
  onRemove,
  onConnect,
  onDisconnect,
  onDeleteSkill,
}: ExtensionRowProps) {
  const busyLabel = pending[item.id];
  const busy = busyLabel !== undefined;
  const connectorStatus = item.type === 'connector' ? item.connector?.status : undefined;
  const mcpStatus = item.type === 'mcp' ? item.mcp?.status : undefined;
  const actions: PopoverAction[] = [];

  if (item.type === 'mcp' && item.installed) {
    if (item.mcp?.configurationEditable !== false && item.mcp?.source !== 'plugin' && !item.readOnly) {
      actions.push({ key: 'edit', label: 'Edit configuration', onClick: () => onEdit(item), disabled: busy });
    }
    if (mcpStatus === 'needs-auth') {
      actions.push({ key: 'sign-in', label: 'Sign in', onClick: () => onConnect(item), disabled: busy });
    }
    if (!item.readOnly && item.mcp?.source !== 'plugin' && item.mcp?.source !== 'connector') {
      actions.push({ key: 'remove', label: 'Remove', onClick: () => onRemove(item), disabled: busy, danger: true, separatorBefore: true });
    }
  }

  if (item.type === 'plugin') {
    if (item.installed) {
      actions.push({
        key: 'toggle',
        label: item.enabled ? 'Disable plugin' : 'Enable plugin',
        onClick: () => onToggle(item, !item.enabled),
        disabled: busy || item.toggleDisabled || item.plugin?.toggleDisabled || item.plugin?.managementAllowed === false,
      });
    }
    if (item.installed && item.plugin?.uninstallAllowed !== false) {
      actions.push({ key: 'uninstall', label: 'Uninstall plugin', onClick: () => onUninstall(item), disabled: busy, danger: true, separatorBefore: true });
    }
  }

  if (item.type === 'skill' && item.installed) {
    if (!item.skill?.builtIn) {
      actions.push({ key: 'remove', label: 'Remove', onClick: () => onDeleteSkill(item), disabled: busy, danger: true, separatorBefore: true });
    }
  }

  if (item.type === 'agent-extension' && item.installed) {
    actions.push({
      key: 'toggle',
      label: item.enabled ? 'Disable' : 'Enable',
      onClick: () => onToggle(item, !item.enabled),
      disabled: busy || item.toggleDisabled,
    });
    actions.push({ key: 'remove', label: 'Remove', onClick: () => onRemove(item), disabled: busy, danger: true, separatorBefore: true });
  }

  if (item.type === 'canvas' && item.installed) {
    actions.push({
      key: 'toggle',
      label: item.enabled ? 'Disable' : 'Enable',
      onClick: () => onToggle(item, !item.enabled),
      disabled: busy || item.toggleDisabled,
    });
  }

  if (item.type === 'connector') {
    if (connectorStatus === 'connected') {
      actions.push({ key: 'disconnect', label: 'Disconnect', onClick: () => onDisconnect(item), disabled: busy });
    } else if (connectorStatus === 'needs_attention') {
      actions.push({ key: 'reconnect', label: 'Reconnect', onClick: () => onConnect(item), disabled: busy });
      actions.push({ key: 'disconnect', label: 'Disconnect', onClick: () => onDisconnect(item), disabled: busy });
    } else {
      actions.push({ key: 'connect', label: 'Connect', onClick: () => onConnect(item), disabled: busy });
    }
  }

  actions.push({ key: 'details', label: 'Details', onClick: () => onDetails(item) });

  const description = item.secondaryLabel ? `${item.secondaryLabel}${item.description ? ` · ${item.description}` : ''}` : item.description;

  return (
    <li
      className="relative focus-within:z-raised"
      data-customize-list-item-key={item.id}
      data-customize-item-id={itemRowId(item)}
    >
      <div className="flex items-center gap-3 px-4 py-3">
        <ExtensionIcon item={item} />
        <button
          type="button"
          onClick={() => onDetails(item)}
          aria-label={`${item.name}, view details`}
          className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default rounded-small"
        >
          <span className="flex min-w-0 max-w-full items-center gap-2">
            <span className="truncate text-body-ui font-semibold text-default">{item.name}</span>
            {item.version ? <span className="shrink-0 text-caption text-muted">{item.version}</span> : null}
            {item.plugin?.verified || item.connector?.verified ? (
              <span className="shrink-0 rounded-small bg-accent-muted px-1.5 py-0.5 text-badge font-medium text-default">GitHub verified</span>
            ) : null}
            {item.type === 'mcp' && mcpStatus === 'needs-auth' ? <StatusBadge tone="attention">Sign in required</StatusBadge> : null}
            {item.type === 'mcp' && mcpStatus === 'failed' ? <StatusBadge tone="danger">Connection failed</StatusBadge> : null}
          </span>
          <span className="line-clamp-2 max-w-full text-body-small text-muted" data-selectable="true">
            {description}
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-2" data-list-item-secondary="">
          {item.type === 'connector' ? (
            connectorStatus === 'connected' ? (
              <StatusBadge tone="success">Connected</StatusBadge>
            ) : busy ? (
              <span className="text-caption text-muted">{busyLabel}</span>
            ) : (
              <button
                type="button"
                onClick={() => onConnect(item)}
                className="inline-flex h-7 items-center rounded-medium border border-default bg-button-default-rest px-2.5 text-body-small font-medium text-default hover:bg-button-default-hover"
              >
                {connectorStatus === 'needs_attention' ? 'Reconnect' : 'Connect'}
              </button>
            )
          ) : null}

          {item.type === 'mcp' && item.installed ? (
            <span className="text-caption text-muted">{mcpStatusLabel(item)}</span>
          ) : null}

          {!item.installed ? (
            <button
              type="button"
              onClick={() => onInstall(item)}
              disabled={busy}
              className="inline-flex h-7 items-center rounded-medium border border-default bg-button-default-rest px-2.5 text-body-small font-medium text-default hover:bg-button-default-hover disabled:opacity-50"
            >
              {busyLabel ?? 'Install'}
            </button>
          ) : canToggleItem(item) ? (
            <ToggleSwitch
              checked={item.enabled}
              label={item.enabled ? `Disable ${item.name}` : `Enable ${item.name}`}
              disabled={busy || item.toggleDisabled}
              onToggle={(next) => onToggle(item, next)}
            />
          ) : null}

          <PopoverMenu label={`Actions for ${item.name}`} trigger={<span aria-hidden="true">⋯</span>} actions={actions} />
        </div>
      </div>
    </li>
  );
}

export function statusSummary(item: ExtensionItem): string {
  if (item.type === 'connector') return connectorStatusLabel(item);
  if (item.type === 'mcp') return mcpStatusLabel(item);
  return item.enabled ? 'Enabled' : 'Disabled';
}

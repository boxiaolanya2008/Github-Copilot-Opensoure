import {
  EXTENSION_CATEGORY_CONFIG,
  describeMcpTransport,
  mcpAuthLabel,
  mcpAvailabilityLabel,
  type ExtensionItem,
} from '@shared/domain/extensions';
import { ExtensionIcon } from './ExtensionIcon';
import { Modal } from './Modal';
import { connectorStatusLabel, mcpStatusLabel } from './constants';

interface ItemDetailsDialogProps {
  item: ExtensionItem;
  busyLabel?: string;
  onClose: () => void;
  onInstall: (item: ExtensionItem) => void;
  onUninstall: (item: ExtensionItem) => void;
  onToggle: (item: ExtensionItem, enabled: boolean) => void;
  onEdit: (item: ExtensionItem) => void;
  onRemove: (item: ExtensionItem) => void;
  onDeleteSkill: (item: ExtensionItem) => void;
  onConnect: (item: ExtensionItem) => void;
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-caption text-muted">{label}</dt>
      <dd className="break-words text-body-ui text-default" data-selectable="true">
        {value}
      </dd>
    </div>
  );
}

export function ItemDetailsDialog({
  item,
  busyLabel,
  onClose,
  onInstall,
  onUninstall,
  onToggle,
  onEdit,
  onRemove,
  onDeleteSkill,
  onConnect,
}: ItemDetailsDialogProps) {
  const busy = busyLabel !== undefined;
  const config = EXTENSION_CATEGORY_CONFIG[item.type];
  const mcp = item.mcp;
  const connector = item.connector;
  const skill = item.skill;
  const plugin = item.plugin;
  const provides: string[] = [];
  if (plugin) {
    if (plugin.skills?.length) provides.push(`Skills: ${plugin.skills.join(', ')}`);
    if (plugin.agents?.length) provides.push(`Agents: ${plugin.agents.join(', ')}`);
    if (plugin.mcpServers?.length) provides.push(`MCP servers: ${plugin.mcpServers.join(', ')}`);
    if (plugin.hooks?.length) provides.push(`Hooks: ${plugin.hooks.join(', ')}`);
  }

  return (
    <Modal
      title="Details"
      onClose={onClose}
      widthClassName="w-[min(560px,calc(100vw-2rem))]"
      footer={
        <>
          {!item.installed ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onInstall(item)}
              className="inline-flex h-8 items-center rounded-medium bg-button-primary-rest px-3 text-body-ui font-medium text-on-emphasis hover:bg-button-primary-hover disabled:opacity-60"
            >
              {busyLabel ?? 'Install'}
            </button>
          ) : null}
          {item.installed && item.type === 'mcp' && mcp?.configurationEditable !== false && mcp?.source !== 'plugin' && !item.readOnly ? (
            <button
              type="button"
              onClick={() => onEdit(item)}
              className="inline-flex h-8 items-center rounded-medium border border-default bg-button-default-rest px-3 text-body-ui font-medium text-default hover:bg-button-default-hover"
            >
              Edit configuration
            </button>
          ) : null}
          {item.installed && item.type === 'mcp' && mcp?.status === 'needs-auth' ? (
            <button
              type="button"
              onClick={() => onConnect(item)}
              className="inline-flex h-8 items-center rounded-medium border border-default bg-button-default-rest px-3 text-body-ui font-medium text-default hover:bg-button-default-hover"
            >
              Sign in
            </button>
          ) : null}
          {item.installed && item.type !== 'connector' && item.type !== 'mcp' ? (
            <button
              type="button"
              disabled={busy || item.toggleDisabled}
              onClick={() => onToggle(item, !item.enabled)}
              className="inline-flex h-8 items-center rounded-medium border border-default bg-button-default-rest px-3 text-body-ui font-medium text-default hover:bg-button-default-hover disabled:opacity-60"
            >
              {item.enabled ? (item.type === 'plugin' ? 'Disable plugin' : 'Disable') : item.type === 'plugin' ? 'Enable plugin' : 'Enable'}
            </button>
          ) : null}
          {item.installed && item.type === 'plugin' && plugin?.uninstallAllowed !== false ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onUninstall(item)}
              className="inline-flex h-8 items-center rounded-medium border border-default px-3 text-body-ui font-medium text-danger disabled:opacity-60"
            >
              Uninstall plugin
            </button>
          ) : null}
          {item.installed && item.type === 'skill' && !skill?.builtIn ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onDeleteSkill(item)}
              className="inline-flex h-8 items-center rounded-medium border border-default px-3 text-body-ui font-medium text-danger disabled:opacity-60"
            >
              Remove
            </button>
          ) : null}
          {item.type === 'mcp' && item.installed && !item.readOnly && mcp?.source !== 'plugin' && mcp?.source !== 'connector' ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onRemove(item)}
              className="inline-flex h-8 items-center rounded-medium border border-default px-3 text-body-ui font-medium text-danger disabled:opacity-60"
            >
              Remove
            </button>
          ) : null}
          {item.type === 'connector' && connector?.status === 'connected' ? (
            <span className="text-caption text-success">Connected</span>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 items-center rounded-medium border border-default bg-button-default-rest px-3 text-body-ui font-medium text-default hover:bg-button-default-hover"
          >
            Close
          </button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <ExtensionIcon item={item} className="size-10" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-title-small font-semibold text-default">{item.name}</h3>
            {item.version ? <span className="text-caption text-muted">{item.version}</span> : null}
            <span className="rounded-small border border-muted px-1.5 py-0.5 text-caption text-muted">{config.label.replace(/s$/, '')}</span>
          </div>
          <p className="mt-1 text-body-ui text-muted" data-selectable="true">
            {item.description}
          </p>
          <p className="mt-1 text-body-small text-muted">{config.description}</p>
        </div>
      </div>

      <section className="mt-4 border-t border-muted pt-3">
        <h4 className="text-body-ui font-semibold text-default">About</h4>
        <dl className="mt-2 flex flex-col gap-2">
          {item.publisher ? <DetailRow label="Publisher" value={item.publisher} /> : null}
          {item.secondaryLabel ? <DetailRow label="Source" value={item.secondaryLabel} /> : null}
          {item.installer ? <DetailRow label="Install" value={item.installer.source} /> : null}
          {item.plugin?.marketplace ? <DetailRow label="Marketplace" value={item.plugin.marketplace} /> : null}
          {skill?.path ? <DetailRow label="Path" value={skill.path} /> : null}
          {skill?.argumentHint ? <DetailRow label="Arguments" value={skill.argumentHint} /> : null}
          {connector ? <DetailRow label="Status" value={connectorStatusLabel(item)} /> : null}
          {connector?.url ? <DetailRow label="Endpoint" value={connector.url} /> : null}
          {!item.installed && item.type === 'skill' ? (
            <DetailRow label="Details" value="Check what this Skill adds, then add it." />
          ) : null}
          {!item.installed && item.type === 'plugin' ? (
            <DetailRow label="Details" value="Check what this plugin adds, then add it." />
          ) : null}
        </dl>
      </section>

      {mcp ? (
        <section className="mt-4 border-t border-muted pt-3">
          <h4 className="text-body-ui font-semibold text-default">Configuration</h4>
          <dl className="mt-2 flex flex-col gap-2">
            <DetailRow label="Status" value={mcpStatusLabel(item)} />
            <DetailRow label="Type" value={mcp.config.type.toUpperCase()} />
            {mcp.config.type === 'local' ? <DetailRow label="Command" value={describeMcpTransport(mcp.config)} /> : null}
            {mcp.config.type !== 'local' ? <DetailRow label="URL" value={mcp.config.url ?? ''} /> : null}
            <DetailRow label="Authentication type" value={mcpAuthLabel(mcp.config.auth)} />
            <DetailRow label="Availability" value={mcpAvailabilityLabel(mcp.config.availability)} />
            {mcp.config.timeout ? <DetailRow label="Timeout" value={`${mcp.config.timeout} s`} /> : null}
            {mcp.connectorName ? <DetailRow label="Connector" value={mcp.connectorName} /> : null}
            {mcp.error ? <DetailRow label="Error details" value={mcp.error} /> : null}
          </dl>
        </section>
      ) : null}

      {provides.length > 0 ? (
        <section className="mt-4 border-t border-muted pt-3">
          <h4 className="text-body-ui font-semibold text-default">Adds to</h4>
          <ul role="list" className="mt-1 flex flex-col gap-1">
            {provides.map((line) => (
              <li key={line} className="text-body-small text-muted" data-selectable="true">
                {line}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {item.sourceUrl ? (
        <p className="mt-4 text-caption text-muted">
          <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="text-link hover:underline">
            View on GitHub
          </a>
        </p>
      ) : null}
    </Modal>
  );
}

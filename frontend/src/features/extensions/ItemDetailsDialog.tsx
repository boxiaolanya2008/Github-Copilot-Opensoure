import {
  MCP_TRANSPORT_LABELS,
  describeMcpTransport,
  keyNames,
  type ExtensionItem,
} from '@shared/domain/extensions';
import { ExtensionIcon } from './ExtensionIcon';
import { Modal } from './Modal';
import { itemTypeLabel, statusLabel } from './constants';

interface ItemDetailsDialogProps {
  item: ExtensionItem;
  busyLabel?: string;
  onClose: () => void;
  onToggle: (item: ExtensionItem, enabled: boolean) => void;
  onEdit: (item: ExtensionItem) => void;
  onRemove: (item: ExtensionItem) => void;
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

export function ItemDetailsDialog({ item, busyLabel, onClose, onToggle, onEdit, onRemove }: ItemDetailsDialogProps) {
  const busy = busyLabel !== undefined;
  const mcp = item.mcp;
  const skill = item.skill;
  const extension = item.extension;

  return (
    <Modal
      title="Details"
      onClose={onClose}
      widthClassName="w-[min(560px,calc(100vw-2rem))]"
      footer={
        <>
          <button
            type="button"
            disabled={busy}
            onClick={() => onToggle(item, !item.enabled)}
            className="inline-flex h-8 items-center rounded-medium border border-default bg-button-default-rest px-3 text-body-ui font-medium text-default hover:bg-button-default-hover disabled:opacity-60"
          >
            {item.enabled ? 'Disable' : 'Enable'}
          </button>
          {item.type === 'mcp' || item.type === 'extension' ? (
            <button
              type="button"
              onClick={() => onEdit(item)}
              className="inline-flex h-8 items-center rounded-medium border border-default bg-button-default-rest px-3 text-body-ui font-medium text-default hover:bg-button-default-hover"
            >
              Edit
            </button>
          ) : null}
          {item.type === 'mcp' || item.type === 'extension' ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onRemove(item)}
              className="inline-flex h-8 items-center rounded-medium border border-default px-3 text-body-ui font-medium text-danger disabled:opacity-60"
            >
              Remove
            </button>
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
            <span className="rounded-small border border-muted px-1.5 py-0.5 text-caption text-muted">{itemTypeLabel(item)}</span>
            <span className="text-caption text-muted">{statusLabel(item)}</span>
          </div>
          <p className="mt-1 text-body-ui text-muted" data-selectable="true">
            {item.description}
          </p>
        </div>
      </div>

      <section className="mt-4 border-t border-muted pt-3">
        <h4 className="text-body-ui font-semibold text-default">Details</h4>
        <dl className="mt-2 flex flex-col gap-2">
          <DetailRow label="Status" value={statusLabel(item)} />
          {item.sourceLabel ? <DetailRow label="Source" value={item.sourceLabel} /> : null}
          {item.updatedAt ? <DetailRow label="Updated" value={new Date(item.updatedAt).toLocaleString()} /> : null}
          {skill ? <DetailRow label="Path" value={skill.path} /> : null}
          {skill?.argumentHint ? <DetailRow label="Arguments" value={skill.argumentHint} /> : null}
          {extension ? <DetailRow label="Location" value={extension.location} /> : null}
        </dl>
      </section>

      {mcp ? (
        <section className="mt-4 border-t border-muted pt-3">
          <h4 className="text-body-ui font-semibold text-default">Configuration</h4>
          <dl className="mt-2 flex flex-col gap-2">
            <DetailRow label="Type" value={MCP_TRANSPORT_LABELS[mcp.config.type]} />
            {mcp.config.type === 'local' ? <DetailRow label="Command" value={describeMcpTransport(mcp.config)} /> : null}
            {mcp.config.type !== 'local' ? <DetailRow label="URL" value={mcp.config.url ?? ''} /> : null}
            {mcp.config.env && keyNames(mcp.config.env).length > 0 ? (
              <DetailRow label="Environment variables" value={keyNames(mcp.config.env).join(', ')} />
            ) : null}
            {mcp.config.headers && keyNames(mcp.config.headers).length > 0 ? (
              <DetailRow label="Headers" value={keyNames(mcp.config.headers).join(', ')} />
            ) : null}
            {mcp.config.timeout ? <DetailRow label="Timeout" value={`${mcp.config.timeout} s`} /> : null}
            {mcp.error ? <DetailRow label="Error details" value={mcp.error} /> : null}
          </dl>
        </section>
      ) : null}
    </Modal>
  );
}

import { ModelIcon } from './icons';
import { formatFullTimestamp, formatTimestamp } from './format';

export interface ModelChangeRowProps {
  text?: string;
  modelName?: string;
  previousModelName?: string;
  createdAt?: string;
}

function buildText(text: string | undefined, modelName: string | undefined, previousModelName: string | undefined): string {
  if (text && text.trim().length > 0) return text.trim();
  const target = modelName ?? 'Auto';
  return previousModelName ? `Model changed from ${previousModelName} to ${target}` : `Model changed to ${target}`;
}

export function ModelChangeRow({ text, modelName, previousModelName, createdAt }: ModelChangeRowProps) {
  const label = buildText(text, modelName, previousModelName);
  return (
    <div
      className="group/message flex w-full justify-start"
      data-testid="conversation-message-row"
      data-role="system"
      data-entities="row"
    >
      <div className="group/reasoning-activity relative min-w-0 flex-1 flex flex-col gap-2">
        <div
          data-testid="model-change-row"
          className="flex min-w-0 items-center gap-2 py-1 text-body-small text-muted"
        >
          <ModelIcon size={14} className="shrink-0 text-muted" />
          <span className="min-w-0 text-body-ui leading-body-ui text-muted">{label}</span>
          {createdAt ? (
            <time
              dateTime={createdAt}
              title={formatFullTimestamp(createdAt)}
              className="shrink-0 text-caption text-muted tabular-nums"
            >
              {formatTimestamp(createdAt)}
            </time>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default ModelChangeRow;

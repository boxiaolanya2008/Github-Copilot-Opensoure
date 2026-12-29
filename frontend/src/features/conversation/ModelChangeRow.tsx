import { ModelIcon } from './icons';
import { formatFullTimestamp, formatTimestamp } from './format';

export interface ModelChangeRowProps {
  text?: string;
  modelName?: string;
  previousModelName?: string;
  createdAt?: string;
  kind?: string;
}

function buildText(text: string | undefined, modelName: string | undefined, previousModelName: string | undefined): string {
  if (text && text.trim().length > 0) return text.trim();
  const target = modelName ?? 'Auto';
  return previousModelName ? `Model changed from ${previousModelName} to ${target}` : `Model changed to ${target}`;
}

export function ModelChangeRow({ text, modelName, previousModelName, createdAt, kind }: ModelChangeRowProps) {
  const label = buildText(text, modelName, previousModelName);
  const isError = kind === 'error';
  const testId = isError ? 'system-error-row' : kind === 'model_change' ? 'model-change-notice' : 'system-notice-row';
  return (
    <div
      className="group/message flex w-full justify-start"
      data-testid="conversation-message-row"
      data-role="system"
      data-entities="row"
    >
      <div className="group/reasoning-activity relative min-w-0 flex-1 flex flex-col gap-2">
        <div
          data-testid={testId}
          data-a11y-chat-announcement={kind === 'model_change' ? 'model-change' : undefined}
          className={`flex items-start gap-2 text-body-ui leading-body-ui ${isError ? 'text-danger' : 'text-muted'}`}
        >
          <span className="relative flex h-(--leading-body-ui) w-3.5 shrink-0 items-center justify-center">
            <ModelIcon size={14} className="shrink-0" />
          </span>
          <div className="min-w-0" data-selectable="true">
            <span>{label}</span>
            {createdAt ? (
              <time
                dateTime={createdAt}
                title={formatFullTimestamp(createdAt)}
                className="ml-2 shrink-0 text-caption text-muted tabular-nums"
              >
                {formatTimestamp(createdAt)}
              </time>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export default ModelChangeRow;

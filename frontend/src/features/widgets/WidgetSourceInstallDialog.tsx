import { useEffect, useState, type FormEvent, type RefObject } from 'react';
import { SPACE_COMMANDS, type WidgetSourceRef, type WidgetSourceServer } from '@shared/domain/spaces';
import { Button, Dialog, Input, Select } from '@/components/ui';
import { wsInvoke } from '@/protocol/client';

export interface WidgetSourceInstallDialogProps {
  source: WidgetSourceRef;
  onClose: () => void;
  onInstalled?: (source: WidgetSourceRef) => void;
  finalFocus?: RefObject<HTMLElement | null>;
}

type TransportType = 'local' | 'http' | 'sse';
type AuthMode = 'oauth' | 'none';

const TRANSPORT_OPTIONS = [
  { value: 'local' as const, label: 'Local' },
  { value: 'http' as const, label: 'HTTP' },
  { value: 'sse' as const, label: 'SSE' },
];

const AUTH_OPTIONS = [
  { value: 'oauth' as const, label: 'OAuth' },
  { value: 'none' as const, label: 'No authentication' },
];

function initialTransport(config: Record<string, unknown>): TransportType {
  return config.type === 'sse' ? 'sse' : config.type === 'local' ? 'local' : 'http';
}

export function WidgetSourceInstallDialog({ source, onClose, onInstalled, finalFocus }: WidgetSourceInstallDialogProps) {
  const server = source.server;
  const [name, setName] = useState(server.name);
  const [transport, setTransport] = useState<TransportType>(initialTransport(server.config));
  const [command, setCommand] = useState(typeof server.config.command === 'string' ? server.config.command : '');
  const [args, setArgs] = useState(Array.isArray(server.config.args) ? server.config.args.map(String).join(' ') : '');
  const [url, setUrl] = useState(typeof server.config.url === 'string' ? server.config.url : '');
  const [auth, setAuth] = useState<AuthMode>(server.config.auth === false ? 'none' : 'oauth');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formId = `dashboard-mcp-install-${server.name}`;
  const nameFieldId = `mcp-name-${server.name}`;

  useEffect(() => {
    const field = document.getElementById(nameFieldId);
    if (field instanceof HTMLInputElement) field.focus();
  }, [nameFieldId]);

  const submitDisabled = !name.trim() || (transport === 'local' ? !command.trim() : !url.trim()) || submitting;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitDisabled) return;
    setSubmitting(true);
    setError(null);
    const config: Record<string, unknown> =
      transport === 'local'
        ? { type: 'local', command: command.trim(), args: args.trim() ? args.trim().split(/\s+/) : [] }
        : { type: transport, url: url.trim(), ...(auth === 'none' ? { auth: false } : {}) };
    const nextServer: WidgetSourceServer = { name: name.trim(), label: server.label, config };
    try {
      await wsInvoke(SPACE_COMMANDS.installWidgetSource, { server: nextServer });
      onInstalled?.({ server: nextServer });
      onClose();
      finalFocus?.current?.focus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add this server.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !submitting) onClose();
      }}
      title={`Add ${server.label}`}
      width="large"
      showCloseButton={false}
      footer={
        <>
          <Button variant="default" disabled={submitting} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form={formId} disabled={submitDisabled}>
            Add server
          </Button>
        </>
      }
    >
      <form id={formId} name={`Add ${server.label}`} onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor={nameFieldId} className="text-body-ui font-semibold text-default">
            Name
          </label>
          <Input
            id={nameFieldId}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            block
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-body-ui font-semibold text-default">Source</span>
          <Select aria-label="Source" size="small" value={transport} onChange={setTransport} options={TRANSPORT_OPTIONS} className="w-40" />
        </div>
        {transport === 'local' ? (
          <>
            <div className="flex flex-col gap-1">
              <label htmlFor={`mcp-command-${server.name}`} className="text-body-ui font-semibold text-default">
                Command
              </label>
              <Input
                id={`mcp-command-${server.name}`}
                value={command}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                onChange={(event) => setCommand(event.target.value)}
                block
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`mcp-args-${server.name}`} className="text-body-ui font-semibold text-default">
                Arguments
              </label>
              <Input
                id={`mcp-args-${server.name}`}
                value={args}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                onChange={(event) => setArgs(event.target.value)}
                block
              />
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <label htmlFor={`mcp-url-${server.name}`} className="text-body-ui font-semibold text-default">
                URL
              </label>
              <Input
                id={`mcp-url-${server.name}`}
                type="url"
                value={url}
                placeholder="https://"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                onChange={(event) => setUrl(event.target.value)}
                block
              />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-body-ui font-semibold text-default">Authentication</span>
              <Select aria-label="Authentication" size="small" value={auth} onChange={setAuth} options={AUTH_OPTIONS} className="w-56" />
            </div>
          </>
        )}
        {error ? (
          <p role="alert" className="m-0 text-body-small text-danger" data-selectable="true">
            {error}
          </p>
        ) : null}
      </form>
    </Dialog>
  );
}

import { useContext, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { UNSAFE_NavigationContext } from 'react-router-dom';
import { cx } from '@/lib/utils';
import type {
  DispatchAction,
  DispatchContext,
  DispatchCoordinator,
  DispatchDigest,
  DispatchSessionSummary,
} from '@shared/domain/voice';
import {
  closeDispatchPanel,
  selectDispatchCoordinator,
  useVoiceStore,
} from '@/stores/voiceStore';
import { decideDispatch } from './voiceService';
import DispatchVoice, { type DispatchVoiceProvider } from './DispatchVoice';

export interface DispatchPanelProps {
  coordinatorId?: string | null;
  onClose?: () => void;
  onNavigate?: (sessionId: string) => void;
  onNavigatePath?: (path: string) => void;
  onOpenPermission?: (sessionId: string, requestId: string) => void;
  onAnswerPending?: (sessionId: string, choice: string) => void | Promise<void>;
  coordinators?: DispatchCoordinator[];
  digest?: DispatchDigest;
  voiceProviders?: DispatchVoiceProvider[];
  showVoice?: boolean;
}

const EMPTY_DIGEST: DispatchDigest = {
  sessions: [],
  latestCoordinatorReply: null,
  newestResults: [],
  answerable: [],
};

export function dispatchCoordinatorLabel(coordinator: DispatchCoordinator): string {
  return coordinator.label;
}

function summarizeDigest(digest: DispatchDigest): string {
  if (digest.sessions.length === 0) return 'No sessions are running.';
  const running = digest.sessions.filter((session) => session.status === 'running').length;
  const blocked = digest.sessions.filter((session) => session.status === 'blocked').length;
  const failed = digest.sessions.filter((session) => session.status === 'failed').length;
  return `${running} running · ${blocked} blocked · ${failed} failed`;
}

function buildContext(digest: DispatchDigest, coordinators: DispatchCoordinator[]): DispatchContext {
  return {
    sessions: digest.sessions.map((session) => ({ id: session.id, label: session.label, status: session.status })),
    answerable: (digest.answerable ?? []).map((item) => ({ id: item.id, choice: item.choice, sessionId: item.sessionId })),
    coordinators: coordinators.map((coordinator) => ({ id: coordinator.id, label: coordinator.label })),
  };
}

function permissionLabel(label: string): string {
  return `Open original permission prompt for ${label}`;
}

function useBrowserNavigator(): (path: string) => boolean {
  const navigation = useContext(UNSAFE_NavigationContext);
  const routerNavigator = navigation?.navigator;
  return (path: string) => {
    if (routerNavigator && typeof routerNavigator.push === 'function') {
      routerNavigator.push(path);
      return true;
    }
    if (typeof window !== 'undefined') {
      window.location.assign(path);
      return true;
    }
    return false;
  };
}

function DigestSessionItem({
  session,
  onOpenPermission,
}: {
  session: DispatchSessionSummary;
  onOpenPermission?: (sessionId: string, requestId: string) => void;
}) {
  const pending = session.pendingIds.length ? ` · ${session.pendingIds.length} pending` : '';
  return (
    <li>
      <div
        tabIndex={0}
        data-selectable="true"
        className="rounded-small focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
      >
        {session.label}: {session.status}
        {pending}
      </div>
      {session.hasPermissionPrompt ? (
        <button
          type="button"
          aria-label={permissionLabel(session.label)}
          className="invisible rounded-small px-2 py-1 text-body-small font-medium text-default focus-visible:visible focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
          onClick={() => {
            const requestId = session.pendingIds[0];
            if (requestId) onOpenPermission?.(session.id, requestId);
          }}
        >
          Open original permission prompt
        </button>
      ) : null}
    </li>
  );
}

function describeAction(
  action: DispatchAction,
  coordinator: DispatchCoordinator | null,
  coordinators: DispatchCoordinator[],
  digest: DispatchDigest,
): string {
  switch (action.tool) {
    case 'navigate':
      return `Go to ${action.label} (${action.path})?`;
    case 'retarget': {
      const target = coordinators.find((item) => item.id === action.coordinator);
      return target ? `Switch to ${dispatchCoordinatorLabel(target)}?` : 'That coordinator is no longer available.';
    }
    case 'answer_pending': {
      const label = digest.sessions.find((item) => item.id === action.sessionId)?.label;
      const choiceText = action.option.displayChoice;
      const question = action.option.question;
      return `${question ? `${question}\n` : ''}Choose: “${choiceText}” for ${label ?? 'the unavailable session'}?`;
    }
    case 'open':
      return `Open the session for ${action.label}?`;
    case 'stop':
      return 'Stop Dispatch?';
    case 'get_digest':
      return coordinator ? `Show the live digest for ${dispatchCoordinatorLabel(coordinator)}?` : 'Show the live digest?';
    case 'not_matched':
      return `No matching Dispatch command for "${action.text}".`;
    default:
      return '';
  }
}

export function DispatchPanel({
  coordinatorId: coordinatorIdProp,
  onClose,
  onNavigate,
  onNavigatePath,
  onOpenPermission,
  onAnswerPending,
  coordinators: coordinatorsProp,
  digest: digestProp,
  voiceProviders,
  showVoice = true,
}: DispatchPanelProps) {
  const storeCoordinators = useVoiceStore((state) => state.dispatchCoordinators);
  const storeDigests = useVoiceStore((state) => state.dispatchDigests);
  const storeCoordinatorId = useVoiceStore((state) => state.dispatchCoordinatorId);

  const coordinators = coordinatorsProp ?? storeCoordinators;
  const requestedId = coordinatorIdProp ?? storeCoordinatorId;
  const coordinator = coordinators.find((item) => item.id === requestedId) ?? coordinators[0] ?? null;
  const digest: DispatchDigest = digestProp ?? (coordinator ? storeDigests[coordinator.id] : undefined) ?? EMPTY_DIGEST;

  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [proposed, setProposed] = useState<DispatchAction | null>(null);
  const [working, setWorking] = useState(false);

  const headingId = useId();
  const descriptionId = useId();
  const inputId = useId();
  const inputHintId = useId();
  const busyRef = useRef(false);
  const panelRef = useRef<HTMLElement>(null);
  const browserNavigate = useBrowserNavigator();

  const onCloseHandler = () => {
    if (onClose) onClose();
    else closeDispatchPanel();
  };

  useEffect(() => {
    panelRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseHandler();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const summary = useMemo(() => summarizeDigest(digest), [digest]);

  const submitMessage = async () => {
    try {
      const text = message;
      const action = await decideDispatch({
        coordinatorId: coordinator?.id ?? '',
        text,
        context: buildContext(digest, coordinators),
      });
      if (action.tool === 'not_matched') {
        setProposed(null);
        setError('');
        setNotice(
          `No matching command for "${action.text}". Try "open settings", "new session", or "go to pulls".`,
        );
        return;
      }
      if (action.tool === 'get_digest' && !coordinator) {
        setProposed(null);
        setError('');
        setNotice('No Dispatch coordinator is connected, so there is no live digest to show.');
        return;
      }
      setError('');
      setNotice('');
      setProposed(action);
      setMessage((current) => (current === text ? '' : current));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The Dispatch action failed.');
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitMessage();
  };

  const navigateTo = (path: string) => {
    if (onNavigatePath) {
      onNavigatePath(path);
      return;
    }
    if (!browserNavigate(path)) {
      throw new Error('Could not navigate to that page.');
    }
  };

  const confirmAction = async (action: DispatchAction) => {
    if (busyRef.current) {
      setError('Dispatch is working.');
      return;
    }
    busyRef.current = true;
    setWorking(true);
    setError('');
    setNotice('');
    try {
      switch (action.tool) {
        case 'navigate':
          navigateTo(action.path);
          setProposed(null);
          onCloseHandler();
          break;
        case 'answer_pending':
          if (!onAnswerPending) {
            throw new Error('No session is connected to receive that answer.');
          }
          await onAnswerPending(action.sessionId, action.option.choice);
          setNotice('Selected the prompt answer.');
          setProposed(null);
          break;
        case 'retarget':
          if (!coordinators.some((item) => item.id === action.coordinator)) {
            throw new Error('That coordinator is no longer available.');
          }
          selectDispatchCoordinator(action.coordinator);
          setProposed(null);
          break;
        case 'open':
          if (!onNavigate) {
            throw new Error('No session host is connected to open that session.');
          }
          onNavigate(action.id);
          onCloseHandler();
          setProposed(null);
          break;
        case 'stop':
          onCloseHandler();
          break;
        case 'get_digest':
          setNotice('The live digest is shown below.');
          setProposed(null);
          break;
        default:
          break;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The Dispatch action failed.');
    } finally {
      busyRef.current = false;
      setWorking(false);
    }
  };

  const cancelProposal = () => {
    setProposed(null);
    setNotice('');
    setError('');
    panelRef.current?.focus();
  };

  const openPermission = (sessionId: string, requestId: string) => {
    onOpenPermission?.(sessionId, requestId);
  };

  return (
    <section
      ref={panelRef}
      tabIndex={-1}
      aria-labelledby={headingId}
      data-native-webview-occluder="below-dialog"
      className="z-popup flex max-h-[75vh] w-[26rem] max-w-[calc(100vw-2rem)] flex-col gap-3 overflow-auto rounded-large border border-default surface-floating p-3 text-body-small text-default shadow-floating-large"
      style={{ position: 'fixed', top: 48, right: 16 }}
    >
      <header className="flex items-center justify-between gap-2">
        <h2 id={headingId} className="text-body-medium font-semibold">
          Copilot Dispatch
        </h2>
        <button
          type="button"
          aria-label="Close Dispatch"
          aria-describedby={descriptionId}
          className="inline-flex items-center rounded-small px-2 py-1 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
          onClick={onCloseHandler}
        >
          Close
        </button>
      </header>
      <p id={descriptionId}>
        Use Dispatch commands such as “open settings”, “new session”, or “go to pulls”. Permission prompts stay in their
        original sessions.
      </p>

      {showVoice && coordinator ? (
        <DispatchVoice coordinatorId={coordinator.id} providers={voiceProviders} />
      ) : null}

      {coordinators.length > 0 && coordinator ? (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${headingId}-coordinator`}>Coordinator</label>
          <select
            id={`${headingId}-coordinator`}
            className="min-w-0 rounded-medium border border-muted bg-default px-2 py-1 text-body-ui text-default"
            value={coordinator.id}
            onChange={(event) => selectDispatchCoordinator(event.target.value)}
          >
            {coordinators.map((item) => (
              <option key={item.id} value={item.id}>
                {dispatchCoordinatorLabel(item)}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <p>No Dispatch coordinator is connected. Navigation commands still work.</p>
      )}

      {coordinator ? (
        <div className="flex flex-col gap-1">
          <h3 className="text-body-medium font-semibold">Live digest</h3>
          <div
            tabIndex={0}
            data-selectable="true"
            className="rounded-small focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
          >
            {summary}
          </div>
          <ul className="max-h-32 space-y-1 overflow-auto break-words">
            {digest.sessions.map((session) => (
              <DigestSessionItem key={session.id} session={session} onOpenPermission={openPermission} />
            ))}
          </ul>
          {digest.latestCoordinatorReply ? (
            <>
              <h3 className="text-body-medium font-semibold">Latest coordinator reply preview</h3>
              <div
                tabIndex={0}
                data-selectable="true"
                className="max-h-28 overflow-auto break-words whitespace-pre-wrap rounded-small focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
              >
                <p>{digest.latestCoordinatorReply}</p>
                <p className="text-muted">Read the full reply in the coordinator's conversation.</p>
              </div>
            </>
          ) : null}
          {(digest.newestResults ?? []).length > 0 ? (
            <>
              <h3 className="text-body-medium font-semibold">Newest results</h3>
              <ul className="max-h-28 overflow-auto break-words">
                {(digest.newestResults ?? []).map((result) => (
                  <li key={result.id}>
                    <div
                      tabIndex={0}
                      data-selectable="true"
                      className="whitespace-pre-wrap rounded-small focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
                    >
                      <strong>
                        {digest.sessions.find((session) => session.id === result.sessionId)?.label}:
                      </strong>{' '}
                      {result.text}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p className="text-danger" data-selectable="true">
          {error}
        </p>
      ) : null}
      {notice ? <p className="text-muted">{notice}</p> : null}

      {proposed ? (
        <div className="flex flex-col gap-2 rounded-small border border-muted p-2">
          <p className="whitespace-pre-wrap break-words">
            {describeAction(proposed, coordinator, coordinators, digest)}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={working}
              className={cx(
                'inline-flex items-center rounded-small px-2.5 py-1 text-body-small font-medium text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default',
                'border border-default bg-default hover:bg-control-transparent-hover disabled:opacity-60',
              )}
              onClick={() => void confirmAction(proposed)}
            >
              Yes, confirm
            </button>
            <button
              type="button"
              className="inline-flex items-center rounded-small px-2.5 py-1 text-body-small font-medium text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
              onClick={cancelProposal}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      <form className="flex items-end gap-2" onSubmit={handleSubmit}>
        <div className="min-w-0 flex-1">
          <label htmlFor={inputId} className="block text-body-small font-medium text-default">
            Dispatch message
          </label>
          <textarea
            id={inputId}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Try “open settings”"
            aria-required="true"
            aria-describedby={inputHintId}
            rows={2}
            className="mt-1 w-full resize-none rounded-medium border border-muted bg-default px-2 py-1.5 text-body-ui text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
          />
          <span id={inputHintId} hidden>
            Enter a nonempty Dispatch message of at most 4 KiB.
          </span>
        </div>
        <button
          type="submit"
          disabled={working}
          className="inline-flex items-center rounded-small border border-default bg-default px-2.5 py-1 text-body-small font-medium text-default hover:bg-control-transparent-hover disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
        >
          Ask Dispatch
        </button>
      </form>
    </section>
  );
}

export default DispatchPanel;

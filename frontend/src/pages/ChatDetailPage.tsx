import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  DEFAULT_SESSION_MODEL,
  SESSION_EMPTY_HINTS,
  SESSION_SLASH_COMMANDS,
  isSessionRunning,
  sessionDisplayTitle,
  type Message,
  type Session,
  type SessionAttachment,
} from '@shared/domain/sessions';
import { formatDateTime, timeAgo } from '@/lib/utils';
import { ConversationTimeline } from '@/features/conversation';
import { MessageComposer, type ComposerAttachment, type ComposerModel } from '@/features/composer';
import { SessionList, SessionStatusBadge } from '@/features/chats';
import {
  cancelSession,
  deleteSession,
  loadModels,
  loadSession,
  loadSessions,
  sendMessage,
  updateSession,
  useSessionStore,
} from '@/stores/sessionStore';
import type { TimelineMessage } from '@/features/conversation';

const NO_MESSAGES: Message[] = [];

function pickEmptyHint(sessionId: string): string {
  let hash = 0;
  for (let index = 0; index < sessionId.length; index += 1) {
    hash = (hash * 31 + sessionId.charCodeAt(index)) >>> 0;
  }
  return SESSION_EMPTY_HINTS[hash % SESSION_EMPTY_HINTS.length];
}

function toTimelineMessage(message: Message): TimelineMessage {
  const attachments = message.attachments?.map((attachment) => ({
    id: attachment.id,
    name: attachment.name,
    type: attachment.kind === 'image' ? 'image/*' : undefined,
    size: attachment.size,
  }));

  if (message.role === 'tool') {
    return {
      id: message.id,
      role: 'tool',
      kind: 'tool',
      content: message.content,
      toolName: message.toolName ?? undefined,
      toolArguments: message.kind === 'tool-call' ? message.content : undefined,
      toolResult: message.kind === 'tool-result' ? message.content : undefined,
      createdAt: message.createdAt,
      attachments,
    };
  }

  return {
    id: message.id,
    role: message.role,
    content: message.content,
    kind:
      message.kind === 'text'
        ? 'message'
        : message.kind === 'status'
          ? 'system'
          : message.kind,
    toolName: message.toolName ?? undefined,
    createdAt: message.createdAt,
    status: message.kind === 'error' ? 'failed' : undefined,
    attachments,
  };
}

function toSessionAttachment(attachment: ComposerAttachment): SessionAttachment {
  return {
    id: attachment.id,
    name: attachment.name,
    kind: attachment.kind === 'image' ? 'image' : 'file',
    size: attachment.size,
  };
}

export default function ChatDetailPage() {
  const { chatId = '' } = useParams();
  const navigate = useNavigate();

  const sessions = useSessionStore((state) => state.sessions);
  const models = useSessionStore((state) => state.models);
  const messages = useSessionStore((state) => state.messagesBySession[chatId]) ?? NO_MESSAGES;
  const detailLoading = useSessionStore((state) => state.detailLoading);
  const detailError = useSessionStore((state) => state.detailError);
  const sending = useSessionStore((state) => state.sendingSessionIds.includes(chatId));
  const streaming = useSessionStore((state) => state.streamingSessionIds.includes(chatId));
  const cancelling = useSessionStore((state) => state.cancellingSessionIds.includes(chatId));
  const deleting = useSessionStore((state) => state.deletingSessionIds.includes(chatId));

  const session: Session | undefined = useMemo(
    () => sessions.find((item) => item.id === chatId),
    [sessions, chatId],
  );
  const timelineMessages = useMemo(() => messages.map(toTimelineMessage), [messages]);
  const composerModels: ComposerModel[] = useMemo(
    () =>
      models.map((option) => ({
        id: option.id,
        name: option.label,
        description: option.description,
        provider: option.provider ?? 'Copilot',
      })),
    [models],
  );

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');

  useEffect(() => {
    if (!chatId) return;
    void loadSession(chatId);
    if (sessions.length === 0) void loadSessions();
    void loadModels();
  }, [chatId]);

  useEffect(() => {
    setEditingTitle(false);
  }, [chatId]);

  const startEditingTitle = () => {
    if (!session) return;
    setTitleDraft(sessionDisplayTitle(session.title));
    setEditingTitle(true);
  };

  const commitTitle = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!session) return;
    const nextTitle = titleDraft.trim();
    setEditingTitle(false);
    if (nextTitle && nextTitle !== sessionDisplayTitle(session.title)) {
      await updateSession(session.id, { title: nextTitle });
    }
  };

  const handleDelete = async (target: Session) => {
    if (!window.confirm(`Delete "${sessionDisplayTitle(target.title)}"? This cannot be undone.`)) return;
    const removed = await deleteSession(target.id);
    if (removed && target.id === chatId) navigate('/chats');
  };

  const handleCancel = (target: Session) => {
    void cancelSession(target.id);
  };

  const handleSend = (text: string, composerAttachments?: ComposerAttachment[]) => {
    const attachments = composerAttachments?.map(toSessionAttachment);
    void sendMessage(chatId, text, attachments);
  };

  const handleModelChange = (model: string) => {
    if (session && model !== session.model) void updateSession(session.id, { model });
  };

  const running = session ? isSessionRunning(session.status) || streaming : false;
  const bodyLoading = detailLoading && !session && messages.length === 0;

  const emptyState = (
    <div className="chats-empty-state">
      <span className="chats-empty-glyph" aria-hidden="true">
        ✦
      </span>
      <p>{pickEmptyHint(chatId)}</p>
      <div className="chats-hint-chips">
        {SESSION_SLASH_COMMANDS.map((item) => (
          <span key={item.command} className="chats-hint-chip" title={item.description}>
            <code>{item.command}</code>
            {item.description}
          </span>
        ))}
      </div>
    </div>
  );

  return (
    <div className="chats-shell">
      <aside className="chats-shell-sidebar" aria-label="Session list">
        <div className="chats-shell-sidebar-header">
          <span className="chats-shell-sidebar-title">Sessions</span>
          <Link to="/new" className="chats-btn chats-btn--sm chats-btn--primary">
            ＋ New
          </Link>
        </div>
        <div className="chats-shell-sidebar-body">
          <SessionList
            sessions={sessions}
            compact
            activeSessionId={chatId}
            loading={detailLoading && sessions.length === 0}
            onDelete={handleDelete}
            onCancel={handleCancel}
          />
        </div>
        <div className="chats-shell-sidebar-footer">
          <Link to="/chats" className="chats-btn chats-btn--ghost chats-btn--sm">
            Browse all sessions
          </Link>
        </div>
      </aside>

      <section className="chats-thread">
        <header className="chats-thread-header">
          <Link to="/chats" className="chats-btn chats-btn--ghost chats-btn--sm" aria-label="Back to sessions">
            ←
          </Link>
          {editingTitle ? (
            <form onSubmit={commitTitle} className="chats-thread-title" style={{ display: 'flex', gap: 8 }}>
              <input
                className="chats-title-input"
                value={titleDraft}
                onChange={(event) => setTitleDraft(event.target.value)}
                onBlur={() => void commitTitle()}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setEditingTitle(false);
                }}
                maxLength={200}
                autoFocus
                aria-label="Session title"
              />
            </form>
          ) : (
            <h1 className="chats-thread-title" onDoubleClick={startEditingTitle} title="Double-click to rename">
              {session ? sessionDisplayTitle(session.title) : bodyLoading ? 'Loading session…' : 'Session not found'}
            </h1>
          )}

          {session ? (
            <div className="chats-thread-header-meta">
              <SessionStatusBadge status={session.status} />
              <select
                className="chats-model-select"
                value={session.model}
                onChange={(event) => handleModelChange(event.target.value)}
                aria-label="Session model"
              >
                {models.some((option) => option.id === session.model) ? null : (
                  <option value={session.model}>{session.model}</option>
                )}
                {models.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
              <span title={formatDateTime(session.updatedAt)}>Updated {timeAgo(session.updatedAt)}</span>
            </div>
          ) : null}

          <div className="chats-thread-actions">
            {session ? (
              <>
                <button type="button" className="chats-btn chats-btn--sm" onClick={startEditingTitle}>
                  Rename
                </button>
                {running ? (
                  <button
                    type="button"
                    className="chats-btn chats-btn--sm"
                    onClick={() => void cancelSession(session.id)}
                    disabled={cancelling}
                  >
                    {cancelling ? 'Stopping…' : 'Stop'}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="chats-btn chats-btn--sm chats-btn--danger"
                  onClick={() => void handleDelete(session)}
                  disabled={deleting}
                >
                  {deleting ? 'Deleting…' : 'Delete'}
                </button>
              </>
            ) : null}
          </div>
        </header>

        <div className="chats-thread-body">
          {!session && !bodyLoading && !detailError ? (
            <div className="chats-empty">
              <span className="chats-empty-glyph" aria-hidden="true">
                ✦
              </span>
              <strong>Session not found</strong>
              <p>This session may have been deleted, or the id is incorrect.</p>
              <Link to="/chats" className="chats-btn">
                Back to sessions
              </Link>
            </div>
          ) : bodyLoading ? (
            <div className="chats-thread-skeleton" aria-busy="true">
              <div className="chats-message-skeleton">
                <div className="chats-skeleton-line is-short" />
                <div className="chats-skeleton-line" />
                <div className="chats-skeleton-line" />
              </div>
              <div className="chats-message-skeleton is-user">
                <div className="chats-skeleton-line is-short" />
                <div className="chats-skeleton-line" />
              </div>
            </div>
          ) : detailError && messages.length === 0 ? (
            <div className="chats-error" role="alert">
              <strong>Couldn't load this conversation.</strong>
              <span>{detailError}</span>
              <button type="button" className="chats-btn" onClick={() => void loadSession(chatId)}>
                Retry
              </button>
            </div>
          ) : (
            <>
              {detailError ? (
                <div className="chats-inline-error" role="alert">
                  {detailError}
                </div>
              ) : null}
              <ConversationTimeline
                messages={timelineMessages}
                streaming={running}
                emptyState={emptyState}
                onRetry={() => void loadSession(chatId)}
              />
            </>
          )}
        </div>

        {session || !detailError ? (
          <footer className="chats-thread-footer">
            <MessageComposer
              onSend={handleSend}
              disabled={!session || sending}
              models={composerModels}
              selectedModelId={session?.model ?? DEFAULT_SESSION_MODEL}
              onModelChange={session ? handleModelChange : undefined}
              isStreaming={running}
              onStop={() => void cancelSession(chatId)}
              placeholder={running ? 'Copilot is working…' : 'Ask Copilot or type / for commands, @ for skills'}
            />
          </footer>
        ) : null}
      </section>
    </div>
  );
}

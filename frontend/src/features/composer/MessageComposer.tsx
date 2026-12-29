import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type SyntheticEvent,
} from 'react';
import { cx, formatBytes } from '@/lib/utils';
import { AutocompleteMenu, type AutocompleteEntry } from './AutocompleteMenu';
import {
  MAX_ATTACHMENT_BYTES,
  collectDroppedFiles,
  createAttachment,
  hasFilePayload,
  isOversizedPastedText,
  isSupportedAttachment,
  revokeAttachmentPreview,
} from './attachments';
import { ModelSelector } from './ModelSelector';
import { filterSkills, mergeSkillOptions } from './skillMentions';
import {
  BUILT_IN_SLASH_COMMANDS,
  detectMentionTrigger,
  detectSlashTrigger,
  filterSlashCommands,
} from './slashCommands';
import { useAutoGrow } from './useAutoGrow';
import type { ComposerAttachment, MessageComposerProps } from './types';
import './composer.css';

interface PopupSelection {
  nextText: string;
  nextCaret: number;
}

export function MessageComposer({
  onSend,
  disabled = false,
  models = [],
  initialValue = '',
  placeholder = 'Ask Copilot or type / for commands, @ for skills',
  skills,
  selectedModelId,
  onModelChange,
  isStreaming = false,
  onStop,
}: MessageComposerProps) {
  const [text, setText] = useState(initialValue);
  const [caret, setCaret] = useState(initialValue.length);
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [dismissedTrigger, setDismissedTrigger] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [modelId, setModelId] = useState(selectedModelId ?? models[0]?.id ?? '');
  const [notice, setNotice] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const popupId = useId().replace(/:/g, '');
  const pendingCaretRef = useRef<number | null>(null);

  useAutoGrow(textareaRef, text);

  useEffect(() => {
    setText((current) => (current === initialValue ? current : initialValue));
    setCaret(initialValue.length);
  }, [initialValue]);

  useEffect(() => {
    if (selectedModelId !== undefined) setModelId(selectedModelId);
    else if (models.length > 0 && !models.some((model) => model.id === modelId)) setModelId(models[0].id);
  }, [selectedModelId, models, modelId]);

  useEffect(() => {
    if (pendingCaretRef.current === null) return;
    const target = pendingCaretRef.current;
    pendingCaretRef.current = null;
    const element = textareaRef.current;
    if (!element) return;
    element.focus();
    element.setSelectionRange(target, target);
    setCaret(target);
  }, [text]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const skillOptions = useMemo(() => mergeSkillOptions(skills), [skills]);
  const slashTrigger = detectSlashTrigger(text, caret);
  const mentionTrigger = slashTrigger ? null : detectMentionTrigger(text, caret);

  const activeTrigger = slashTrigger ?? mentionTrigger;
  const triggerKey = activeTrigger ? `${activeTrigger.kind}:${activeTrigger.start}:${activeTrigger.query}` : null;

  const popupEntries = useMemo<AutocompleteEntry[]>(() => {
    if (slashTrigger) {
      return filterSlashCommands(slashTrigger.query, BUILT_IN_SLASH_COMMANDS).map((command) => ({
        id: `slash-${command.name}`,
        label: `/${command.name}`,
        hint: command.argumentHint,
        description: command.description,
      }));
    }
    if (mentionTrigger) {
      return filterSkills(mentionTrigger.query, skillOptions).map((skill) => ({
        id: `mention-${skill.name}`,
        label: `@${skill.name}`,
        description: skill.description,
      }));
    }
    return [];
  }, [slashTrigger, mentionTrigger, skillOptions]);

  const popupOpen = popupEntries.length > 0 && triggerKey !== null && dismissedTrigger !== triggerKey;
  const clampedActiveIndex = Math.min(activeIndex, Math.max(popupEntries.length - 1, 0));

  useEffect(() => {
    setActiveIndex(0);
  }, [triggerKey]);

  const commitText = (nextText: string, nextCaret: number) => {
    pendingCaretRef.current = nextCaret;
    setText(nextText);
    setCaret(nextCaret);
  };

  const addFiles = useCallback((files: File[]) => {
    const accepted: ComposerAttachment[] = [];
    const rejected: string[] = [];
    for (const file of files) {
      if (isSupportedAttachment(file)) accepted.push(createAttachment(file));
      else rejected.push(file.name || 'file');
    }
    if (accepted.length > 0) setAttachments((current) => [...current, ...accepted]);
    if (rejected.length > 0) {
      setNotice(`${rejected.join(', ')} could not be attached (max ${formatBytes(MAX_ATTACHMENT_BYTES)}).`);
    }
  }, []);

  const removeAttachment = (id: string) => {
    setAttachments((current) => {
      const target = current.find((attachment) => attachment.id === id);
      if (target) revokeAttachmentPreview(target);
      return current.filter((attachment) => attachment.id !== id);
    });
  };

  const applySelection = (entry: AutocompleteEntry) => {
    if (!activeTrigger) return;
    const isSlash = activeTrigger.kind === 'slash';
    const before = text.slice(0, activeTrigger.start);
    const after = text.slice(activeTrigger.end);
    const needsSpace = isSlash || !after.startsWith(' ');
    const insertion = `${entry.label}${needsSpace ? ' ' : ''}`;
    const nextText = `${before}${insertion}${after}`;
    setDismissedTrigger(null);
    commitText(nextText, before.length + insertion.length);
  };

  const submit = () => {
    if (disabled || isStreaming) return;
    const trimmed = text.trim();
    if (!trimmed && attachments.length === 0) return;
    onSend(trimmed, attachments.length > 0 ? attachments : undefined);
    setText('');
    setCaret(0);
    setAttachments([]);
    setDismissedTrigger(null);
    pendingCaretRef.current = 0;
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submit();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (popupOpen) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((current) => (current + 1) % popupEntries.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((current) => (current - 1 + popupEntries.length) % popupEntries.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        const entry = popupEntries[clampedActiveIndex];
        if (entry) applySelection(entry);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setDismissedTrigger(triggerKey);
        return;
      }
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  const syncCaret = (event: SyntheticEvent<HTMLTextAreaElement>) => {
    setCaret(event.currentTarget.selectionStart ?? 0);
  };

  const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setText(event.target.value);
    setCaret(event.target.selectionStart ?? event.target.value.length);
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = collectDroppedFiles(event.clipboardData);
    if (files.length > 0) {
      event.preventDefault();
      addFiles(files);
      return;
    }
    const pasted = event.clipboardData.getData('text/plain');
    if (isOversizedPastedText(pasted)) {
      setNotice(`Pasted text (${formatBytes(pasted.length)}) was kept inline in the prompt.`);
    }
  };

  const handleDragOver = (event: DragEvent<HTMLFormElement>) => {
    if (!hasFilePayload(event.dataTransfer)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setDragActive(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLFormElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setDragActive(false);
  };

  const handleDrop = (event: DragEvent<HTMLFormElement>) => {
    if (!hasFilePayload(event.dataTransfer)) return;
    event.preventDefault();
    setDragActive(false);
    addFiles(collectDroppedFiles(event.dataTransfer));
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length > 0) addFiles(files);
    event.target.value = '';
  };

  const handleAttachmentMouseDown = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
  };

  const canSend = !disabled && !isStreaming && (text.trim().length > 0 || attachments.length > 0);

  return (
    <form
      className={cx('composer', dragActive && 'is-dragging', disabled && 'is-disabled')}
      onSubmit={handleSubmit}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      aria-label="Message composer"
    >
      {dragActive && <div className="composer-drop-overlay">Drop files to attach</div>}

      {popupOpen && (
        <AutocompleteMenu
          menuId={popupId}
          label={slashTrigger ? 'Slash commands' : 'Skills'}
          entries={popupEntries}
          activeIndex={clampedActiveIndex}
          onSelect={applySelection}
          onHover={setActiveIndex}
        />
      )}

      {attachments.length > 0 && (
        <div className="composer-attachments" aria-label="Attachments">
          {attachments.map((attachment) => (
            <div key={attachment.id} className={cx('composer-attachment', `composer-attachment--${attachment.kind}`)}>
              {attachment.kind === 'image' && attachment.previewUrl ? (
                <img src={attachment.previewUrl} alt={attachment.name} className="composer-attachment-thumb" />
              ) : (
                <span className="composer-attachment-glyph" aria-hidden="true">
                  <svg viewBox="0 0 16 16" width="14" height="14">
                    {attachment.kind === 'video' ? (
                      <path fill="currentColor" d="M4 2.5 12.5 8 4 13.5z" />
                    ) : (
                      <path
                        fill="currentColor"
                        d="M4 1.5h5.2L12.5 4.8V14a.5.5 0 0 1-.5.5H4a.5.5 0 0 1-.5-.5V2a.5.5 0 0 1 .5-.5zm5 1.2V5h2.3z"
                      />
                    )}
                  </svg>
                </span>
              )}
              <span className="composer-attachment-meta">
                <span className="composer-attachment-name" title={attachment.name}>
                  {attachment.name}
                </span>
                {typeof attachment.size === 'number' && (
                  <span className="composer-attachment-size">{formatBytes(attachment.size)}</span>
                )}
              </span>
              <button
                type="button"
                className="composer-attachment-remove"
                aria-label={`Remove ${attachment.name}`}
                title={`Remove ${attachment.name}`}
                onMouseDown={handleAttachmentMouseDown}
                onClick={() => removeAttachment(attachment.id)}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      <textarea
        ref={textareaRef}
        className="composer-textarea"
        value={text}
        rows={1}
        placeholder={placeholder}
        disabled={disabled}
        aria-label="Message"
        aria-autocomplete="list"
        aria-controls={popupOpen ? popupId : undefined}
        aria-expanded={popupOpen}
        aria-activedescendant={popupOpen ? `${popupId}-option-${clampedActiveIndex}` : undefined}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onKeyUp={syncCaret}
        onClick={syncCaret}
        onSelect={syncCaret}
        onPaste={handlePaste}
      />

      {notice && (
        <div className="composer-notice" role="status">
          {notice}
        </div>
      )}

      <div className="composer-toolbar">
        <div className="composer-toolbar-start">
          <input
            ref={fileInputRef}
            className="composer-file-input"
            type="file"
            multiple
            accept="image/*,video/*,.pdf,.md,.txt,.json,.log,.csv"
            onChange={handleFileInputChange}
            tabIndex={-1}
            aria-hidden="true"
          />
          <button
            type="button"
            className="composer-icon-button"
            aria-label="Add files"
            title="Add files"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
          >
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path
                fill="currentColor"
                d="M11.5 4.5v6a3.5 3.5 0 0 1-7 0V3.75a2.25 2.25 0 0 1 4.5 0v6.25a1 1 0 0 1-2 0V4.5h-1v5.5a2 2 0 0 0 4 0V3.75a3.25 3.25 0 0 0-6.5 0v6.75a4.5 4.5 0 0 0 9 0v-6z"
              />
            </svg>
          </button>
          <ModelSelector
            models={models}
            value={selectedModelId ?? modelId}
            disabled={disabled}
            onChange={(nextModelId) => {
              setModelId(nextModelId);
              onModelChange?.(nextModelId);
            }}
          />
        </div>

        <div className="composer-toolbar-end">
          <span className="composer-shortcut-hint" aria-hidden="true">
            Enter to send · Shift+Enter for new line
          </span>
          {isStreaming && onStop ? (
            <button
              type="button"
              className="composer-action-button composer-action-button--stop"
              aria-label="Stop generating"
              title="Stop generating"
              onClick={onStop}
            >
              <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
                <rect fill="currentColor" x="3" y="3" width="10" height="10" rx="1.5" />
              </svg>
            </button>
          ) : (
            <button
              type="submit"
              className="composer-action-button composer-action-button--send"
              aria-label="Send message"
              title="Send message"
              disabled={!canSend}
            >
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <path fill="currentColor" d="M8 2.5 13 8h-3.2v5.5H6.2V8H3z" />
              </svg>
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

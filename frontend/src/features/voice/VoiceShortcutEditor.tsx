import { useEffect, useRef, useState } from 'react';
import { defaultVoiceShortcut, type VoiceShortcut } from '@shared/domain/voice';
import { useVoiceStore, setVoiceShortcut, setCapturingVoiceShortcut } from '@/stores/voiceStore';

const MODIFIER_KEYS = new Set([
  'AltLeft',
  'AltRight',
  'ControlLeft',
  'ControlRight',
  'MetaLeft',
  'MetaRight',
  'ShiftLeft',
  'ShiftRight',
]);

const KEY_CODE_HINTS: Record<string, string> = {
  ArrowDown: 'arrowdown',
  ArrowLeft: 'arrowleft',
  ArrowRight: 'arrowright',
  ArrowUp: 'arrowup',
  Backquote: '`',
  Backslash: '\\',
  Backspace: 'backspace',
  BracketLeft: '[',
  BracketRight: ']',
  Comma: ',',
  Delete: 'delete',
  Enter: 'enter',
  Equal: '=',
  Escape: 'escape',
  Minus: '-',
  Period: '.',
  Quote: "'",
  Semicolon: ';',
  Slash: '/',
  Space: 'space',
  Tab: 'tab',
};

const KEY_LABELS: Record<string, string> = {
  alt: 'Alt',
  control: 'Ctrl',
  meta: 'Meta',
  shift: 'Shift',
  space: 'Space',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
  arrowup: '↑',
  backspace: 'Backspace',
  delete: 'Delete',
  enter: 'Enter',
  escape: 'Esc',
  tab: 'Tab',
};

function formatterKeyLabel(hintKey: string): string {
  return KEY_LABELS[hintKey] ?? (hintKey.length === 1 ? hintKey.toUpperCase() : hintKey.charAt(0).toUpperCase() + hintKey.slice(1));
}

export function formatVoiceShortcutKeys(hintKeys: string[]): string {
  return hintKeys.map(formatterKeyLabel).join(' + ');
}

function chordFromEvent(event: KeyboardEvent): VoiceShortcut | null {
  if (MODIFIER_KEYS.has(event.code)) return null;
  const kinds: Array<'alt' | 'control' | 'meta' | 'shift'> = [];
  if (event.ctrlKey) kinds.push('control');
  if (event.metaKey) kinds.push('meta');
  if (event.altKey) kinds.push('alt');
  if (event.shiftKey) kinds.push('shift');
  if (kinds.length === 0) return null;
  const keyHint = KEY_CODE_HINTS[event.code] ?? event.key.toLowerCase();
  if (!keyHint) return null;
  const keys = [...kinds, event.code].join('+');
  const hintKeys = [...kinds, keyHint];
  return { keys, hintKeys, useKeyCode: true };
}

interface VoiceShortcutEditorProps {
  disabled?: boolean;
  onAnnounce?: (message: string) => void;
}

export function VoiceShortcutEditor({ disabled = false, onAnnounce }: VoiceShortcutEditorProps) {
  const shortcut = useVoiceStore((state) => state.settings.shortcut);
  const capturing = useVoiceStore((state) => state.isCapturingShortcut);
  const [error, setError] = useState<string | null>(null);
  const shortcutRef = useRef<HTMLButtonElement>(null);
  const captureRef = useRef<HTMLDivElement>(null);
  const liveRef = useRef<HTMLDivElement>(null);

  const announce = (message: string) => {
    if (liveRef.current) liveRef.current.textContent = message;
    onAnnounce?.(message);
  };

  const defaultShortcut = defaultVoiceShortcut();
  const isDefault = shortcut.keys === defaultShortcut.keys;

  useEffect(() => {
    if (!capturing) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') {
        setError(null);
        setCapturingVoiceShortcut(false);
        shortcutRef.current?.focus();
        return;
      }
      const next = chordFromEvent(event);
      if (!next) {
        if (!MODIFIER_KEYS.has(event.code)) setError('Use at least one modifier key with the shortcut.');
        return;
      }
      setError(null);
      setVoiceShortcut(next);
      setCapturingVoiceShortcut(false);
      announce(`Voice dictation shortcut set to ${formatVoiceShortcutKeys(next.hintKeys)}.`);
      shortcutRef.current?.focus();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    captureRef.current?.focus();
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [capturing]);

  useEffect(() => {
    return () => setCapturingVoiceShortcut(false);
  }, []);

  const resetToDefault = () => {
    setError(null);
    const next = defaultVoiceShortcut();
    setVoiceShortcut(next);
    announce(`Voice dictation shortcut set to ${formatVoiceShortcutKeys(next.hintKeys)}.`);
    shortcutRef.current?.focus();
  };

  const startCapture = () => {
    if (disabled) return;
    setError(null);
    setCapturingVoiceShortcut(true);
  };

  const formatted = formatVoiceShortcutKeys(shortcut.hintKeys);
  const captureAriaLabel = 'Recording voice dictation shortcut. Press a key combination including at least one modifier, or Escape to cancel.';

  return (
    <div>
      <div ref={liveRef} className="sr-only" aria-live="polite" />
      <div className="flex items-center gap-1.5">
        {!isDefault && !capturing ? (
        <button
          type="button"
          aria-label="Reset shortcut to default"
          title="Reset to default"
          data-deep-link-focus-skip="true"
          className="inline-flex size-6 items-center justify-center rounded-small text-muted hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
          onClick={resetToDefault}
        >
          <span aria-hidden="true">↺</span>
        </button>
      ) : null}
      {capturing ? (
        <div
          ref={captureRef}
          role="textbox"
          tabIndex={-1}
          aria-label={captureAriaLabel}
          className="flex items-center rounded-small focus:outline-2 focus:outline-offset-1 focus:outline-focus-default"
        >
          <span className="text-caption text-muted">Press shortcut…</span>
        </div>
      ) : (
        <button
          ref={shortcutRef}
          type="button"
          disabled={disabled}
          aria-label={`${formatted}, edit shortcut for Activate voice transcription`}
          className="inline-flex min-w-0 shrink-0 cursor-pointer items-center rounded-small border-0 bg-transparent p-0 text-inherit focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
          onClick={startCapture}
        >
          <span className="flex items-center gap-1">
            {shortcut.hintKeys.map((hintKey) => (
              <kbd
                key={hintKey}
                className="inline-flex h-5 min-w-5 items-center justify-center rounded-small border border-default bg-default px-1.5 text-caption font-medium text-default"
              >
                {formatterKeyLabel(hintKey)}
              </kbd>
            ))}
          </span>
        </button>
        )}
      </div>
      {error ? <p className="mt-0.5 text-body-small text-danger">{error}</p> : null}
    </div>
  );
}

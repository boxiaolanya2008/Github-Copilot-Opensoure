import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type ComponentType,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import type {
  ComposerAttachment,
  ComposerAttachmentKind,
  ComposerMode,
  ComposerTriggerState,
  ComposerWorkspaceOption,
  MessageComposerProps,
} from './types';
import {
  ADD_CONTEXT_LABEL,
  ADD_MENU_FILES,
  ADD_MENU_FOLDER,
  DEFAULT_ENVIRONMENT_OPTIONS,
  HINT_TEXT,
  MODE_DESCRIPTIONS,
  MODE_LABELS,
  MODE_ORDER,
  SEND_LABEL,
  STOP_LABEL,
  composerBoxToneClass,
  joinClassNames,
  mentionSectionTitle,
  resolveComposerPlaceholder,
} from './composerStrings';
import { filterSlashCommands } from './slashCommands';
import { applyTriggerSelection, filterMentionItems, findComposerTrigger } from './mentions';
import { attachmentsFromFileList, extractTransferFiles, hasFileTransfer } from './attachments';
import { ComposerMenu, ComposerMenuItem } from './ComposerMenu';
import { SlashCommandMenu, type SlashCommandOption } from './SlashCommandMenu';
import { useAutoGrow } from './useAutoGrow';
import { useComposerModels } from './useComposerModels';
import { useWorkspaceOptions } from './useWorkspaces';
import {
  WorkspaceSwitcherMenu,
  createNewSession,
  createSessionInWorkspace,
  loadWorkspacePickerApi,
} from './WorkspaceSwitcherMenu';
import {
  ArrowUpIcon,
  CheckIcon,
  CloseIcon,
  CommentIcon,
  FileIcon,
  FolderIcon,
  ModelChipIcon,
  MonitorIcon,
  PlusIcon,
  SlashIcon,
} from './composerIcons';

interface PopupItem {
  key: string;
  title: string;
  description: string;
  insertText: string;
  badge?: string;
}

type SlashCommandMeta = {
  action?: string;
  isSkill?: boolean;
  isClientCommand?: boolean;
  badge?: string;
};

function slashCommandBadge(entry: unknown): string | undefined {
  const meta = entry as SlashCommandMeta;
  if (meta.badge) return meta.badge;
  if (meta.isSkill) return 'Skill';
  if (meta.isClientCommand) return 'Command';
  if (meta.action && meta.action !== 'deterministic') return 'Prompt';
  return undefined;
}

const TRIGGER_ICON = { '/': SlashIcon, '@': FileIcon, '#': CommentIcon, '&': CommentIcon } as const;

interface PickedWorkspace {
  id: string;
  name: string;
  path: string;
}

interface WorkspacePickerDialogComponentProps {
  open: boolean;
  onClose: () => void;
  onSelect: (workspace: PickedWorkspace, path: string) => void;
  value?: string | null;
}

type WorkspacePickerDialogComponent = ComponentType<WorkspacePickerDialogComponentProps>;

const workspacePickerDialogModules = import.meta.glob<{ WorkspacePickerDialog?: WorkspacePickerDialogComponent }>(
  '/src/features/workspacePicker/index.{tsx,ts}',
);

function useWorkspacePickerDialogComponent(): WorkspacePickerDialogComponent | null {
  const [component, setComponent] = useState<WorkspacePickerDialogComponent | null>(null);
  useEffect(() => {
    let cancelled = false;
    const loaders = Object.values(workspacePickerDialogModules);
    if (loaders.length === 0) return;
    void Promise.all(loaders.map((loader) => loader().catch(() => null))).then((loaded) => {
      for (const mod of loaded) {
        const dialog = mod?.WorkspacePickerDialog;
        if (typeof dialog === 'function') {
          // Wrap in an updater so React does not treat the component function as a state reducer.
          if (!cancelled) setComponent(() => dialog);
          return;
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return component;
}

function MenuNote({ children, tone }: { children: ReactNode; tone?: 'danger' }) {
  return (
    <div className={joinClassNames('px-2 py-1.5 text-body-small', tone === 'danger' ? 'text-danger' : 'text-muted')}>
      {children}
    </div>
  );
}

export function MessageComposer({
  onSend,
  disabled = false,
  models,
  sessionId,
  selectedModelId,
  onModelChange,
  onOpenSettings,
  initialValue = '',
  placeholder,
  surface = 'home',
  mode,
  onModeChange,
  autoFocus = false,
  busy = false,
  onStop,
  onSubmitCommand,
  mentionItems,
  environments,
  selectedEnvironmentId,
  onEnvironmentChange,
  workspaceId,
  onWorkspaceChange,
  workspacePicker,
  error = null,
  repositoryLabel = 'Chat',
  footerStart,
  minRows = 1,
  showFooter = true,
  className,
  hintText = HINT_TEXT,
}: MessageComposerProps) {
  const [value, setValue] = useState(initialValue);
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const [internalMode, setInternalMode] = useState<ComposerMode>('interactive');
  const activeMode = mode ?? internalMode;
  const modelCatalog = useComposerModels({ models, sessionId });
  const modelOptions = modelCatalog.models;
  const environmentOptions = environments ?? DEFAULT_ENVIRONMENT_OPTIONS;
  const [modelId, setModelId] = useState(() => selectedModelId ?? '');
  const [environmentId, setEnvironmentId] = useState(selectedEnvironmentId ?? environmentOptions[0]?.id ?? '');
  const [internalWorkspaceId, setInternalWorkspaceId] = useState<string | null>(workspaceId ?? null);
  const [trigger, setTrigger] = useState<ComposerTriggerState | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [openMenu, setOpenMenu] = useState<'add' | 'model' | 'mode' | 'environment' | 'workspace' | null>(null);
  const [workspaceDialogOpen, setWorkspaceDialogOpen] = useState(false);
  const [workspaceActionError, setWorkspaceActionError] = useState<string | null>(null);
  const [isFocusWithin, setIsFocusWithin] = useState(false);
  const [isDropTarget, setIsDropTarget] = useState(false);

  const dragDepthRef = useRef(0);
  const modelTouchedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const hintId = useId();
  const { textareaRef, resize } = useAutoGrow(value, minRows);
  const navigate = useNavigate();

  const workspaceDialogComponent = useWorkspacePickerDialogComponent();
  const activeWorkspaceId = workspaceId !== undefined ? workspaceId : internalWorkspaceId;
  const usesCustomPicker = Boolean(workspacePicker);
  const fallbackWorkspaces = useWorkspaceOptions(showFooter && !footerStart && !usesCustomPicker);

  useEffect(() => {
    setValue(initialValue);
  }, [initialValue]);

  useEffect(() => {
    if (selectedModelId !== undefined) setModelId(selectedModelId);
  }, [selectedModelId]);

  useEffect(() => {
    if (modelOptions.length === 0) {
      if (modelId !== '') setModelId('');
      return;
    }
    if (selectedModelId !== undefined && modelOptions.some((option) => option.id === selectedModelId)) {
      if (modelId !== selectedModelId) setModelId(selectedModelId);
      return;
    }
    if (modelCatalog.loading) return;
    if (modelTouchedRef.current && modelOptions.some((option) => option.id === modelId)) return;
    const fallback = modelOptions.some((option) => option.id === modelCatalog.defaultModelId)
      ? modelCatalog.defaultModelId
      : modelOptions[0].id;
    if (modelId === fallback) return;
    setModelId(fallback);
    onModelChange?.(fallback);
  }, [modelOptions, modelId, selectedModelId, modelCatalog.defaultModelId, modelCatalog.loading, onModelChange]);

  useEffect(() => {
    if (selectedEnvironmentId) setEnvironmentId(selectedEnvironmentId);
  }, [selectedEnvironmentId]);

  useEffect(() => {
    if (workspaceId !== undefined) setInternalWorkspaceId(workspaceId);
  }, [workspaceId]);

  useEffect(() => {
    setActiveIndex(0);
  }, [trigger?.kind, trigger?.query]);

  const popupItems = useMemo<PopupItem[]>(() => {
    if (!trigger) return [];
    if (trigger.kind === 'command') {
      return filterSlashCommands(trigger.query, surface).map((entry) => ({
        key: entry.command,
        title: entry.command,
        description: entry.description,
        insertText: `${entry.command} `,
        badge: slashCommandBadge(entry),
      }));
    }
    if (!mentionItems) return [];
    return filterMentionItems(mentionItems, trigger.query).map((item) => ({
      key: item.id,
      title: `${trigger.trigger}${item.label}`,
      description: item.description ?? mentionSectionTitle(trigger.trigger),
      insertText: `${trigger.trigger}${item.label} `,
    }));
  }, [trigger, surface, mentionItems]);

  const slashOptions = useMemo<SlashCommandOption[]>(() => {
    if (trigger?.kind !== 'command') return [];
    return popupItems.map((item) => ({
      key: item.key,
      command: item.title,
      description: item.description,
      badge: item.badge,
      query: trigger.query,
    }));
  }, [popupItems, trigger]);

  const syncTrigger = useCallback(() => {
    const element = textareaRef.current;
    if (!element) {
      setTrigger(null);
      return;
    }
    setTrigger(findComposerTrigger(element.value, element.selectionStart ?? element.value.length));
  }, [textareaRef]);

  const submit = useCallback(() => {
    if (disabled || busy || !value.trim()) return;
    onSend(value, attachments.length > 0 ? attachments : undefined);
    setValue('');
    setAttachments([]);
    setTrigger(null);
    setOpenMenu(null);
  }, [disabled, busy, value, attachments, onSend]);

  const addFiles = useCallback(
    async (files: FileList | File[], kind: ComposerAttachmentKind = 'file') => {
      if (disabled) return;
      const added = await attachmentsFromFileList(files, kind);
      if (added.length > 0) setAttachments((previous) => [...previous, ...added]);
    },
    [disabled],
  );

  const selectPopupItem = useCallback(
    (item: PopupItem) => {
      if (!trigger) return;
      const next = applyTriggerSelection(value, trigger, item.insertText);
      setValue(next.text);
      setTrigger(null);
      requestAnimationFrame(() => {
        const element = textareaRef.current;
        if (!element) return;
        element.focus();
        element.setSelectionRange(next.caret, next.caret);
        resize();
      });
    },
    [trigger, value, textareaRef, resize],
  );

  const handleSendOrStop = useCallback(() => {
    if (busy && onStop) {
      onStop();
      return;
    }
    submit();
  }, [busy, onStop, submit]);

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (trigger && popupItems.length > 0) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((index) => (index + 1) % popupItems.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((index) => (index - 1 + popupItems.length) % popupItems.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        selectPopupItem(popupItems[activeIndex] ?? popupItems[0]);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setTrigger(null);
        return;
      }
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (value.trim().startsWith('/')) {
        const [command, ...rest] = value.trim().split(/\s+/);
        if (onSubmitCommand?.(command, rest.join(' '))) {
          setValue('');
          setAttachments([]);
          setTrigger(null);
          return;
        }
      }
      submit();
    }
  };

  const handleValueChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setValue(event.target.value);
    const element = event.target;
    setTrigger(findComposerTrigger(element.value, element.selectionStart ?? element.value.length));
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (disabled) return;
    const files = Array.from(event.clipboardData?.files ?? []);
    if (files.length === 0) return;
    event.preventDefault();
    void addFiles(files, 'file');
  };

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    if (disabled || !hasFileTransfer(event.dataTransfer)) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    setIsDropTarget(true);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (disabled || !hasFileTransfer(event.dataTransfer)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (disabled || !hasFileTransfer(event.dataTransfer)) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDropTarget(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    if (disabled || !hasFileTransfer(event.dataTransfer)) return;
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsDropTarget(false);
    void addFiles(extractTransferFiles(event.dataTransfer), 'file');
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) void addFiles(files, 'file');
    event.target.value = '';
  };

  const handleFolderInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) void addFiles(files, 'folder');
    event.target.value = '';
  };

  const handleModeSelect = (nextMode: ComposerMode) => {
    setOpenMenu(null);
    if (mode === undefined) setInternalMode(nextMode);
    onModeChange?.(nextMode);
  };

  const handleModelSelect = (nextModelId: string) => {
    modelTouchedRef.current = true;
    setModelId(nextModelId);
    onModelChange?.(nextModelId);
    setOpenMenu(null);
  };

  const handleWorkspaceSelect = (nextWorkspaceId: string | null) => {
    if (workspaceId === undefined) setInternalWorkspaceId(nextWorkspaceId);
    onWorkspaceChange?.(nextWorkspaceId);
    setOpenMenu(null);
    setWorkspaceActionError(null);
  };

  const startSessionInWorkspace = useCallback(
    async (workspace: ComposerWorkspaceOption | null) => {
      setWorkspaceActionError(null);
      try {
        const sessionId = workspace ? await createSessionInWorkspace(workspace) : await createNewSession();
        navigate(`/chats/${sessionId}`, {
          state: workspace ? { workspaceId: workspace.id, workspacePath: workspace.path } : undefined,
        });
      } catch (createError) {
        const message = createError instanceof Error ? createError.message : String(createError);
        setWorkspaceActionError(message);
        if (workspace) {
          navigate(`/new?workspace=${encodeURIComponent(workspace.id)}`, {
            state: { workspaceId: workspace.id, workspacePath: workspace.path },
          });
        }
      }
    },
    [navigate],
  );

  const handleWorkspacePick = (workspace: ComposerWorkspaceOption) => {
    handleWorkspaceSelect(workspace.id);
    void startSessionInWorkspace(workspace);
  };

  const handleNewSessionInWorkspace = () => {
    const workspace = activeWorkspaceId
      ? fallbackWorkspaces.workspaces.find((option) => option.id === activeWorkspaceId) ?? {
          id: activeWorkspaceId,
          name: activeWorkspaceId,
        }
      : null;
    setOpenMenu(null);
    void startSessionInWorkspace(workspace);
  };

  const handleOpenFolderMenu = async () => {
    setOpenMenu(null);
    setWorkspaceActionError(null);
    const api = await loadWorkspacePickerApi();
    if (api?.pickLocalFolder && api.openPickerWorkspaceByPath) {
      try {
        const picked = await api.pickLocalFolder({ title: 'Open folder' });
        if (picked.path) {
          const opened = await api.openPickerWorkspaceByPath(picked.path);
          fallbackWorkspaces.reload();
          handleWorkspacePick({ id: opened.id, name: opened.name, path: opened.path });
          return;
        }
        if (picked.cancelled) return;
      } catch {
        // The native folder picker is unavailable; fall back to the workspace dialog below.
      }
    }
    if (WorkspacePickerDialog) setWorkspaceDialogOpen(true);
    else folderInputRef.current?.click();
  };

  const handleEnvironmentSelect = (nextEnvironmentId: string) => {
    setEnvironmentId(nextEnvironmentId);
    setOpenMenu(null);
    onEnvironmentChange?.(nextEnvironmentId);
  };

  const placeholderText = resolveComposerPlaceholder(activeMode, surface, placeholder);
  const selectedModel = modelOptions.find((option) => option.id === modelId) ?? modelOptions[0];
  const selectedModelLabel = selectedModel?.label ?? (modelCatalog.loading ? 'Loading models…' : 'No models configured');
  const selectedEnvironment = environmentOptions.find((option) => option.id === environmentId) ?? environmentOptions[0];
  const selectedWorkspace = fallbackWorkspaces.workspaces.find((workspace) => workspace.id === activeWorkspaceId);
  const WorkspacePickerDialog = workspaceDialogComponent;
  const canSend = !disabled && !busy && value.trim().length > 0;
  const stopping = busy && Boolean(onStop);
  const TriggerIcon = trigger ? TRIGGER_ICON[trigger.trigger] : PlusIcon;
  const isHomeSurface = surface === 'home';

  return (
    <div
      className={joinClassNames(
        'relative',
        isHomeSurface && 'in-data-[home-background]:home-glass-composer',
        className,
      )}
    >
      {isHomeSurface ? (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-large bg-muted in-data-[home-background]:home-glass-surface" />
      ) : null}
      <div className="relative z-raised has-[[data-rich-composer-typeahead-menu]]:z-popup">
        <div className="w-full pt-0" data-command-context="prompt-composer">
          <input ref={fileInputRef} type="file" multiple className="hidden" onChange={handleFileInputChange} tabIndex={-1} aria-hidden="true" />
          <input
            ref={(element) => {
              folderInputRef.current = element;
              if (element) {
                element.setAttribute('webkitdirectory', '');
                element.setAttribute('directory', '');
              }
            }}
            type="file"
            multiple
            className="hidden"
            onChange={handleFolderInputChange}
            tabIndex={-1}
            aria-hidden="true"
          />
          <div
            data-prompt-composer-v2=""
            data-command-context="prompt-composer"
            className={joinClassNames(
              'relative flex min-w-0 flex-col [min-inline-size:0]',
              'bg-default transition-[border-color] duration-100 rounded-large',
              composerBoxToneClass({ mode: activeMode, isFocusWithin, isRaised: isFocusWithin || isDropTarget, isDropTarget }),
              surface === 'home' && 'z-20',
              isFocusWithin && 'z-raised',
              disabled && 'bg-control-disabled',
            )}
            onFocus={() => setIsFocusWithin(true)}
            onBlur={(event) => {
              if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
              if ((event.relatedTarget as Element | null)?.closest?.('[data-composer-menu]')) return;
              setIsFocusWithin(false);
              setTrigger(null);
              dragDepthRef.current = 0;
              setIsDropTarget(false);
            }}
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            {isHomeSurface ? (
              <span data-invertocat-anchor="" aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-12" />
            ) : null}
            {trigger?.kind === 'command' ? (
              <SlashCommandMenu
                open
                options={slashOptions}
                activeIndex={activeIndex}
                onActiveIndexChange={setActiveIndex}
                onSelect={(option) => {
                  const item = popupItems.find((candidate) => candidate.key === option.key);
                  if (item) selectPopupItem(item);
                }}
                onClose={() => {
                  setTrigger(null);
                  requestAnimationFrame(() => textareaRef.current?.focus());
                }}
              />
            ) : trigger && popupItems.length > 0 ? (
              <ComposerMenu
                open
                onClose={() => setTrigger(null)}
                side="top"
                align="start"
                role="listbox"
                ariaLabel={mentionSectionTitle(trigger.trigger)}
                anchorWidth
                className="w-full max-w-[766px]"
              >
                <div className="flex items-center gap-1 px-2 pt-1.5 pb-1 text-caption font-medium text-muted">
                  <TriggerIcon size={12} />
                  <span>{mentionSectionTitle(trigger.trigger)}</span>
                </div>
                {popupItems.map((item, index) => (
                  <ComposerMenuItem
                    key={item.key}
                    role="option"
                    active={index === activeIndex}
                    ariaChecked={index === activeIndex}
                    leadingVisual={index === 0 ? <TriggerIcon size={16} /> : <span className="inline-block size-4" />}
                    description={item.description}
                    onPointerEnter={() => setActiveIndex(index)}
                    onSelect={() => selectPopupItem(item)}
                  >
                    <span className="font-mono">{item.title}</span>
                  </ComposerMenuItem>
                ))}
              </ComposerMenu>
            ) : null}

            {attachments.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 px-3 pt-2">
                {attachments.map((attachment) => (
                  <span
                    key={attachment.id}
                    className="flex h-6 max-w-60 min-w-0 shrink items-center gap-1 rounded-medium bg-control-transparent-hover pr-1 pl-2 text-body-small text-default"
                  >
                    {attachment.kind === 'folder' ? <FolderIcon size={12} /> : <FileIcon size={12} />}
                    <span className="truncate">{attachment.name}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${attachment.name}`}
                      className="flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-muted hover:text-default"
                      onClick={() => setAttachments((previous) => previous.filter((item) => item.id !== attachment.id))}
                    >
                      <CloseIcon size={10} />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}

            <div className="group/box-row relative grid min-h-0 min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-end gap-1 px-2 py-1.5 [&>[data-box-start]]:col-start-1 [&>[data-prompt-composer-trailing-actions]]:col-start-3 [&[data-stacked]>[data-box-start]]:row-start-2 [&[data-stacked]>[data-prompt-composer-trailing-actions]]:row-start-2">
              <div data-box-start="" className="relative mr-0.5 flex h-7 shrink-0 items-center self-end">
                <button
                  type="button"
                  aria-label={ADD_CONTEXT_LABEL}
                  aria-haspopup="menu"
                  aria-expanded={openMenu === 'add'}
                  disabled={disabled}
                  onClick={() => setOpenMenu(openMenu === 'add' ? null : 'add')}
                  className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-muted hover:bg-control-transparent-hover hover:text-default focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <PlusIcon size={16} />
                </button>
                <ComposerMenu open={openMenu === 'add'} onClose={() => setOpenMenu(null)} side="top" align="start" ariaLabel={ADD_CONTEXT_LABEL} className="w-48">
                  <ComposerMenuItem leadingVisual={<FileIcon size={16} />} onSelect={() => {
                    setOpenMenu(null);
                    fileInputRef.current?.click();
                  }}>
                    {ADD_MENU_FILES}
                  </ComposerMenuItem>
                  <ComposerMenuItem leadingVisual={<FolderIcon size={16} />} onSelect={() => {
                    setOpenMenu(null);
                    folderInputRef.current?.click();
                  }}>
                    {ADD_MENU_FOLDER}
                  </ComposerMenuItem>
                </ComposerMenu>
              </div>

              <div className="relative col-start-2 row-start-1 min-w-0 flex-1 cursor-text self-center group-data-stacked/box-row:col-span-full">
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={value}
                  disabled={disabled}
                  autoFocus={autoFocus}
                  onChange={handleValueChange}
                  onKeyDown={handleTextareaKeyDown}
                  onKeyUp={syncTrigger}
                  onClick={syncTrigger}
                  onSelect={syncTrigger}
                  onPaste={handlePaste}
                  aria-label={placeholderText}
                  aria-describedby={hintId}
                  className="block w-full resize-none border-0 bg-transparent px-1 py-1 text-body-medium text-default outline-none disabled:cursor-not-allowed disabled:text-control-disabled"
                />
                {value.length === 0 ? (
                  <div className="pointer-events-none absolute top-1 right-2 left-1 truncate text-body-medium text-control-placeholder select-none group-data-stacked/box-row:left-2">
                    {placeholderText}
                  </div>
                ) : null}
              </div>

              <div data-prompt-composer-trailing-actions="" className="ml-auto flex h-7 shrink-0 items-center self-end gap-2 pl-1">
                <div data-prompt-composer-input-actions="" className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={stopping ? STOP_LABEL : SEND_LABEL}
                    title={stopping ? STOP_LABEL : hintText}
                    disabled={disabled || (busy ? !onStop : !canSend)}
                    onClick={handleSendOrStop}
                    className={joinClassNames(
                      'group relative flex shrink-0 cursor-default select-none items-center justify-center rounded-full border border-transparent text-on-emphasis transition-[background-color,color,border-color,box-shadow,filter] duration-150 focus-visible:z-raised focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50',
                      'size-7 bg-transparent',
                    )}
                  >
                    <span
                      style={{ backgroundColor: 'var(--bgColor-emphasis, #25292e)', color: 'var(--fgColor-onEmphasis, #fff)' }}
                      className={joinClassNames(
                        'flex items-center justify-center shrink-0 rounded-full text-on-emphasis shadow-button-default-rest group-disabled:shadow-none group-aria-disabled:shadow-none size-6',
                        stopping
                          ? 'transition-colors duration-150 motion-reduce:transition-none group-active:duration-0 bg-emphasis group-hover:bg-neutral-emphasis group-active:bg-emphasis'
                          : 'transition-[filter] duration-150 motion-reduce:transition-none group-hover:brightness-125 group-active:brightness-110 group-active:duration-0 group-disabled:brightness-100 group-aria-disabled:brightness-100 will-change-[filter] bg-emphasis',
                      )}
                    >
                      {stopping ? (
                        <span className="size-2 rounded-[1.5px] bg-current forced-colors:bg-[ButtonText] forced-colors:forced-color-adjust-none" />
                      ) : (
                        <ArrowUpIcon size={16} />
                      )}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

        {showFooter ? (
          <div
            className="relative grid overflow-visible transition-[grid-template-rows,opacity] duration-200 ease-out"
            style={{ gridTemplateRows: '1fr', opacity: 1 }}
          >
            <div className="min-h-0 min-w-0">
          <div className="flex items-center justify-between gap-2 pt-1 pb-[5px] pr-2 pl-2">
            <div className="flex min-w-0 items-center gap-1">
              {footerStart ?? (
                <>
                  {workspacePicker ?? (
                    <div className="relative">
                      <button
                        type="button"
                        data-testid="composer-workspace-button"
                        aria-label={`Workspace: ${selectedWorkspace?.name ?? 'New session'}`}
                        aria-haspopup="menu"
                        aria-expanded={openMenu === 'workspace'}
                        onClick={() => setOpenMenu(openMenu === 'workspace' ? null : 'workspace')}
                        className="flex h-7 max-w-48 cursor-pointer items-center gap-1 rounded-medium border-0 bg-transparent px-2 text-body-small text-default hover:bg-control-transparent-hover focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
                      >
                        <FolderIcon size={16} />
                        <span className="truncate">{selectedWorkspace?.name ?? 'New session'}</span>
                      </button>
                      <ComposerMenu
                        open={openMenu === 'workspace'}
                        onClose={() => setOpenMenu(null)}
                        side="top"
                        align="start"
                        ariaLabel="Workspace"
                        className="w-72"
                      >
                        <ComposerMenuItem
                          role="menuitemradio"
                          ariaChecked={!activeWorkspaceId}
                          active={!activeWorkspaceId}
                          leadingVisual={!activeWorkspaceId ? <CheckIcon size={16} /> : <span className="inline-block size-3.5" />}
                          onSelect={() => handleWorkspaceSelect(null)}
                        >
                          New session
                        </ComposerMenuItem>
                        <WorkspaceSwitcherMenu
                          workspaces={fallbackWorkspaces.workspaces}
                          activeWorkspaceId={activeWorkspaceId}
                          loading={fallbackWorkspaces.loading}
                          error={fallbackWorkspaces.error}
                          actionError={workspaceActionError}
                          onSelectWorkspace={handleWorkspacePick}
                          onNewSessionInWorkspace={handleNewSessionInWorkspace}
                          onBrowseFolders={() => {
                            setOpenMenu(null);
                            if (WorkspacePickerDialog) setWorkspaceDialogOpen(true);
                            else folderInputRef.current?.click();
                          }}
                        />
                        <div className="my-1 border-t border-muted" role="separator" />
                        <ComposerMenuItem
                          leadingVisual={<FolderIcon size={16} />}
                          onSelect={() => void handleOpenFolderMenu()}
                        >
                          Open folder…
                        </ComposerMenuItem>
                      </ComposerMenu>
                      {WorkspacePickerDialog ? (
                        <WorkspacePickerDialog
                          open={workspaceDialogOpen}
                          value={activeWorkspaceId ?? null}
                          onClose={() => setWorkspaceDialogOpen(false)}
                          onSelect={(workspace) => handleWorkspacePick(workspace)}
                        />
                      ) : null}
                    </div>
                  )}
                  {environmentOptions.length > 0 ? (
                    <div className="relative">
                      <button
                        type="button"
                        aria-label={`Environment: ${selectedEnvironment?.label ?? ''}`}
                        aria-haspopup="menu"
                        aria-expanded={openMenu === 'environment'}
                        onClick={() => setOpenMenu(openMenu === 'environment' ? null : 'environment')}
                        className="flex h-7 cursor-pointer items-center gap-1 rounded-medium border-0 bg-transparent px-2 text-body-small text-default hover:bg-control-transparent-hover focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
                      >
                        <MonitorIcon size={16} />
                        <span className="truncate">{selectedEnvironment?.label}</span>
                      </button>
                      <ComposerMenu open={openMenu === 'environment'} onClose={() => setOpenMenu(null)} side="top" align="start" ariaLabel="Environment" className="w-64">
                        {environmentOptions.map((option) => (
                          <ComposerMenuItem
                            key={option.id}
                            role="menuitemradio"
                            ariaChecked={option.id === environmentId}
                            active={option.id === environmentId}
                            description={option.description}
                            leadingVisual={option.id === environmentId ? <CheckIcon size={16} /> : <span className="inline-block size-3.5" />}
                            onSelect={() => handleEnvironmentSelect(option.id)}
                          >
                            {option.label}
                          </ComposerMenuItem>
                        ))}
                      </ComposerMenu>
                    </div>
                  ) : null}
                  <div className="relative">
                    <button
                      type="button"
                      aria-label={`Repository: ${repositoryLabel}`}
                      aria-haspopup="menu"
                      className="flex h-7 cursor-pointer items-center gap-1 rounded-medium border-0 bg-transparent px-2 text-body-small text-default hover:bg-control-transparent-hover focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
                    >
                      <CommentIcon size={16} />
                      <span className="truncate">{repositoryLabel}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
            <div className="ml-auto flex max-w-full items-center justify-end gap-1">
              <div className="relative">
                <button
                  type="button"
                  data-testid="composer-model-button"
                  aria-label={`Model: ${selectedModelLabel}`}
                  aria-haspopup="menu"
                  aria-expanded={openMenu === 'model'}
                  onClick={() => setOpenMenu(openMenu === 'model' ? null : 'model')}
                  className="flex h-7 max-w-64 cursor-pointer items-center gap-1 rounded-medium border-0 bg-transparent px-2 text-body-small text-default hover:bg-control-transparent-hover focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
                >
                  <ModelChipIcon size={16} />
                  <span className="truncate">{selectedModelLabel}</span>
                </button>
                <ComposerMenu open={openMenu === 'model'} onClose={() => setOpenMenu(null)} side="top" align="end" ariaLabel="Model" className="w-64">
                  {modelCatalog.loading ? <MenuNote>Loading models…</MenuNote> : null}
                  {!modelCatalog.loading && modelCatalog.error ? <MenuNote tone="danger">{modelCatalog.error}</MenuNote> : null}
                  {!modelCatalog.loading && !modelCatalog.error && modelOptions.length === 0 ? (
                    <>
                      <MenuNote>No models configured. Add an API key in Settings → Model providers.</MenuNote>
                      {onOpenSettings ? (
                        <ComposerMenuItem leadingVisual={<ModelChipIcon size={16} />} onSelect={() => { setOpenMenu(null); onOpenSettings(); }}>
                          Open Settings
                        </ComposerMenuItem>
                      ) : null}
                    </>
                  ) : null}
                  {!modelCatalog.loading && modelCatalog.error ? (
                    <ComposerMenuItem leadingVisual={<ModelChipIcon size={16} />} onSelect={() => modelCatalog.reload()}>
                      Retry
                    </ComposerMenuItem>
                  ) : null}
                  {modelOptions.map((option) => (
                    <ComposerMenuItem
                      key={option.id}
                      role="menuitemradio"
                      ariaChecked={option.id === modelId}
                      active={option.id === modelId}
                      description={option.description ?? option.providerName}
                      leadingVisual={option.id === modelId ? <CheckIcon size={16} /> : <span className="inline-block size-3.5" />}
                      onSelect={() => handleModelSelect(option.id)}
                    >
                      {option.label}
                    </ComposerMenuItem>
                  ))}
                </ComposerMenu>
              </div>
              <div className="relative">
                <button
                  type="button"
                  aria-label={`Mode: ${MODE_LABELS[activeMode]}`}
                  aria-haspopup="menu"
                  aria-expanded={openMenu === 'mode'}
                  onClick={() => setOpenMenu(openMenu === 'mode' ? null : 'mode')}
                  className="flex h-7 cursor-pointer items-center gap-1 rounded-medium border-0 bg-transparent px-2 text-body-small text-default hover:bg-control-transparent-hover focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
                >
                  <span className="truncate">{MODE_LABELS[activeMode]}</span>
                </button>
                <ComposerMenu open={openMenu === 'mode'} onClose={() => setOpenMenu(null)} side="top" align="end" ariaLabel="Mode" className="w-64">
                  {MODE_ORDER.map((modeOption) => (
                    <ComposerMenuItem
                      key={modeOption}
                      role="menuitemradio"
                      ariaChecked={modeOption === activeMode}
                      active={modeOption === activeMode}
                      description={MODE_DESCRIPTIONS[modeOption]}
                      leadingVisual={modeOption === activeMode ? <CheckIcon size={16} /> : <span className="inline-block size-3.5" />}
                      onSelect={() => handleModeSelect(modeOption)}
                    >
                      {MODE_LABELS[modeOption]}
                    </ComposerMenuItem>
                  ))}
                </ComposerMenu>
              </div>
            </div>
          </div>
            </div>
          </div>
        ) : null}

        {error ? (
          <p role="alert" data-testid="composer-error" className="mt-1 px-2 text-body-small text-danger">
            {error}
          </p>
        ) : null}

        <span id={hintId} className="sr-only">
          {hintText}
        </span>
        </div>
      </div>
    </div>
  );
}

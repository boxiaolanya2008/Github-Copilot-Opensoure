import type { ComponentType, ReactNode } from 'react';
import type { PaletteItem, PalettePage } from './CommandPalette';

export interface CommandChoiceOption {
  value: string;
  label: string;
  icon?: ComponentType<{ size?: number; className?: string }>;
  keywords: string[];
}

export interface CommandChoice {
  arg: string;
  prompt: string;
  title: string;
  current?: string;
  options: CommandChoiceOption[];
}

export interface CommandMenuEntry {
  command: string;
  unavailableReason: string | null;
  select: () => void;
}

export interface CommandMenuPresentation {
  key?: string;
  icon?: ComponentType<{ size?: number; className?: string }>;
  title: string;
  className?: string;
  variant?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
}

export function getCommandMenuActionProps(entry: CommandMenuEntry): {
  disabled: boolean;
  onClick: () => void;
  'data-command': string;
} {
  return {
    disabled: entry.unavailableReason !== null,
    onClick: entry.select,
    'data-command': entry.command,
  };
}

const MENU_ITEM_CLASS =
  'group relative flex w-full min-w-0 cursor-default items-center gap-2 rounded-medium px-2 py-1.5 text-left text-body-ui text-default outline-none data-highlighted:bg-control-transparent-active disabled:opacity-60';

interface CommandMenuRowProps {
  presentation: CommandMenuPresentation;
  entry: CommandMenuEntry | null | undefined;
}

function CommandMenuRow({ presentation, entry }: CommandMenuRowProps) {
  if (!entry) return null;
  const { key, icon: Icon, title, className, variant, ...aria } = presentation;
  const actionProps = getCommandMenuActionProps(entry);
  return (
    <button
      key={key}
      type="button"
      role="menuitem"
      {...aria}
      data-variant={variant}
      className={[MENU_ITEM_CLASS, className].filter(Boolean).join(' ')}
      {...actionProps}
    >
      {Icon ? (
        <span className="flex shrink-0 items-center justify-center" aria-hidden="true">
          <Icon size={16} />
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate">{title}</span>
        {entry.unavailableReason ? (
          <span className="min-w-0 text-caption text-muted truncate">{entry.unavailableReason}</span>
        ) : null}
      </span>
    </button>
  );
}

export function CommandMenuItem({
  entry,
  ...presentation
}: CommandMenuPresentation & { entry: CommandMenuEntry | null | undefined }) {
  return <CommandMenuRow entry={entry} presentation={presentation} />;
}

export function CommandMenuButton({
  entry,
  ...presentation
}: CommandMenuPresentation & { entry: CommandMenuEntry | null | undefined }) {
  return <CommandMenuRow entry={entry} presentation={presentation} />;
}

export function buildCommandChoicePage(commandId: string, choice: CommandChoice): PalettePage {
  return {
    id: `command-${commandId}`,
    placeholder: `${choice.prompt}…`,
    dynamic: true,
    items: [
      {
        value: choice.title,
        items: choice.options.map((option) => {
          const Icon = option.icon;
          const item: PaletteItem = {
            id: `command-${commandId}:${option.value}`,
            label: option.label,
            value: option.keywords.join(' '),
            icon: Icon ? <Icon size={16} className="text-muted" /> : undefined,
            commandId,
            hint:
              option.value === choice.current ? (
                <span className="text-muted text-body-small">Active</span>
              ) : undefined,
          };
          return item;
        }),
      },
    ],
  };
}

export function buildDynamicCommandPage(commandId: string, title: string, renderBody: (value: string) => ReactNode): PalettePage {
  return {
    id: `command-${commandId}`,
    placeholder: `${title}…`,
    dynamic: true,
    hasCustomBody: true,
    renderBody,
  };
}

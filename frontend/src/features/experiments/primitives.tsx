import {
  createContext,
  forwardRef,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ComponentType,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export type LabelVariant =
  | 'default'
  | 'success'
  | 'danger'
  | 'attention'
  | 'accent'
  | 'outline'
  | 'frosted'
  | 'rainbow';

const LABEL_BASE = 'inline-flex h-5 items-center justify-center gap-1 align-middle rounded-full px-1.5 text-badge font-semibold';

const LABEL_VARIANTS: Record<LabelVariant, string> = {
  default: 'border border-muted bg-muted text-muted',
  success: 'border border-success-muted bg-success-muted text-success',
  danger: 'border border-danger-muted bg-danger-muted text-danger',
  attention: 'border border-attention-muted bg-attention-muted text-attention',
  accent: 'border border-accent-muted bg-accent-muted text-accent',
  outline: 'border border-muted text-muted',
  frosted: 'h-[18px] bg-default/80 text-muted backdrop-blur-sm',
  rainbow: 'border text-muted label-rainbow',
};

export interface LabelProps {
  variant?: LabelVariant;
  icon?: ComponentType<{ size?: number; className?: string }>;
  className?: string;
  id?: string;
  children?: ReactNode;
}

export function Label({ variant = 'default', icon: Icon, className, id, children }: LabelProps) {
  return (
    <span id={id} className={cx(LABEL_BASE, LABEL_VARIANTS[variant], className)}>
      {Icon ? <Icon size={12} className="shrink-0" /> : null}
      {children}
    </span>
  );
}

export type SwitchSize = 'compact' | 'small' | 'medium';

const SWITCH_TRACK_BASE =
  'border-overlay rounded-full data-checked:active:bg-muted relative flex p-0.5 from-[var(--true-color-blue)] to-(--switch-track-off) bg-linear-to-r from-35% to-65% bg-size-[10rem_100%] bg-position-[100%_0%] bg-no-repeat outline-borderColor-rest outline-1 -outline-offset-1 transition-[background-position] duration-125 ease-[cubic-bezier(0.26,0.75,0.38,0.45)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default active:outline-controlTrack-bg-active data-checked:outline-[var(--true-color-blue)] data-checked:bg-position-[0%_0%] appearance-none cursor-default data-disabled:cursor-not-allowed data-disabled:opacity-60 _track_corq5_1';

const SWITCH_TRACK_SIZES: Record<SwitchSize, string> = {
  compact: 'h-4 w-[30px]',
  small: 'h-5 w-10',
  medium: 'h-6 w-12',
};

const SWITCH_THUMB_SIZES: Record<SwitchSize, string> = {
  compact: 'w-4 data-checked:translate-x-[10px]',
  small: 'w-6 data-checked:translate-x-[12px]',
  medium: 'w-8 data-checked:translate-x-[12px]',
};

const SWITCH_ON_INDICATOR_SIZES: Record<SwitchSize, string> = {
  compact: 'left-1.5 h-2',
  small: 'left-[7px] h-2.5',
  medium: 'left-[7px] h-3',
};

const SWITCH_OFF_INDICATOR_SIZES: Record<SwitchSize, string> = {
  compact: 'size-1.5',
  small: 'size-2',
  medium: 'size-2.5',
};

export interface SwitchProps {
  label: string;
  checked: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  size?: SwitchSize;
  className?: string;
}

export function Switch({ label, checked, onCheckedChange, disabled, size = 'small', className }: SwitchProps) {
  return (
    <span className="inline-flex cursor-default items-center gap-2 align-middle select-none">
      <span aria-hidden="true" data-switch-state-label className="w-6 shrink-0 text-right text-body-small font-medium text-default _stateLabel_corq5_24">
        {checked ? 'On' : 'Off'}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-disabled={disabled || undefined}
        data-checked={checked || undefined}
        data-disabled={disabled || undefined}
        data-size={size}
        disabled={disabled}
        className={cx(SWITCH_TRACK_BASE, SWITCH_TRACK_SIZES[size], className)}
        onClick={() => {
          if (disabled) return;
          onCheckedChange?.(!checked);
        }}
      >
        <span className="sr-only" role="presentation">
          {label}
        </span>
        <span aria-hidden="true" data-switch-on-indicator className={cx('pointer-events-none absolute top-1/2 z-1 w-0.5 -translate-y-1/2 rounded-full bg-light _onIndicator_corq5_22', SWITCH_ON_INDICATOR_SIZES[size])} />
        <span aria-hidden="true" data-switch-off-indicator className={cx('pointer-events-none absolute top-1/2 right-1 z-1 -translate-y-1/2 rounded-full border border-control-emphasis _offIndicator_corq5_23', SWITCH_OFF_INDICATOR_SIZES[size])} />
        <span
          className={cx(
            'border-overlay rounded-full h-full bg-light border-control-rest border-1 transition-transform duration-150 data-checked:border-[var(--background-color-light)] _thumb_corq5_2',
            SWITCH_THUMB_SIZES[size],
          )}
          data-checked={checked || undefined}
          data-size={size}
          data-thumb
        />
      </button>
    </span>
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'primary' | 'invisible' | 'danger';
  size?: 'small' | 'medium';
  leadingVisual?: ReactNode;
  className?: string;
}

const BUTTON_SIZES: Record<'small' | 'medium', string> = {
  small: 'h-7 px-2 text-body-small',
  medium: 'h-8 px-3 text-body-ui leading-body-ui',
};

const BUTTON_VARIANTS: Record<'default' | 'primary' | 'invisible' | 'danger', string> = {
  default: 'border border-muted bg-muted text-default hover:bg-control-transparent-hover',
  primary: 'border border-transparent bg-accent-emphasis text-on-emphasis',
  invisible: 'border border-transparent text-muted hover:text-default hover:bg-control-transparent-hover',
  danger: 'border border-danger-muted bg-danger-muted text-danger',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'default', size = 'medium', leadingVisual, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled}
      className={cx(
        'inline-flex items-center justify-center gap-1 rounded-medium font-medium focus-visible:outline-2 focus-visible:outline-focus-default disabled:opacity-60',
        BUTTON_SIZES[size],
        BUTTON_VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      {leadingVisual}
      {children}
    </button>
  );
});

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  'aria-label': string;
  description?: string;
  icon: ReactNode;
  size?: 'small' | 'medium';
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, size = 'small', className, description, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      title={description}
      className={cx(
        'inline-flex items-center justify-center rounded-medium border border-transparent text-muted hover:text-default hover:bg-control-transparent-hover focus-visible:outline-2 focus-visible:outline-focus-default disabled:opacity-60',
        size === 'small' ? 'size-7' : 'size-8',
        className,
      )}
      {...rest}
    >
      {icon}
    </button>
  );
});

export interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  leadingVisual?: ReactNode;
}

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(function TextInput(
  { leadingVisual, className, ...rest },
  ref,
) {
  return (
    <span
      className={cx(
        'flex w-full items-center gap-1.5 rounded-medium border border-muted bg-default px-2 h-7 text-body-small text-default focus-within:outline-2 focus-within:outline-focus-default',
        className,
      )}
    >
      {leadingVisual ? <span className="pointer-events-none flex shrink-0 items-center text-muted">{leadingVisual}</span> : null}
      <input ref={ref} className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-control-placeholder" {...rest} />
    </span>
  );
});

export interface SettingsRowProps {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  onClickTitle?: () => void;
  controlAlignment?: 'center' | 'start';
  className?: string;
  headingProps?: Record<string, unknown>;
}

export function SettingsRow({ title, description, children, onClickTitle, controlAlignment = 'center' }: SettingsRowProps) {
  const descriptionId = useId();
  const titleClass = 'text-body-ui leading-body-ui font-semibold text-default';
  return (
    <div
      className={cx(
        'flex flex-col gap-2 @md:flex-row @md:justify-between @md:gap-4',
        controlAlignment === 'start' ? '@md:items-start' : '@md:items-center',
      )}
      data-settings-row=""
    >
      <div className={cx('min-w-0 flex-1', onClickTitle && 'select-none')} onClick={onClickTitle}>
        <h3 className={titleClass}>{title}</h3>
        {description ? (
          <p className="mt-0.5 text-body-ui text-muted" id={descriptionId}>
            {description}
          </p>
        ) : null}
      </div>
      <div className="shrink-0">{typeof children === 'function' ? (children as (id: string) => ReactNode)(descriptionId) : children}</div>
    </div>
  );
}

export interface SettingsMeta {
  id: string;
  title: string;
  description?: string;
  keywords?: string;
}

export interface SettingsSectionProps {
  meta: SettingsMeta;
  children?: ReactNode;
  control?: ReactNode;
  onClickHeading?: () => void;
  renderHeader?: boolean;
  className?: string;
}

export function SettingsSection({ meta, children, control, onClickHeading, renderHeader = true, className }: SettingsSectionProps) {
  return (
    <section data-section-id={meta.id} className={className}>
      {renderHeader ? (
        <SettingsRow title={meta.title} description={meta.description} onClickTitle={onClickHeading}>
          {control}
        </SettingsRow>
      ) : null}
      {children}
    </section>
  );
}

export function EmptyState({
  size = 'medium',
  border = true,
  className,
  children,
}: {
  size?: 'small' | 'medium';
  border?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      data-size={size}
      className={cx(
        'group flex flex-col items-center justify-center w-full col-span-full text-center text-muted',
        size === 'small' ? 'min-h-40 py-6 px-4' : 'min-h-60 py-8 px-8',
        border && 'border border-default',
        size === 'small' && border && 'pb-8',
        size === 'medium' && border && 'pb-10',
        className,
      )}
    >
      <div className="flex w-full max-w-2xl flex-col items-center justify-center">{children}</div>
    </div>
  );
}

export function EmptyStateIcon({
  icon: Icon,
  className,
}: {
  icon: ComponentType<{ className?: string }>;
  className?: string;
}) {
  return (
    <div className={cx('mb-3 text-muted group-data-[size=small]:mb-2', className)} aria-hidden="true">
      <Icon className="size-6 group-data-[size=small]:size-5" />
    </div>
  );
}

export function EmptyStateTitle({ children, className }: { children?: ReactNode; className?: string }) {
  return <h3 className={cx('font-semibold text-default text-title-small group-data-[size=small]:text-body-medium', className)}>{children}</h3>;
}

export function EmptyStateDescription({ children, className }: { children?: ReactNode; className?: string }) {
  return <p className={cx('mt-1.5 text-muted group-data-[size=small]:mt-1 text-body-ui group-data-[size=small]:text-body-small', className)}>{children}</p>;
}

export function EmptyStateActions({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div
      className={cx(
        'mt-4 flex gap-2 group-data-[size=small]:mt-3 group-data-[size=small]:[&_button]:h-7 group-data-[size=small]:[&_button]:px-2 group-data-[size=small]:[&_button]:text-body-small',
        className,
      )}
    >
      {children}
    </div>
  );
}

export interface SegmentedControlProps<T extends string> {
  value?: T;
  defaultValue?: T;
  onChange?: (value: T) => void;
  'aria-label'?: string;
  size?: 'small' | 'medium';
  activationMode?: 'automatic' | 'manual';
  className?: string;
  children?: ReactNode;
}

interface SegmentedContextValue {
  selectedId: string | undefined;
  activationMode: 'automatic' | 'manual';
  onSelect: (value: string) => void;
}

const SegmentedContext = createContext<SegmentedContextValue | null>(null);

export function SegmentedControl<T extends string>({
  value,
  defaultValue,
  onChange,
  size = 'medium',
  activationMode = 'automatic',
  className,
  children,
  ...rest
}: SegmentedControlProps<T>) {
  const [internal, setInternal] = useState<string>(defaultValue ?? '');
  const selected = value ?? internal;
  const select = (next: T) => {
    if (value === undefined) setInternal(next);
    onChange?.(next);
  };
  return (
    <SegmentedContext.Provider value={{ selectedId: selected, activationMode, onSelect: (next) => select(next as T) }}>
      <div
        role="tablist"
        data-segmented-pills=""
        className={cx(
          'inline-flex items-center gap-1 rounded-medium border border-muted bg-muted p-0.5',
          size === 'small' && 'text-body-small',
          className,
        )}
        {...rest}
      >
        {children}
      </div>
    </SegmentedContext.Provider>
  );
}

export function SegmentedControlItem<T extends string>({
  value,
  children,
  className,
}: {
  value: T;
  children?: ReactNode;
  className?: string;
}) {
  const context = useContext(SegmentedContext);
  if (!context) throw new Error('SegmentedControlItem must be used within SegmentedControl');
  const selected = context.selectedId === value;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      data-value={value}
      data-selected={selected || undefined}
      onClick={() => context.onSelect(value)}
      className={cx(
        'rounded-small px-2 py-1 text-body-small font-medium text-muted',
        selected ? 'bg-default text-default' : 'hover:text-default',
        className,
      )}
    >
      {children}
    </button>
  );
}

export function CollapsibleTrigger({
  expanded,
  onToggle,
  children,
  controls,
  className,
}: {
  expanded: boolean;
  onToggle: () => void;
  children: ReactNode;
  controls?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-controls={controls}
      onClick={onToggle}
      className={cx('inline-flex items-center', className)}
    >
      {children}
    </button>
  );
}

export function CollapsiblePanel({
  expanded,
  id,
  className,
  children,
}: {
  expanded: boolean;
  id?: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div id={id} hidden={!expanded} className={className}>
      {children}
    </div>
  );
}

export interface PopoverMenuItem {
  key: string;
  label: ReactNode;
  onSelect: () => void;
  checked?: boolean;
  role?: 'menuitem' | 'menuitemradio' | 'menuitemcheckbox';
}

export function PopoverMenu({
  trigger,
  items,
  align = 'end',
}: {
  trigger: (props: { open: boolean; toggle: () => void; id: string }) => ReactNode;
  items: PopoverMenuItem[];
  align?: 'start' | 'end';
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      {trigger({ open, toggle: () => setOpen((value) => !value), id: menuId })}
      {open ? (
        <div
          id={menuId}
          role="menu"
          className={cx(
            'absolute top-full z-context-menu mt-1 min-w-48 surface-floating rounded-medium border border-muted p-1 text-body-ui text-default',
            align === 'end' ? 'right-0' : 'left-0',
          )}
        >
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              role={item.role ?? 'menuitem'}
              aria-checked={item.role === 'menuitemradio' ? Boolean(item.checked) : undefined}
              className="flex w-full items-center gap-2 rounded-small px-2 py-1 text-left text-body-ui text-default hover:bg-control-transparent-hover"
              onClick={() => {
                item.onSelect();
                setOpen(false);
              }}
            >
              <span className="flex size-3.5 shrink-0 items-center justify-center text-muted">{item.checked ? '✓' : null}</span>
              <span className="min-w-0 flex-1">{item.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}


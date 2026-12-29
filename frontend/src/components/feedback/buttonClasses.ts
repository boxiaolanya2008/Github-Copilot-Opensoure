export type FeedbackButtonVariant = 'default' | 'primary' | 'danger' | 'emphasis' | 'invisible' | 'link';
export type FeedbackButtonSize = 'small' | 'medium' | 'large';

export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

const BUTTON_BASE = [
  'group',
  'relative select-none cursor-default',
  'rounded-medium',
  'font-semibold align-middle transition-[background-color,color,border-color,box-shadow] duration-150',
  'disabled:cursor-not-allowed aria-disabled:cursor-not-allowed data-[disabled]:cursor-not-allowed',
  'focus-visible:outline-focus-default focus-visible:outline-2 focus-visible:-outline-offset-1',
  'focus:z-raised',
  'flex items-stretch',
].join(' ');

const FOCUS_RING = 'focus-visible:outline-offset-2! focus-visible:ring-2 focus-visible:ring-[color:var(--background-color-surface)]';

const BUTTON_VARIANTS: Record<FeedbackButtonVariant, string> = {
  default: [
    'text-button-default-rest hover:text-button-default-hover active:text-button-default-active disabled:text-button-default-disabled aria-disabled:text-button-default-disabled shadow-button-default-rest disabled:shadow-none aria-disabled:shadow-none',
    '[background-clip:var(--button-default-background-clip,border-box)] bg-button-default-rest hover:bg-button-default-hover active:bg-button-default-active disabled:bg-button-default-disabled aria-disabled:bg-button-default-disabled',
    'border border-button-default-rest hover:border-button-default-hover active:border-button-default-active disabled:border-button-default-disabled aria-disabled:border-button-default-disabled',
    '**:data-[component="leadingVisual"]:text-muted **:data-[component="trailingVisual"]:text-muted',
  ].join(' '),
  primary: [
    'text-button-primary-rest disabled:text-button-primary-disabled aria-disabled:text-button-primary-disabled shadow-button-default-rest disabled:shadow-none aria-disabled:shadow-none',
    'bg-button-primary-rest hover:bg-button-primary-hover active:bg-button-primary-active disabled:bg-button-primary-disabled aria-disabled:bg-button-primary-disabled',
    'border border-button-primary-rest hover:border-button-primary-hover active:border-button-primary-active disabled:border-button-primary-disabled aria-disabled:border-button-primary-disabled',
    FOCUS_RING,
  ].join(' '),
  danger: [
    'text-button-danger-rest hover:text-button-danger-hover active:text-button-danger-active disabled:text-button-danger-disabled aria-disabled:text-button-danger-disabled shadow-button-default-rest disabled:shadow-none aria-disabled:shadow-none',
    'bg-button-danger-rest hover:bg-button-danger-hover active:bg-button-danger-active disabled:bg-button-danger-disabled aria-disabled:bg-button-danger-disabled',
    'border border-button-danger-rest hover:border-button-danger-hover active:border-button-danger-active disabled:border-button-default-disabled aria-disabled:border-button-default-disabled',
    FOCUS_RING,
  ].join(' '),
  emphasis: [
    'text-on-emphasis shadow-button-default-rest disabled:shadow-none aria-disabled:shadow-none',
    'bg-emphasis border border-transparent',
    'motion-safe:transition-[background-color,color,border-color,box-shadow,filter] hover:brightness-125 active:brightness-110 active:duration-0',
    'disabled:opacity-50 disabled:brightness-100 aria-disabled:opacity-50 aria-disabled:brightness-100',
    FOCUS_RING,
  ].join(' '),
  invisible: [
    'text-button-invisible-rest hover:text-button-invisible-hover active:text-button-invisible-active disabled:text-button-invisible-disabled aria-disabled:text-button-invisible-disabled',
    'bg-button-invisible-rest hover:bg-button-invisible-hover active:bg-button-invisible-active disabled:bg-button-invisible-disabled aria-disabled:bg-button-invisible-disabled',
    'border border-button-invisible-rest hover:border-button-invisible-hover disabled:border-button-invisible-disabled aria-disabled:border-button-invisible-disabled',
    '**:data-[component="leadingVisual"]:text-muted **:data-[component="trailingVisual"]:text-muted',
  ].join(' '),
  link: 'show-underlines-target text-link hover:underline active:text-button-link-active disabled:text-disabled aria-disabled:text-disabled',
};

const BUTTON_SIZES: Record<FeedbackButtonSize, string> = {
  small: 'text-body-small h-7 px-2',
  medium: 'text-body-ui leading-body-ui h-8 px-3',
  large: 'text-body-medium leading-body-medium h-10 px-4',
};

export interface ButtonClassNameOptions {
  variant?: FeedbackButtonVariant;
  size?: FeedbackButtonSize;
  block?: boolean;
  truncate?: boolean;
  className?: string;
}

export function buttonClassName(options: ButtonClassNameOptions = {}): string {
  const { variant = 'default', size = 'medium', block = false, truncate = false, className } = options;
  return cx(
    BUTTON_BASE,
    BUTTON_VARIANTS[variant],
    BUTTON_SIZES[size],
    block ? 'w-full' : 'w-auto',
    truncate ? 'min-w-0' : 'min-w-fit',
    className,
  );
}

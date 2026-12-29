export type MediaBackground = 'auto' | 'light' | 'dark' | 'checkerboard';

export interface MediaBackgroundOption {
  value: MediaBackground;
  label: string;
  swatchClassName: string;
  className: string;
}

export const MEDIA_BACKGROUND_OPTIONS: MediaBackgroundOption[] = [
  {
    value: 'auto',
    label: 'Auto',
    swatchClassName: 'bg-[linear-gradient(135deg,var(--background-color-media-preview-light)_50%,var(--background-color-media-preview-dark)_50%)]',
    className: '',
  },
  {
    value: 'light',
    label: 'Light',
    swatchClassName: 'bg-media-preview-light',
    className: 'bg-media-preview-light',
  },
  {
    value: 'dark',
    label: 'Dark',
    swatchClassName: 'bg-media-preview-dark',
    className: 'bg-media-preview-dark',
  },
  {
    value: 'checkerboard',
    label: 'Checkerboard',
    swatchClassName:
      'bg-default bg-[length:6px_6px] bg-[conic-gradient(var(--background-color-neutral-emphasis)_25%,transparent_0_50%,var(--background-color-neutral-emphasis)_0_75%,transparent_0)]',
    className:
      'bg-default bg-[length:16px_16px] bg-[conic-gradient(var(--background-color-neutral-muted)_25%,transparent_0_50%,var(--background-color-neutral-muted)_0_75%,transparent_0)]',
  },
];

export const MEDIA_BACKGROUND_SWATCH_CLASS = 'size-4 shrink-0 rounded-full forced-color-adjust-none forced-colors:border-[CanvasText]';

export function getMediaBackgroundOption(value: MediaBackground): MediaBackgroundOption {
  return MEDIA_BACKGROUND_OPTIONS.find((option) => option.value === value) ?? MEDIA_BACKGROUND_OPTIONS[0];
}

export function getMediaBackgroundClassName(value: MediaBackground): string {
  return getMediaBackgroundOption(value).className;
}

import { cx } from '@/lib/utils';

const ICON_GLYPHS: Record<string, string> = {
  document: 'MD',
  editor: '{}',
  office: 'DOC',
  word: 'W',
  excel: 'X',
  powerpoint: 'P',
  gist: 'G',
  browser: 'WEB',
  chart: '▥',
  terminal: '>_',
  extension: 'EXT',
};

export interface CanvasIconProps {
  icon: string;
  round?: boolean;
  className?: string;
}

export function CanvasIcon({ icon, round, className }: CanvasIconProps) {
  const glyph = ICON_GLYPHS[icon] ?? icon.slice(0, 2).toUpperCase();
  return (
    <span className={cx('canvas-icon', round && 'canvas-icon--round', className)} aria-hidden="true">
      {glyph}
    </span>
  );
}

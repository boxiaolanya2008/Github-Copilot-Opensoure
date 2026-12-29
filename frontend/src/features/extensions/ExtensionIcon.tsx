import type { ExtensionItem } from '@shared/domain/extensions';

function fallbackGlyph(type: ExtensionItem['type']): string {
  if (type === 'mcp') return 'M';
  if (type === 'skill') return 'S';
  if (type === 'connector') return 'C';
  return 'E';
}

export function ExtensionIcon({ item, className = 'size-8' }: { item: ExtensionItem; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`${className} flex shrink-0 items-center justify-center rounded-medium border border-muted bg-neutral-muted text-caption font-semibold text-muted`}
    >
      {fallbackGlyph(item.type)}
    </span>
  );
}

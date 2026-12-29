import { useState } from 'react';
import type { ExtensionItem } from '@shared/domain/extensions';

function fallbackGlyph(type: ExtensionItem['type']): string {
  if (type === 'mcp') return 'M';
  if (type === 'plugin') return 'P';
  if (type === 'skill') return 'S';
  if (type === 'connector') return 'C';
  if (type === 'canvas') return 'K';
  return 'E';
}

export function ExtensionIcon({ item, className = 'size-8' }: { item: ExtensionItem; className?: string }) {
  const [failed, setFailed] = useState(false);
  const treatment = item.iconTreatment === 'full-bleed' ? 'object-cover' : 'object-contain';
  if (!item.icon || failed) {
    return (
      <span
        aria-hidden="true"
        className={`${className} flex shrink-0 items-center justify-center rounded-medium border border-muted bg-neutral-muted text-caption font-semibold text-muted`}
      >
        {fallbackGlyph(item.type)}
      </span>
    );
  }
  const icon = (
    <img
      src={item.icon}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className={`${treatment} h-full w-full`}
    />
  );
  return (
    <span aria-hidden="true" className={`${className} flex shrink-0 items-center justify-center overflow-hidden rounded-medium`}>
      {icon}
    </span>
  );
}

import { useState, type ReactNode } from 'react';
import { ImagePreview } from './ImagePreview';
import { Thumbnail } from './Thumbnail';

export interface MediaGridItem {
  id: string;
  src: string;
  kind?: 'image' | 'video';
  name?: string;
  alt?: string;
}

export interface MediaGridProps {
  items: MediaGridItem[];
  columns?: number;
  className?: string;
  emptyState?: ReactNode;
  onSelect?: (item: MediaGridItem) => void;
}

export function MediaGrid({ items, className, emptyState, onSelect }: MediaGridProps) {
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  if (items.length === 0) {
    return <div className={`flex size-full items-center justify-center p-6 text-body-small text-muted ${className ?? ''}`}>{emptyState ?? 'No media'}</div>;
  }

  const previewItem = previewIndex !== null ? items[previewIndex] : null;

  return (
    <div className={className ?? 'size-full overflow-auto'}>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3 p-4">
        {items.map((item, index) => (
          <div key={item.id} className="relative aspect-video min-h-24 overflow-hidden rounded-small border border-muted bg-muted">
            <Thumbnail
              src={item.src}
              alt={item.alt ?? item.name ?? ''}
              kind={item.kind ?? 'image'}
              eager={index < 8}
              onClick={() => {
                onSelect?.(item);
                if ((item.kind ?? 'image') === 'image') setPreviewIndex(index);
              }}
            />
            {item.name ? (
              <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-default/80 px-2 py-1 text-caption text-default">{item.name}</span>
            ) : null}
          </div>
        ))}
      </div>
      <ImagePreview
        open={previewItem !== null}
        src={previewItem?.src ?? null}
        name={previewItem?.name}
        alt={previewItem?.alt}
        onOpenChange={(open) => {
          if (!open) setPreviewIndex(null);
        }}
        hasPrevious={previewIndex !== null && previewIndex > 0}
        hasNext={previewIndex !== null && previewIndex < items.length - 1}
        onPrevious={() => setPreviewIndex((index) => (index === null ? null : Math.max(0, index - 1)))}
        onNext={() => setPreviewIndex((index) => (index === null ? null : Math.min(items.length - 1, index + 1)))}
      />
    </div>
  );
}

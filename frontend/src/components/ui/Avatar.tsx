import { useState, type CSSProperties } from 'react';
import { cn } from './cn';

export interface AvatarProps {
  src?: string;
  fullName?: string;
  size?: number;
  showTooltip?: boolean;
  hideBorder?: boolean;
  square?: boolean;
  className?: string;
  style?: CSSProperties;
}

function initialsOf(fullName: string): string {
  return fullName
    .split(' ')
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase() || '?';
}

export function Avatar({ src, fullName = '', size = 32, hideBorder = false, square = false, className, style }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const initials = initialsOf(fullName);
  const fontSize = Math.round(Math.min(18, Math.max(5, size * 0.45)));
  const wrapperStyle = { '--avatar-size': `${size}px`, fontSize, ...style } as CSSProperties;
  const showImage = Boolean(src) && !failed;
  return (
    <span
      data-component="Avatar"
      title={fullName || undefined}
      style={wrapperStyle}
      className={cn(
        'relative inline-flex size-(--avatar-size) items-center justify-center overflow-hidden bg-muted align-middle font-semibold text-default select-none',
        square ? 'rounded-small' : 'rounded-full',
        !hideBorder &&
          'after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-inset after:ring-border-muted after:opacity-20',
        className,
      )}
    >
      {showImage ? (
        <img src={src} width={size} height={size} className="object-cover" alt="" onError={() => setFailed(true)} />
      ) : (
        <span aria-hidden="true" className="flex items-center justify-center text-muted">
          {initials}
        </span>
      )}
    </span>
  );
}

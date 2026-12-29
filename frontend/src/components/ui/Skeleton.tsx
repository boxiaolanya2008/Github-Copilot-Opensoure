import type { CSSProperties, HTMLAttributes } from 'react';
import { cn } from './cn';

export type SkeletonVariant = 'rounded' | 'pill' | 'chip';

export interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  width?: number | string;
  height?: number | string;
  variant?: SkeletonVariant;
  contrast?: boolean;
  style?: CSSProperties;
}

export function Skeleton({ width = '100%', height = '1rem', variant = 'rounded', contrast = false, className, style, ...rest }: SkeletonProps) {
  const shape = variant === 'pill' ? 'rounded-full' : variant === 'chip' ? 'rounded-large' : 'rounded-small';
  return (
    <div
      aria-hidden="true"
      className={cn(
        'animate-pulse motion-reduce:animate-none',
        contrast ? 'bg-neutral-muted' : 'bg-skeleton',
        shape,
        className,
      )}
      style={{ width: typeof width === 'number' ? `${width}px` : width, height: typeof height === 'number' ? `${height}px` : height, ...style }}
      {...rest}
    />
  );
}

export interface SkeletonCircleProps extends HTMLAttributes<HTMLDivElement> {
  size?: number;
  contrast?: boolean;
}

export function SkeletonCircle({ size = 20, contrast = false, className, style, ...rest }: SkeletonCircleProps) {
  return (
    <div
      aria-hidden="true"
      className={cn('shrink-0 animate-pulse rounded-full motion-reduce:animate-none', contrast ? 'bg-neutral-muted' : 'bg-skeleton', className)}
      style={{ width: `${size}px`, height: `${size}px`, ...style }}
      {...rest}
    />
  );
}

export interface SkeletonTextProps extends HTMLAttributes<HTMLDivElement> {
  lines?: number;
  lineHeight?: number;
  gap?: number;
}

export function SkeletonText({ lines = 3, lineHeight = 12, gap = 8, className, style, ...rest }: SkeletonTextProps) {
  return (
    <div aria-hidden="true" className={cn('flex flex-col', className)} style={{ gap: `${gap}px`, ...style }} {...rest}>
      {Array.from({ length: lines }).map((_, index) => (
        <div
          key={index}
          className="animate-pulse rounded-small bg-skeleton motion-reduce:animate-none"
          style={{ height: `${lineHeight}px`, width: index === lines - 1 ? '60%' : '100%' }}
        />
      ))}
    </div>
  );
}

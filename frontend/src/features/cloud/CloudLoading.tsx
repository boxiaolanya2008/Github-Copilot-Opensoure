import { Spinner, cn } from '@/components/ui';

export interface CloudLoadingProps {
  label?: string;
  className?: string;
}

export function CloudLoading({ label = 'Loading…', className }: CloudLoadingProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="cloud-loading"
      className={cn('flex h-full min-h-40 w-full flex-col items-center justify-center gap-3 p-6 text-center', className)}
    >
      <Spinner size="medium" srText={null} />
      <span className="text-body-ui text-muted">{label}</span>
    </div>
  );
}

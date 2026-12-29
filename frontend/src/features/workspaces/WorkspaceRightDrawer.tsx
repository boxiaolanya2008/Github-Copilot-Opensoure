import type { ReactNode } from 'react';
import { Dialog } from '@/components/ui/Dialog';

export interface WorkspaceRightDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  hideHeader?: boolean;
  bodyClassName?: string;
  footer?: ReactNode;
  children: ReactNode;
}

export function WorkspaceRightDrawer({
  open,
  onOpenChange,
  title,
  hideHeader,
  bodyClassName,
  footer,
  children,
}: WorkspaceRightDrawerProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={hideHeader ? undefined : title}
      titleVisuallyHidden={hideHeader}
      position="right"
      width="xlarge"
      padding="none"
      bodyClassName={bodyClassName}
      footer={footer}
      aria-label={title}
    >
      {children}
    </Dialog>
  );
}

export default WorkspaceRightDrawer;

import type { ReactNode } from 'react';

export type MyWorkDetailItemType = 'issue' | 'pr' | 'security';

const DETAIL_PANE_LABELS: Record<MyWorkDetailItemType, string> = {
  issue: 'Issue details',
  pr: 'Pull request details',
  security: 'Security alert details',
};

export interface MyWorkDetailPaneProps {
  itemType?: MyWorkDetailItemType;
  className?: string;
  children: ReactNode;
}

export function myWorkDetailPaneLabel(itemType?: MyWorkDetailItemType): string {
  return itemType ? DETAIL_PANE_LABELS[itemType] : 'Item details';
}

export function MyWorkDetailPane({ itemType, className, children }: MyWorkDetailPaneProps) {
  return (
    <div
      className={className ?? 'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden'}
      data-testid="my-work-detail-pane"
      data-my-work-detail-pane=""
      role="region"
      aria-label={myWorkDetailPaneLabel(itemType)}
    >
      {children}
    </div>
  );
}

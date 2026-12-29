import type { RightPanelTab } from '@/stores/rightPanelStore';
import { RightPanelIcon } from './icons';
import { useRightPanel } from './useRightPanel';

export interface RightPanelToggleProps {
  className?: string;
  label?: string;
  tab?: RightPanelTab;
  testId?: string;
}

export function RightPanelToggle({ className, label, tab, testId = 'review-panel-toggle' }: RightPanelToggleProps) {
  const { isOpen, toggle } = useRightPanel();
  const sizeClass = label
    ? 'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-small px-2 text-body-ui'
    : 'inline-flex size-7 shrink-0 items-center justify-center rounded-small';
  return (
    <button
      type="button"
      aria-label="Toggle panel"
      aria-pressed={isOpen}
      title="Toggle panel"
      data-testid={testId}
      onClick={() => toggle(isOpen ? undefined : tab)}
      className={`${sizeClass} ${
        isOpen ? 'text-default' : 'text-muted'
      } hover:bg-control-transparent-hover hover:text-default ${className ?? ''}`.trim()}
    >
      <RightPanelIcon name="panel" size={16} />
      {label ? <span className="truncate">{label}</span> : null}
    </button>
  );
}

export default RightPanelToggle;

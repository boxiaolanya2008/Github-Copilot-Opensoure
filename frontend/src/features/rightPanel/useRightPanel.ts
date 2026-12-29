import { useEffect, useState } from 'react';
import {
  RIGHT_PANEL_KEYBOARD_STEP,
  RIGHT_PANEL_MAX_WIDTH,
  RIGHT_PANEL_MIN_WIDTH,
  RIGHT_PANEL_NARROW_QUERY,
  RIGHT_PANEL_TABS,
  RIGHT_PANEL_TAB_LABELS,
  closeRightPanel,
  openRightPanel,
  setRightPanelTab,
  setRightPanelWidth,
  toggleRightPanel,
  useRightPanelStore,
  type RightPanelTab,
} from '@/stores/rightPanelStore';

function readMediaQuery(query: string): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(query).matches;
}

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => readMediaQuery(query));

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(query);
    const onChange = () => setMatches(media.matches);
    onChange();
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    }
    media.addListener(onChange);
    return () => media.removeListener(onChange);
  }, [query]);

  return matches;
}

export interface UseRightPanelResult {
  isOpen: boolean;
  activeTab: RightPanelTab;
  width: number;
  isNarrow: boolean;
  tabs: readonly RightPanelTab[];
  tabLabels: Record<RightPanelTab, string>;
  minWidth: number;
  maxWidth: number;
  keyboardStep: number;
  open: (tab?: RightPanelTab) => void;
  close: () => void;
  toggle: (tab?: RightPanelTab) => void;
  setActiveTab: (tab: RightPanelTab) => void;
  setWidth: (width: number) => void;
}

export function useRightPanel(): UseRightPanelResult {
  const isOpen = useRightPanelStore((state) => state.isOpen);
  const activeTab = useRightPanelStore((state) => state.activeTab);
  const width = useRightPanelStore((state) => state.width);
  const isNarrow = useMediaQuery(RIGHT_PANEL_NARROW_QUERY);

  return {
    isOpen,
    activeTab,
    width,
    isNarrow,
    tabs: RIGHT_PANEL_TABS,
    tabLabels: RIGHT_PANEL_TAB_LABELS,
    minWidth: RIGHT_PANEL_MIN_WIDTH,
    maxWidth: RIGHT_PANEL_MAX_WIDTH,
    keyboardStep: RIGHT_PANEL_KEYBOARD_STEP,
    open: openRightPanel,
    close: closeRightPanel,
    toggle: toggleRightPanel,
    setActiveTab: setRightPanelTab,
    setWidth: setRightPanelWidth,
  };
}

export default useRightPanel;

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DISCLOSURE_CHEVRON_CLASS,
  DISCLOSURE_PANEL_CLASS,
  DISCLOSURE_PANEL_DURATION_MS,
  DISCLOSURE_PANEL_INNER_CLASS,
  disclosurePanelRows,
  disclosurePanelStyle,
  initialDisclosurePanelState,
  reduceDisclosurePanel,
} from '../frontend/src/features/conversation/toolDisclosureStore';

const CONVERSATION_DIR = path.resolve(__dirname, '../frontend/src/features/conversation');

function readComponent(name: string): string {
  return fs.readFileSync(path.join(CONVERSATION_DIR, name), 'utf8');
}

function tokens(value: string): string[] {
  return value.split(/\s+/).filter(Boolean);
}

describe('tool disclosure panel animation tokens', () => {
  it('animates grid-template-rows with 200ms ease-out and respects reduced motion', () => {
    expect(DISCLOSURE_PANEL_DURATION_MS).toBe(200);
    const panel = tokens(DISCLOSURE_PANEL_CLASS);
    expect(panel).toEqual(
      expect.arrayContaining([
        'grid',
        'transition-[grid-template-rows]',
        'duration-200',
        'ease-out',
        'motion-reduce:transition-none',
      ]),
    );
    const inner = tokens(DISCLOSURE_PANEL_INNER_CLASS);
    expect(inner).toEqual(expect.arrayContaining(['min-h-0', 'overflow-hidden']));
  });

  it('animates the chevron rotation with 150ms ease-out and reduced-motion guard', () => {
    const chevron = tokens(DISCLOSURE_CHEVRON_CLASS);
    expect(chevron).toEqual(
      expect.arrayContaining([
        'transition-transform',
        'duration-150',
        'ease-out',
        'motion-reduce:transition-none',
      ]),
    );
  });

  it('maps open state to 1fr and closed state to 0fr', () => {
    expect(disclosurePanelRows(true)).toBe('1fr');
    expect(disclosurePanelRows(false)).toBe('0fr');
    expect(disclosurePanelStyle(true)).toEqual({ gridTemplateRows: '1fr' });
    expect(disclosurePanelStyle(false)).toEqual({ gridTemplateRows: '0fr' });
  });
});

describe('tool disclosure panel mount timing', () => {
  it('mounts before expanding and unmounts only after the close transition settles', () => {
    let state = initialDisclosurePanelState(false);
    expect(state).toEqual({ mounted: false, expanded: false });

    state = reduceDisclosurePanel(state, 'expand-start');
    expect(state).toEqual({ mounted: true, expanded: false });
    expect(disclosurePanelStyle(state.expanded)).toEqual({ gridTemplateRows: '0fr' });

    state = reduceDisclosurePanel(state, 'expand-finish');
    expect(state).toEqual({ mounted: true, expanded: true });
    expect(disclosurePanelStyle(state.expanded)).toEqual({ gridTemplateRows: '1fr' });

    state = reduceDisclosurePanel(state, 'collapse-start');
    expect(state).toEqual({ mounted: true, expanded: false });
    expect(disclosurePanelStyle(state.expanded)).toEqual({ gridTemplateRows: '0fr' });

    state = reduceDisclosurePanel(state, 'collapse-finish');
    expect(state).toEqual({ mounted: false, expanded: false });
  });

  it('starts expanded panels mounted without a first-frame delay', () => {
    expect(initialDisclosurePanelState(true)).toEqual({ mounted: true, expanded: true });
    expect(reduceDisclosurePanel({ mounted: true, expanded: true }, 'expand-start')).toEqual({
      mounted: true,
      expanded: true,
    });
    expect(reduceDisclosurePanel({ mounted: false, expanded: false }, 'collapse-finish')).toEqual({
      mounted: false,
      expanded: false,
    });
  });
});

describe('tool components use the shared disclosure animation', () => {
  const shell = readComponent('ToolCardShell.tsx');
  const group = readComponent('ToolCallGroup.tsx');

  it('ToolCardShell renders the animated grid panel and rotating chevron', () => {
    expect(shell).toContain('useDisclosurePanel(clipOpen)');
    expect(shell).toContain('const visibleCard = expandable && hasChildren && panel.mounted');
    expect(shell).toContain('className={DISCLOSURE_PANEL_CLASS}');
    expect(shell).toContain('style={disclosurePanelStyle(panel.expanded)}');
    expect(shell).toContain('className={DISCLOSURE_PANEL_INNER_CLASS}');
    expect(shell).toContain('${DISCLOSURE_CHEVRON_CLASS}');
    expect(shell).toContain("open ? 'rotate-90' : ''");
  });

  it('ToolCallGroup keeps the panel mounted while closing and restores disclosure persistence', () => {
    expect(group).toContain('useDisclosurePanel(open)');
    expect(group).toContain('{panel.mounted ? (');
    expect(group).toContain('className={DISCLOSURE_PANEL_CLASS}');
    expect(group).toContain('style={disclosurePanelStyle(panel.expanded)}');
    expect(group).toContain('className={DISCLOSURE_PANEL_INNER_CLASS}');
    expect(group).toContain('${DISCLOSURE_CHEVRON_CLASS}');
    expect(group).toContain('disclosureState.set(stateKey, next)');
    expect(group).toContain('data-testid="tool-call-group-panel"');
  });
});

import type { WorkItemLabel, WorkItemState } from '@shared/domain/inbox';

const MONTH_DAY: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };

export function formatRelativeTime(iso: string, now: number = Date.now()): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return '';
  const diff = Math.max(0, now - parsed);
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d`;
  return new Date(parsed).toLocaleDateString('en-US', MONTH_DAY);
}

export function errorText(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error) return error;
  return 'Something went wrong.';
}

export function workItemStateLabel(state: WorkItemState): string {
  switch (state) {
    case 'draft':
      return 'Draft';
    case 'merged':
      return 'Merged';
    case 'closed':
      return 'Closed';
    default:
      return 'Open';
  }
}

const LABEL_PALETTE: Record<string, string[]> = {
  auburn: ['#fad8c7', '#f9d0c4'],
  blue: ['#84b6eb', '#0969da', '#1d76db', '#0052cc', '#0075ca', '#c5def5', '#bfd4f2'],
  brown: ['#8b4513'],
  coral: ['#ff7f50', '#e99695'],
  cyan: ['#8feacd', '#a2eeef'],
  gray: ['#000000', '#cccccc', '#cfd3d7', '#ededed', '#ffffff'],
  green: ['#1a7f37', '#0e8a16'],
  indigo: ['#4b0082', '#01005a'],
  lemon: ['#fff44f', '#e4e669'],
  lime: ['#bfdadc', '#c2e0c6'],
  olive: ['#808000'],
  orange: ['#eb6420', '#d93f0b', '#ff8c00'],
  pine: ['#2d5016'],
  pink: ['#cc317c', '#e91e63', '#ff69b4'],
  plum: ['#8250df', '#5319e7', '#7057ff', '#d4c5f9', '#d876e3'],
  purple: ['#8250df'],
  red: ['#fc2929', '#b60205', '#d73a4a'],
  teal: ['#008080', '#006b75', '#008672'],
  yellow: ['#ffd700', '#fbca04', '#fef2c0'],
};

type Rgb = [number, number, number];

function parseHex(hex: string): Rgb {
  const value = hex.trim().replace(/^#/, '');
  const match = /^([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(value);
  if (!match) return [0, 0, 0];
  return [Number.parseInt(match[1], 16), Number.parseInt(match[2], 16), Number.parseInt(match[3], 16)];
}

function isLowSaturation(rgb: Rgb): boolean {
  const max = Math.max(...rgb);
  const min = Math.min(...rgb);
  const lightness = (max + min) / 510;
  const delta = (max - min) / 255;
  if (delta === 0) return true;
  return delta / (1 - Math.abs(2 * lightness - 1)) < 0.15;
}

const PARSED_PALETTE = Object.entries(LABEL_PALETTE).flatMap(([name, colors]) => colors.map((hex) => [name, parseHex(hex)] as const));

export function labelColorName(color: string): string {
  const rgb = parseHex(color);
  if (isLowSaturation(rgb)) return 'gray';
  let best = 'gray';
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const [name, candidate] of PARSED_PALETTE) {
    const next = (rgb[0] - candidate[0]) ** 2 + (rgb[1] - candidate[1]) ** 2 + (rgb[2] - candidate[2]) ** 2;
    if (next < bestDistance) {
      bestDistance = next;
      best = name;
    }
  }
  return best;
}

export function normalizeWorkLabel(label: WorkItemLabel): WorkItemLabel {
  const name = typeof label.name === 'string' ? label.name.trim() : '';
  const color = typeof label.color === 'string' && label.color.trim() ? label.color.trim() : 'ededed';
  return { name, color };
}

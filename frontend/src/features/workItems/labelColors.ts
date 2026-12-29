import type { IssueLabel } from '@shared/domain/workItems';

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


const KNOWN_LABEL_COLORS: Record<string, string> = {
  bug: 'd73a4a',
  enhancement: 'a2eeef',
  documentation: '0075ca',
  'good first issue': '7057ff',
  question: 'd876e3',
  triage: 'fbca04',
};

type Rgb = [number, number, number];

function parseHex(hex: unknown): Rgb {
  if (typeof hex !== 'string') return [0, 0, 0];
  const value = hex.trim();
  if (!value) return [0, 0, 0];
  const prefixed = value.startsWith('#') ? value : `#${value}`;
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(prefixed);
  if (!match) return [0, 0, 0];
  return [Number.parseInt(match[1] ?? '0', 16), Number.parseInt(match[2] ?? '0', 16), Number.parseInt(match[3] ?? '0', 16)];
}

export function toIssueLabel(input: unknown): IssueLabel {
  if (typeof input === 'string') {
    const name = input.trim();
    return { name, color: KNOWN_LABEL_COLORS[name.toLowerCase()] ?? 'ededed' };
  }
  if (input && typeof input === 'object') {
    const raw = input as { name?: unknown; color?: unknown; description?: unknown };
    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    const color = typeof raw.color === 'string' && raw.color.trim() ? raw.color.trim().replace(/^#/, '') : KNOWN_LABEL_COLORS[name.toLowerCase()] ?? 'ededed';
    const description = typeof raw.description === 'string' ? raw.description : undefined;
    return { name, color, ...(description !== undefined ? { description } : {}) };
  }
  return { name: '', color: 'ededed' };
}

function distance(left: Rgb, right: Rgb): number {
  return (left[0] - right[0]) ** 2 + (left[1] - right[1]) ** 2 + (left[2] - right[2]) ** 2;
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
    const next = distance(rgb, candidate);
    if (next < bestDistance) {
      bestDistance = next;
      best = name;
    }
  }
  return best;
}

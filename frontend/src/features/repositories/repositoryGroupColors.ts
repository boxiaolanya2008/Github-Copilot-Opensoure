import type { RepositoryColor } from '@shared/domain/repositories';

export const GROUP_MENU_TEXT_COLORS: Record<RepositoryColor, string> = {
  neutral: 'text-muted',
  blue: 'text-[var(--true-color-blue)]',
  green: 'text-[var(--true-color-green)]',
  orange: 'text-[var(--true-color-orange)]',
  pink: 'text-[var(--true-color-pink)]',
  violet: 'text-[var(--true-color-violet)]',
  red: 'text-[var(--true-color-red)]',
  yellow: 'text-[var(--true-color-yellow)]',
};

export const GROUP_MENU_BACKGROUND_COLORS: Record<RepositoryColor, string> = {
  neutral: 'bg-neutral-emphasis',
  blue: 'bg-[var(--true-color-blue)]',
  green: 'bg-[var(--true-color-green)]',
  orange: 'bg-[var(--true-color-orange)]',
  pink: 'bg-[var(--true-color-pink)]',
  violet: 'bg-[var(--true-color-violet)]',
  red: 'bg-[var(--true-color-red)]',
  yellow: 'bg-[var(--true-color-yellow)]',
};

export function groupMenuTextColor(color: RepositoryColor): string {
  return GROUP_MENU_TEXT_COLORS[color] ?? GROUP_MENU_TEXT_COLORS.neutral;
}

export function groupMenuBackgroundColor(color: RepositoryColor): string {
  return GROUP_MENU_BACKGROUND_COLORS[color] ?? GROUP_MENU_BACKGROUND_COLORS.neutral;
}

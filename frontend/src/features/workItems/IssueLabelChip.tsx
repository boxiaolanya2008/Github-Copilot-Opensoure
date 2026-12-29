import { labelColorName, toIssueLabel } from './labelColors';

export function IssueLabelChip({ label }: { label: unknown }) {
  const normalized = toIssueLabel(label);
  if (!normalized.name) return null;
  const color = labelColorName(normalized.color);
  return (
    <span className={`inline-flex min-h-5 items-center rounded-full px-2 py-0 whitespace-nowrap align-middle text-body-small font-semibold bg-label-${color}-rest text-label-${color}-rest`}>
      {normalized.name}
    </span>
  );
}

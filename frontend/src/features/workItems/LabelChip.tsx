import { labelTone } from './format';

export function LabelChip({ label }: { label: string }) {
  return <span className={`wi-label wi-label--tone-${labelTone(label)}`}>{label}</span>;
}

import { stripVoiceLanguageTags } from '@shared/domain/voice';

export interface VoiceTranscriptSegment {
  text: string;
  isFinal: boolean;
  startTime: number | null;
  endTime: number | null;
}

interface StoredSegment {
  order: number;
  startTime: number | null;
  endTime: number | null;
  text: string;
}

export function mergeTranscriptSpacing(before: string, after: string): string {
  if (!before || !after) return '';
  if (/[\s([{]$/.test(before) || /^\s|^[,.;:!?)}\]'"]/.test(after)) return '';
  return ' ';
}

export class TranscriptSegmentBuffer {
  private readonly segments = new Map<string, StoredSegment>();
  private nextOrder = 0;

  addSegment(segment: VoiceTranscriptSegment): void {
    if (!segment.isFinal) return;
    const text = segment.text.trim();
    if (!text) return;
    const key =
      segment.startTime !== null || segment.endTime !== null
        ? `${segment.startTime ?? 'na'}:${segment.endTime ?? 'na'}`
        : `untimed:${this.nextOrder}`;
    const existing = this.segments.get(key);
    if (existing) {
      existing.text = text;
      return;
    }
    this.segments.set(key, {
      order: this.nextOrder,
      startTime: segment.startTime,
      endTime: segment.endTime,
      text,
    });
    this.nextOrder += 1;
  }

  getText(): string {
    return [...this.segments.values()]
      .sort((left, right) => {
        if (left.startTime !== null && right.startTime !== null) return left.startTime - right.startTime;
        if (left.startTime === null && right.startTime !== null) return 1;
        if (left.startTime !== null && right.startTime === null) return -1;
        return left.order - right.order;
      })
      .reduce((acc, item) => `${acc}${mergeTranscriptSpacing(acc, item.text)}${item.text}`, '')
      .trim();
  }

  drainText(): string {
    const text = this.getText();
    this.reset();
    return text;
  }

  reset(): void {
    this.segments.clear();
    this.nextOrder = 0;
  }
}

export function composeTranscriptText(committed: string, pending: string, clean: boolean): string {
  const combined = committed ? (pending ? `${committed}${mergeTranscriptSpacing(committed, pending)}${pending}` : committed) : pending;
  return clean ? stripVoiceLanguageTags(combined) : combined;
}

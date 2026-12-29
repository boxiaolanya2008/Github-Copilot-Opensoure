export interface AnnounceOptions {
  assertive?: boolean;
  element?: HTMLElement;
}

interface AnnouncementEntry {
  text: string;
  element?: HTMLElement;
  key?: string;
}

interface AnnouncementQueue {
  assertive: boolean;
  queue: AnnouncementEntry[];
  timer: ReturnType<typeof setTimeout> | null;
  lastSpoken: string;
}

const MIN_SPEAK_DURATION_MS = 1200;
const MAX_SPEAK_DURATION_MS = 8000;
const MS_PER_WORD = 300;

const politeQueue: AnnouncementQueue = { assertive: false, queue: [], timer: null, lastSpoken: '' };
const assertiveQueue: AnnouncementQueue = { assertive: true, queue: [], timer: null, lastSpoken: '' };

function resolveRegion(assertive: boolean, element?: HTMLElement): HTMLElement | null {
  if (element) return element;
  if (typeof document === 'undefined') return null;
  const id = assertive ? 'js-global-screen-reader-notice-assertive' : 'js-global-screen-reader-notice';
  let region = document.getElementById(id);
  if (!region) {
    region = document.createElement('div');
    region.id = id;
    region.className = 'feedback-sr-only';
    region.setAttribute('aria-live', assertive ? 'assertive' : 'polite');
    region.setAttribute('aria-atomic', 'true');
    document.body.appendChild(region);
  }
  return region;
}

function writeAnnouncement(text: string, options: AnnounceOptions = {}): void {
  if (typeof document === 'undefined') return;
  const region = resolveRegion(options.assertive === true, options.element);
  if (!region) return;
  if (region.textContent === text) {
    region.textContent = `${text}\u00a0`;
  } else {
    region.textContent = text;
  }
}

function clearAnnouncementRegion(assertive: boolean, element?: HTMLElement): void {
  if (typeof document === 'undefined') return;
  const region = resolveRegion(assertive, element);
  if (region) region.textContent = '';
}

function speakDuration(text: string): number {
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  return Math.min(MAX_SPEAK_DURATION_MS, Math.max(MIN_SPEAK_DURATION_MS, wordCount * MS_PER_WORD));
}

function drainQueue(queue: AnnouncementQueue): void {
  if (queue.timer !== null) return;
  const entry = queue.queue.shift();
  if (!entry) return;
  if (entry.element && !entry.element.isConnected) {
    drainQueue(queue);
    return;
  }
  writeAnnouncement(entry.text, { assertive: queue.assertive, element: entry.element });
  queue.lastSpoken = entry.text;
  queue.timer = setTimeout(() => {
    queue.timer = null;
    drainQueue(queue);
  }, speakDuration(entry.text));
}

export function announce(text: string, options: AnnounceOptions = {}): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const queue = options.assertive ? assertiveQueue : politeQueue;
  queue.queue.push({ text: trimmed, element: options.element });
  drainQueue(queue);
  return true;
}

export function announceWithKey(text: string, key: string, options: AnnounceOptions = {}): boolean {
  const queue = options.assertive ? assertiveQueue : politeQueue;
  if (queue.queue.some((entry) => entry.key === key)) return false;
  const trimmed = text.trim();
  if (!trimmed) return false;
  queue.queue.push({ text: trimmed, element: options.element, key });
  drainQueue(queue);
  return true;
}

export function clearAnnouncements(): void {
  for (const queue of [politeQueue, assertiveQueue]) {
    queue.queue.length = 0;
    queue.lastSpoken = '';
    clearAnnouncementRegion(queue.assertive);
  }
}

export function getAnnouncementQueueLength(): number {
  return politeQueue.queue.length + assertiveQueue.queue.length;
}

export function getLastAnnouncement(): string {
  return politeQueue.lastSpoken || assertiveQueue.lastSpoken;
}

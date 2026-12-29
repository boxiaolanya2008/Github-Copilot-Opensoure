import { TERMINAL_SCROLLBACK_LINES } from '@shared/domain/terminal';

export interface TerminalOutputBuffer {
  lines: string[];
  currentLine: string;
}

export function createTerminalOutputBuffer(): TerminalOutputBuffer {
  return { lines: [], currentLine: '' };
}

const CLEAR_SCREEN = '\x1b[2J';
const CURSOR_HOME = '\x1b[H';
const ERASE_TO_LINE_END = '\x1b[K';
const ERASE_TO_LINE_END_ZERO = '\x1b[0K';

function stripLastVisibleCharacter(line: string): string {
  if (line.length === 0) return line;
  const lastEscape = line.lastIndexOf('\x1b[');
  if (lastEscape !== -1 && /^[0-9;]*m$/.test(line.slice(lastEscape + 2))) {
    return line.slice(0, lastEscape);
  }
  return line.slice(0, -1);
}

export function applyTerminalOutput(
  buffer: TerminalOutputBuffer,
  chunk: string,
  maxLines: number = TERMINAL_SCROLLBACK_LINES,
): TerminalOutputBuffer {
  let lines = buffer.lines;
  let linesCopied = false;
  let currentLine = buffer.currentLine;
  let index = 0;

  const ensureLineArrayCopy = () => {
    if (linesCopied) return;
    lines = lines.slice();
    linesCopied = true;
  };

  while (index < chunk.length) {
    const rest = chunk.slice(index);

    if (rest.startsWith(CLEAR_SCREEN)) {
      ensureLineArrayCopy();
      lines = [];
      currentLine = '';
      index += CLEAR_SCREEN.length;
      continue;
    }
    if (rest.startsWith(CURSOR_HOME)) {
      index += CURSOR_HOME.length;
      continue;
    }
    if (rest.startsWith(ERASE_TO_LINE_END_ZERO)) {
      index += ERASE_TO_LINE_END_ZERO.length;
      continue;
    }
    if (rest.startsWith(ERASE_TO_LINE_END)) {
      index += ERASE_TO_LINE_END.length;
      continue;
    }

    const character = chunk[index];

    if (character === '\x1b') {
      if (chunk[index + 1] === '[') {
        let cursor = index + 2;
        while (cursor < chunk.length && !/[A-Za-z~]/.test(chunk[cursor])) cursor += 1;
        if (cursor >= chunk.length) break;
        if (chunk[cursor] === 'm') currentLine += chunk.slice(index, cursor + 1);
        index = cursor + 1;
        continue;
      }
      index += 1;
      continue;
    }

    if (character === '\r') {
      if (chunk[index + 1] === '\n') {
        index += 1;
        continue;
      }
      currentLine = '';
      index += 1;
      continue;
    }

    if (character === '\n') {
      ensureLineArrayCopy();
      lines.push(currentLine);
      if (lines.length > maxLines) lines.splice(0, lines.length - maxLines);
      currentLine = '';
      index += 1;
      continue;
    }

    if (character === '\b') {
      currentLine = stripLastVisibleCharacter(currentLine);
      index += 1;
      continue;
    }

    if (character < ' ') {
      index += 1;
      continue;
    }

    currentLine += character;
    index += 1;
  }

  if (!linesCopied && currentLine === buffer.currentLine) return buffer;
  return { lines, currentLine };
}

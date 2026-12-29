export interface AnsiSpan {
  text: string;
  className: string;
}

const BASIC_COLORS: Record<number, string> = {
  30: 'black',
  31: 'red',
  32: 'green',
  33: 'yellow',
  34: 'blue',
  35: 'magenta',
  36: 'cyan',
  37: 'white',
  90: 'bright-black',
  91: 'bright-red',
  92: 'bright-green',
  93: 'bright-yellow',
  94: 'bright-blue',
  95: 'bright-magenta',
  96: 'bright-cyan',
  97: 'bright-white',
};

interface AnsiStyle {
  fg: string | null;
  bg: string | null;
  bold: boolean;
  dim: boolean;
  italic: boolean;
  underline: boolean;
}

function createDefaultStyle(): AnsiStyle {
  return { fg: null, bg: null, bold: false, dim: false, italic: false, underline: false };
}

function styleClassName(style: AnsiStyle): string {
  const classes: string[] = [];
  if (style.fg) classes.push(`terminal-ansi-fg-${style.fg}`);
  if (style.bg) classes.push(`terminal-ansi-bg-${style.bg}`);
  if (style.bold) classes.push('terminal-ansi-bold');
  if (style.dim) classes.push('terminal-ansi-dim');
  if (style.italic) classes.push('terminal-ansi-italic');
  if (style.underline) classes.push('terminal-ansi-underline');
  return classes.join(' ');
}

function applySgrCodes(style: AnsiStyle, parameterText: string): void {
  const codes = parameterText.length === 0 ? [0] : parameterText.split(';').map((part) => (part.length === 0 ? 0 : Number(part)));
  for (let index = 0; index < codes.length; index += 1) {
    const code = Number.isFinite(codes[index]) ? codes[index] : 0;
    if (code === 0) {
      Object.assign(style, createDefaultStyle());
    } else if (code === 1) {
      style.bold = true;
    } else if (code === 2) {
      style.dim = true;
    } else if (code === 3) {
      style.italic = true;
    } else if (code === 4) {
      style.underline = true;
    } else if (code === 22) {
      style.bold = false;
      style.dim = false;
    } else if (code === 23) {
      style.italic = false;
    } else if (code === 24) {
      style.underline = false;
    } else if (code === 39) {
      style.fg = null;
    } else if (code === 49) {
      style.bg = null;
    } else if (BASIC_COLORS[code]) {
      style.fg = BASIC_COLORS[code];
    } else if (code >= 40 && code <= 47) {
      style.bg = BASIC_COLORS[code - 10] ?? null;
    } else if (code >= 100 && code <= 107) {
      style.bg = BASIC_COLORS[code - 10] ?? null;
    } else if (code === 38 || code === 48) {
      const mode = codes[index + 1];
      if (mode === 5) index += 2;
      else if (mode === 2) index += 4;
      else index += 1;
    }
  }
}

export function parseAnsiSpans(line: string): AnsiSpan[] {
  const spans: AnsiSpan[] = [];
  const style = createDefaultStyle();
  let plainText = '';

  const flush = () => {
    if (plainText.length === 0) return;
    spans.push({ text: plainText, className: styleClassName(style) });
    plainText = '';
  };

  let index = 0;
  while (index < line.length) {
    const character = line[index];
    if (character === '\x1b') {
      if (line[index + 1] === '[') {
        let cursor = index + 2;
        while (cursor < line.length && !/[A-Za-z~]/.test(line[cursor])) cursor += 1;
        if (cursor >= line.length) break;
        if (line[cursor] === 'm') {
          flush();
          applySgrCodes(style, line.slice(index + 2, cursor));
        }
        index = cursor + 1;
        continue;
      }
      index += 1;
      continue;
    }
    if (character < ' ') {
      index += 1;
      continue;
    }
    plainText += character;
    index += 1;
  }
  flush();
  if (spans.length === 0) spans.push({ text: '', className: '' });
  return spans;
}

export function stripAnsi(line: string): string {
  return line.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
}

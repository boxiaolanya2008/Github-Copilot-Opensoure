export const TERMINAL_BUFFER_MAX_LINES = 5000;

const ANSI_NAMES = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'] as const;

export interface TerminalStyle {
  fg?: string;
  bg?: string;
  bold?: boolean;
  dim?: boolean;
  italic?: boolean;
  underline?: boolean;
  inverse?: boolean;
}

export interface TerminalCell {
  ch: string;
  style: TerminalStyle;
}

export interface TerminalSnapshot {
  lines: TerminalCell[][];
  cursorRow: number;
  cursorCol: number;
  cursorVisible: boolean;
}

function colorName(index: number): string | undefined {
  if (index >= 0 && index < 8) return `ansi:${ANSI_NAMES[index]}`;
  if (index >= 8 && index < 16) return `ansi:bright-${ANSI_NAMES[index - 8]}`;
  return undefined;
}

export function sameTerminalStyle(a: TerminalStyle, b: TerminalStyle): boolean {
  return (
    a.fg === b.fg &&
    a.bg === b.bg &&
    a.bold === b.bold &&
    a.dim === b.dim &&
    a.italic === b.italic &&
    a.underline === b.underline &&
    a.inverse === b.inverse
  );
}

export class TerminalBuffer {
  private lines: TerminalCell[][] = [[]];
  private row = 0;
  private col = 0;
  private style: TerminalStyle = {};
  private cursorVisible = true;
  private pending = '';
  private readonly maxLines: number;

  constructor(maxLines = TERMINAL_BUFFER_MAX_LINES) {
    this.maxLines = maxLines;
  }

  reset(): void {
    this.lines = [[]];
    this.row = 0;
    this.col = 0;
    this.style = {};
    this.cursorVisible = true;
    this.pending = '';
  }

  setCursorVisible(visible: boolean): void {
    this.cursorVisible = visible;
  }

  write(data: string): void {
    const input = this.pending + data;
    this.pending = '';
    let index = 0;
    while (index < input.length) {
      const ch = input[index];
      const code = ch.charCodeAt(0);
      if (ch === '\x1b') {
        if (index + 1 >= input.length) {
          this.pending = input.slice(index);
          return;
        }
        const next = input[index + 1];
        if (next === '[') {
          const end = this.findCsiEnd(input, index + 2);
          if (end === -1) {
            this.pending = input.slice(index);
            return;
          }
          const body = input.slice(index + 2, end);
          const final = input[end];
          index = end + 1;
          this.applyCsi(body, final);
          continue;
        }
        if (next === ']' || next === 'P' || next === '^' || next === '_') {
          const bel = input.indexOf('\x07', index + 2);
          const st = input.indexOf('\x1b\\', index + 2);
          let end = -1;
          if (next === ']' && bel !== -1 && (st === -1 || bel < st)) end = bel + 1;
          else if (st !== -1) end = st + 2;
          if (end === -1) {
            this.pending = input.slice(index);
            return;
          }
          index = end;
          continue;
        }
        index += 2;
        continue;
      }
      index += 1;
      if (ch === '\r') {
        this.col = 0;
      } else if (ch === '\n') {
        this.newline();
      } else if (ch === '\b') {
        this.col = Math.max(0, this.col - 1);
      } else if (ch === '\t') {
        const stop = this.col + (8 - (this.col % 8));
        while (this.col < stop) this.putChar(' ');
      } else if (code === 0x07 || code === 0x00) {
        continue;
      } else if (code < 0x20) {
        continue;
      } else {
        this.putChar(ch);
      }
    }
  }

  private findCsiEnd(data: string, start: number): number {
    for (let index = start; index < data.length; index += 1) {
      const code = data.charCodeAt(index);
      if (code >= 0x40 && code <= 0x7e) return index;
    }
    return -1;
  }

  private ensureRow(row: number): TerminalCell[] {
    while (this.lines.length <= row) this.lines.push([]);
    return this.lines[row];
  }

  private putChar(ch: string): void {
    const line = this.ensureRow(this.row);
    while (line.length < this.col) line.push({ ch: ' ', style: {} });
    line[this.col] = { ch, style: { ...this.style } };
    this.col += 1;
  }

  private newline(): void {
    this.row += 1;
    this.ensureRow(this.row);
    if (this.lines.length > this.maxLines) {
      const overflow = this.lines.length - this.maxLines;
      this.lines.splice(0, overflow);
      this.row = Math.max(0, this.row - overflow);
    }
  }

  private applyCsi(body: string, final: string): void {
    const privatePrefix = body.startsWith('?') || body.startsWith('>') || body.startsWith('!');
    const cleaned = body.replace(/^[?><!]/, '');
    const params = cleaned.length ? cleaned.split(';').map((part) => (part === '' ? 0 : Number(part))) : [];
    const first = params.length > 0 ? params[0] : 0;

    if (final === 'm') {
      this.applySgr(params.length ? params : [0]);
      return;
    }
    if (privatePrefix) {
      if ((final === 'h' || final === 'l') && params.includes(25)) {
        this.cursorVisible = final === 'h';
      }
      return;
    }

    switch (final) {
      case 'J': {
        const mode = Number.isFinite(first) ? first : 0;
        if (mode === 2 || mode === 3) {
          this.lines = [[]];
          this.row = 0;
          this.col = 0;
        } else if (mode === 0) {
          const line = this.ensureRow(this.row);
          line.length = Math.min(line.length, this.col);
          this.lines.length = this.row + 1;
        }
        break;
      }
      case 'H':
      case 'f': {
        const targetRow = Math.max(0, (params[0] || 1) - 1);
        const targetCol = Math.max(0, (params[1] || 1) - 1);
        this.row = targetRow;
        this.ensureRow(this.row);
        this.col = targetCol;
        break;
      }
      case 'K': {
        const mode = Number.isFinite(first) ? first : 0;
        const line = this.ensureRow(this.row);
        if (mode === 0) line.length = Math.min(line.length, this.col);
        else if (mode === 1) {
          for (let index = 0; index <= this.col && index < line.length; index += 1) line[index] = { ch: ' ', style: {} };
        } else if (mode === 2) line.length = 0;
        break;
      }
      case 'A':
        this.row = Math.max(0, this.row - Math.max(1, first || 1));
        break;
      case 'B':
        this.row += Math.max(1, first || 1);
        this.ensureRow(this.row);
        break;
      case 'C':
        this.col += Math.max(1, first || 1);
        break;
      case 'D':
        this.col = Math.max(0, this.col - Math.max(1, first || 1));
        break;
      case 'G':
        this.col = Math.max(0, (first || 1) - 1);
        break;
      case 'X': {
        const count = Math.max(1, first || 1);
        const line = this.ensureRow(this.row);
        for (let index = this.col; index < this.col + count; index += 1) {
          if (index < line.length) line[index] = { ch: ' ', style: {} };
        }
        break;
      }
      default:
        break;
    }
  }

  private applySgr(params: number[]): void {
    const next = { ...this.style };
    for (let index = 0; index < params.length; index += 1) {
      const code = params[index];
      if (code === 0) {
        for (const key of Object.keys(next) as Array<keyof TerminalStyle>) delete next[key];
      } else if (code === 1) next.bold = true;
      else if (code === 2) next.dim = true;
      else if (code === 3) next.italic = true;
      else if (code === 4) next.underline = true;
      else if (code === 7) next.inverse = true;
      else if (code === 22) {
        delete next.bold;
        delete next.dim;
      } else if (code === 23) delete next.italic;
      else if (code === 24) delete next.underline;
      else if (code === 27) delete next.inverse;
      else if (code >= 30 && code <= 37) next.fg = colorName(code - 30);
      else if (code === 39) delete next.fg;
      else if (code >= 40 && code <= 47) next.bg = colorName(code - 40);
      else if (code === 49) delete next.bg;
      else if (code >= 90 && code <= 97) next.fg = colorName(code - 90 + 8);
      else if (code >= 100 && code <= 107) next.bg = colorName(code - 100 + 8);
      else if (code === 38 || code === 48) {
        const isForeground = code === 38;
        const mode = params[index + 1];
        if (mode === 5) {
          const colorIndex = params[index + 2] ?? 0;
          const mapped = colorName(colorIndex);
          if (mapped) {
            if (isForeground) next.fg = mapped;
            else next.bg = mapped;
          }
          index += 2;
        } else if (mode === 2) {
          const r = params[index + 2] ?? 0;
          const g = params[index + 3] ?? 0;
          const b = params[index + 4] ?? 0;
          const rgb = `rgb(${r}, ${g}, ${b})`;
          if (isForeground) next.fg = rgb;
          else next.bg = rgb;
          index += 4;
        }
      }
    }
    this.style = next;
  }

  snapshot(): TerminalSnapshot {
    return {
      lines: this.lines.map((line) => line.map((cell) => ({ ch: cell.ch, style: cell.style }))),
      cursorRow: this.row,
      cursorCol: this.col,
      cursorVisible: this.cursorVisible,
    };
  }
}

export interface TerminalRun {
  text: string;
  style: TerminalStyle;
}

export function cellsToRuns(cells: TerminalCell[]): TerminalRun[] {
  const runs: TerminalRun[] = [];
  for (const cell of cells) {
    const last = runs[runs.length - 1];
    if (last && sameTerminalStyle(last.style, cell.style)) last.text += cell.ch;
    else runs.push({ text: cell.ch, style: cell.style });
  }
  return runs;
}

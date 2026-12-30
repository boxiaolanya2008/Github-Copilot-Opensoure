import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Dialog } from '../../components/ui/Dialog';
import { CheckIcon, ChevronRightIcon, CopyIcon, TerminalIcon } from './icons';
import { useClipboard } from './useClipboard';
import type { ToolCardProps } from './types';

const TRIGGER_CLASS =
  'group flex w-full cursor-pointer items-center gap-2 rounded-small text-left text-body-ui leading-body-ui text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';

const COMPACT_TRIGGER_CLASS =
  'group flex w-full cursor-pointer items-center gap-1.5 rounded-small text-left text-body-small leading-body-small text-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';

const OUTPUT_SCROLL_CLASS =
  'h-auto max-h-44 overflow-auto py-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default [scrollbar-width:thin] [scrollbar-color:var(--app-scrollbar-thumb-color)_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:border [&::-webkit-scrollbar-thumb]:border-transparent [&::-webkit-scrollbar-thumb]:bg-[var(--app-scrollbar-thumb-color)] [&::-webkit-scrollbar-thumb]:bg-clip-content [&::-webkit-scrollbar-thumb:hover]:border-0 [&::-webkit-scrollbar-thumb:hover]:bg-[var(--app-scrollbar-thumb-hover-color)] [&::-webkit-scrollbar-thumb:hover]:bg-clip-border';

const CD_PREFIX_RE = /^cd\s+(?:"(~?\/[^"]*)"|'(~?\/[^']*)'|(~?\/\S+))\s*&&\s*/s;
const SHELL_COMPLETED_RE = /\n?<(?:shellId: \S+ completed with exit code (\d+)|exited with exit code (\d+))>\s*$/i;
const DETACHED_RE = /\n?<command started in detached background with shellId: \S+>\s*$/i;
const DETACHED_CAPTURE_RE = /\n?<command started in detached background with shellId: (\S+)>\s*$/i;
const URL_RE = /https?:\/\/[^\s<>"'`]+/g;

const COLLAPSE_DURATION_MS = 200;
const OUTPUT_CLAMP = { maxChars: 1200, maxLines: 18 };

type CommandLanguage = 'powershell' | 'shellscript';

type TokenScope = 'plain' | 'comment' | 'string' | 'keyword' | 'constant' | 'entity' | 'variable';

const SYNTAX_COLOR: Record<TokenScope, string | undefined> = {
  plain: undefined,
  comment: 'var(--syntax-color-comment)',
  string: 'var(--syntax-color-string)',
  keyword: 'var(--syntax-color-keyword)',
  constant: 'var(--syntax-color-constant)',
  entity: 'var(--syntax-color-entity)',
  variable: 'var(--syntax-color-variable)',
};

interface SyntaxToken {
  text: string;
  scope: TokenScope;
}

function createTokenSink(): { tokens: SyntaxToken[]; push: (text: string, scope: TokenScope) => void } {
  const tokens: SyntaxToken[] = [];
  const push = (text: string, scope: TokenScope) => {
    if (!text) return;
    const last = tokens[tokens.length - 1];
    if (last && last.scope === scope) last.text += text;
    else tokens.push({ text, scope });
  };
  return { tokens, push };
}

const PS_VERB_PATTERN =
  'Add|Approve|Assert|Backup|Block|Build|Checkpoint|Clear|Close|Compare|Complete|Compress|Confirm|Connect|Convert|ConvertFrom|ConvertTo|Copy|Debug|Deny|Deploy|Disable|Disconnect|Dismount|Edit|Enable|Enter|Exit|Expand|Export|Find|Format|Get|Grant|Group|Hide|Import|Initialize|Install|Invoke|Join|Limit|Lock|Measure|Merge|Mount|Move|New|Open|Optimize|Out|Ping|Pop|Protect|Publish|Push|Read|Receive|Redo|Register|Remove|Rename|Repair|Request|Reset|Resize|Resolve|Restart|Restore|Resume|Revoke|Save|Search|Select|Send|Set|Show|Skip|Split|Start|Step|Stop|Submit|Suspend|Switch|Sync|Test|Trace|Unblock|Undo|Uninstall|Unlock|Unprotect|Unpublish|Unregister|Update|Use|Wait|Watch|Write';

const PS_CMDLET_RE = new RegExp(`^(?:[\\w.-]+\\\\)?(?:${PS_VERB_PATTERN})-[A-Za-z][\\w.-]*$`, 'i');
const PS_ALIAS_CMDLET_RE = /^(?:foreach-object|where-object|sort-object|tee-object)$/i;

const PS_KEYWORDS = new Set([
  'begin', 'break', 'catch', 'continue', 'data', 'default', 'do', 'dynamicparam', 'else', 'elseif', 'end',
  'exit', 'filter', 'finally', 'for', 'foreach', 'from', 'function', 'if', 'in', 'param', 'process',
  'return', 'switch', 'throw', 'trap', 'try', 'until', 'where', 'while', 'configuration', 'workflow',
]);

const PS_OPERATOR_KEYWORDS = new Set([
  'eq', 'ne', 'lt', 'gt', 'le', 'ge', 'like', 'notlike', 'match', 'notmatch', 'contains', 'notcontains',
  'replace', 'split', 'join', 'is', 'isnot', 'as', 'and', 'or', 'xor', 'not', 'band', 'bor', 'bxor',
  'bnot', 'shl', 'shr', 'f',
]);

const PS_AUTOMATIC_VARS = new Set([
  '_', 'args', 'consolefilename', 'error', 'event', 'eventargs', 'eventsubscriber', 'executioncontext',
  'false', 'home', 'host', 'input', 'iscoreclr', 'islinux', 'ismacos', 'iswindows', 'lastexitcode',
  'matches', 'myinvocation', 'null', 'pid', 'profile', 'pshome', 'psscriptroot', 'psversiontable',
  'pwd', 'shellid', 'stacktrace', 'switch', 'this', 'true',
]);

const SHELL_KEYWORDS = new Set([
  'if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'until', 'do', 'done', 'case', 'esac', 'in',
  'function', 'select', 'time', 'coproc',
]);

const SHELL_BUILTINS = new Set([
  'unfunction', 'continue', 'autoload', 'unsetopt', 'bindkey', 'builtin', 'getopts', 'command', 'declare',
  'unalias', 'history', 'unlimit', 'typeset', 'suspend', 'source', 'printf', 'unhash', 'disown', 'ulimit',
  'return', 'which', 'alias', 'break', 'false', 'print', 'shift', 'times', 'umask', 'unset', 'read',
  'type', 'exec', 'eval', 'wait', 'echo', 'dirs', 'jobs', 'kill', 'hash', 'stat', 'exit', 'test', 'trap',
  'true', 'let', 'set', 'pwd', 'cd', 'fg', 'bg', 'fc', '.', ':',
]);

const SHELL_WRAPPERS = new Set(['sudo', 'env', 'nohup', 'xargs', 'watch']);

function isWordChar(ch: string | undefined): boolean {
  return ch !== undefined && /[A-Za-z0-9_]/.test(ch);
}

function isSpace(ch: string | undefined): boolean {
  return ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n';
}

function scanQuoted(source: string, start: number, quote: string, escape: string | null, doubleQuote: boolean): number {
  let i = start + 1;
  while (i < source.length) {
    const ch = source[i];
    if (escape && ch === escape) {
      i += 2;
      continue;
    }
    if (ch === quote) {
      if (doubleQuote && source[i + 1] === quote) {
        i += 2;
        continue;
      }
      return i + 1;
    }
    i += 1;
  }
  return source.length;
}

function readPowerShellVariable(source: string, start: number): { end: number; scope: TokenScope } {
  if (source[start + 1] === '{') {
    const close = source.indexOf('}', start + 2);
    return { end: close === -1 ? source.length : close + 1, scope: 'plain' };
  }
  if (source[start + 1] === '(') return { end: start + 1, scope: 'plain' };
  const match = /^\$([A-Za-z_][A-Za-z0-9_:]*|\?|\$|\^)/.exec(source.slice(start));
  if (!match) return { end: start + 1, scope: 'plain' };
  const name = match[1].toLowerCase();
  if (PS_AUTOMATIC_VARS.has(name)) return { end: start + match[0].length, scope: 'constant' };
  if (name.startsWith('env:')) return { end: start + match[0].length, scope: 'constant' };
  return { end: start + match[0].length, scope: 'plain' };
}

function readShellVariable(source: string, start: number): { end: number; scope: TokenScope } {
  if (source[start + 1] === '{') {
    const close = source.indexOf('}', start + 2);
    return { end: close === -1 ? source.length : close + 1, scope: 'plain' };
  }
  if (source[start + 1] === '(') return { end: start + 1, scope: 'plain' };
  const special = /^\$([@*#?\-$!_])(?!\w)/.exec(source.slice(start));
  if (special) return { end: start + special[0].length, scope: 'constant' };
  const positional = /^\$(\d)(?!\w)/.exec(source.slice(start));
  if (positional) return { end: start + positional[0].length, scope: 'variable' };
  const normal = /^\$([A-Za-z_][A-Za-z0-9_]*)/.exec(source.slice(start));
  if (normal) return { end: start + normal[0].length, scope: 'plain' };
  return { end: start + 1, scope: 'plain' };
}

function tokenizePowerShell(source: string): SyntaxToken[] {
  const { tokens, push } = createTokenSink();
  let i = 0;
  while (i < source.length) {
    const ch = source[i];

    if (source.startsWith('<#', i)) {
      const close = source.indexOf('#>', i + 2);
      const end = close === -1 ? source.length : close + 2;
      push(source.slice(i, end), 'comment');
      i = end;
      continue;
    }

    if (ch === '#') {
      let end = source.indexOf('\n', i);
      if (end === -1) end = source.length;
      push(source.slice(i, end), 'comment');
      i = end;
      continue;
    }

    if (ch === '@' && (source[i + 1] === '"' || source[i + 1] === "'") && /^[ \t]*\r?\n/.test(source.slice(i + 2))) {
      const quote = source[i + 1];
      const closer = `\n${quote}@`;
      const close = source.indexOf(closer, i + 2);
      const end = close === -1 ? source.length : close + closer.length;
      push(source.slice(i, end), 'string');
      i = end;
      continue;
    }

    if (ch === "'") {
      const end = scanQuoted(source, i, "'", null, true);
      push(source.slice(i, end), 'string');
      i = end;
      continue;
    }

    if (ch === '"') {
      let j = i + 1;
      let segmentStart = i;
      while (j < source.length) {
        const c = source[j];
        if (c === '`') {
          j += 2;
          continue;
        }
        if (c === '"') {
          if (source[j + 1] === '"') {
            j += 2;
            continue;
          }
          j += 1;
          break;
        }
        if (c === '$') {
          const variable = readPowerShellVariable(source, j);
          if (variable.end > j + 1) {
            push(source.slice(segmentStart, j), 'string');
            push(source.slice(j, variable.end), variable.scope);
            j = variable.end;
            segmentStart = j;
            continue;
          }
        }
        j += 1;
      }
      push(source.slice(segmentStart, Math.min(j, source.length)), 'string');
      i = Math.min(j, source.length);
      continue;
    }

    if (ch === '$') {
      const variable = readPowerShellVariable(source, i);
      push(source.slice(i, variable.end), variable.scope);
      i = variable.end;
      continue;
    }

    if (ch === '-' && /[A-Za-z]/.test(source[i + 1] ?? '')) {
      const match = /^-([A-Za-z]+)/.exec(source.slice(i));
      if (match && PS_OPERATOR_KEYWORDS.has(match[1].toLowerCase())) {
        const full = /^-[A-Za-z]+/.exec(source.slice(i))?.[0] ?? match[0];
        push(full, 'keyword');
        i += full.length;
      } else {
        const param = /^-[A-Za-z][\w-]*/.exec(source.slice(i))?.[0] ?? '-';
        push(param, 'variable');
        i += param.length;
      }
      continue;
    }

    if (/[A-Za-z_\\]/.test(ch)) {
      const word = /^[A-Za-z_][A-Za-z0-9_.-]*/.exec(source.slice(i))?.[0] ?? ch;
      const lower = word.toLowerCase();
      if (PS_CMDLET_RE.test(word) || PS_ALIAS_CMDLET_RE.test(word)) push(word, 'constant');
      else if (PS_KEYWORDS.has(lower)) push(word, 'keyword');
      else push(word, 'plain');
      i += word.length;
      continue;
    }

    if (/[0-9]/.test(ch) && !isWordChar(source[i - 1])) {
      const num = /^(?:0x[\da-f]+|(?:\d+\.\d+|\d+)(?:e[+-]?\d+)?)[ld]?(?:[kmgtp]b)?/i.exec(source.slice(i))?.[0] ?? ch;
      push(num, 'constant');
      i += num.length;
      continue;
    }

    if ('|&;=+*/%!<>'.includes(ch)) {
      const two = source.slice(i, i + 2);
      const op = two === '&&' || two === '||' || two === '>>' || two === '<<' || two === '+=' || two === '-=' || two === '*=' || two === '/=' || two === '==' || two === '!='
        ? two
        : ch;
      push(op, 'keyword');
      i += op.length;
      continue;
    }

    push(ch, 'plain');
    i += 1;
  }
  return tokens;
}

function tokenizeShell(source: string): SyntaxToken[] {
  const { tokens, push } = createTokenSink();
  let i = 0;
  let expectCommand = true;
  while (i < source.length) {
    const ch = source[i];

    if (ch === '#' && (i === 0 || /\s/.test(source[i - 1] ?? ''))) {
      let end = source.indexOf('\n', i);
      if (end === -1) end = source.length;
      push(source.slice(i, end), 'comment');
      i = end;
      continue;
    }

    if (ch === '\\' && source[i + 1] === '\n') {
      push('\\\n', 'plain');
      i += 2;
      continue;
    }

    if (ch === "'" || (ch === '$' && source[i + 1] === "'")) {
      const quoteStart = ch === '$' ? i + 1 : i;
      const end = scanQuoted(source, quoteStart, "'", ch === '$' ? '\\' : null, false);
      push(source.slice(i, end), 'string');
      i = end;
      if (expectCommand) expectCommand = false;
      continue;
    }

    if (ch === '"') {
      let j = i + 1;
      let segmentStart = i;
      while (j < source.length) {
        const c = source[j];
        if (c === '\\') {
          j += 2;
          continue;
        }
        if (c === '"') {
          j += 1;
          break;
        }
        if (c === '$') {
          const variable = readShellVariable(source, j);
          if (variable.end > j + 1) {
            push(source.slice(segmentStart, j), 'string');
            push(source.slice(j, variable.end), variable.scope);
            j = variable.end;
            segmentStart = j;
            continue;
          }
        }
        j += 1;
      }
      push(source.slice(segmentStart, Math.min(j, source.length)), 'string');
      i = Math.min(j, source.length);
      expectCommand = false;
      continue;
    }

    if (ch === '$') {
      const variable = readShellVariable(source, i);
      push(source.slice(i, variable.end), variable.scope);
      i = variable.end;
      expectCommand = false;
      continue;
    }

    if (ch === '\n' || ch === ';' || ch === '|' || ch === '&') {
      const two = source.slice(i, i + 2);
      const op = two === '&&' || two === '||' || two === ';;' ? two : ch;
      push(op, 'keyword');
      i += op.length;
      expectCommand = true;
      continue;
    }

    if (ch === '(' || ch === '{' || ch === '`') {
      push(ch, 'plain');
      i += 1;
      expectCommand = true;
      continue;
    }

    if (/[0-9]/.test(ch) && (i === 0 || isSpace(source[i - 1]))) {
      const redirect = /^[0-9]?(?:>&[0-9]+|>>|<<|<&|[<>])(?=\s|$|[;&|)])/.exec(source.slice(i))?.[0];
      if (redirect) {
        push(redirect, 'keyword');
        i += redirect.length;
        continue;
      }
    }

    if (ch === '>' || ch === '<' || ch === '=' || ch === '!' || ch === '+') {
      const two = source.slice(i, i + 2);
      const op = two === '>>' || two === '<<' || two === '2>' || two === '1>' || two === '=~' || two === '!=' || two === '+=' ? two : ch;
      push(op, 'keyword');
      i += op.length;
      continue;
    }

    if (ch === '-' && (isWordChar(source[i + 1]) || source[i + 1] === '-') && (i === 0 || isSpace(source[i - 1]))) {
      const option = /^-{1,2}[\w.,:=/@%+-]+/.exec(source.slice(i))?.[0] ?? '-';
      push(option, 'constant');
      i += option.length;
      expectCommand = false;
      continue;
    }

    if (!isSpace(ch)) {
      const word = /^[A-Za-z0-9_@%+=:,./\\~-][A-Za-z0-9_@%+=:,./\\~-]*/.exec(source.slice(i))?.[0];
      if (word) {
        const lower = word.toLowerCase();
        if (expectCommand) {
          if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(word)) {
            push(word, 'plain');
          } else if (SHELL_BUILTINS.has(lower) || lower === 'true' || lower === 'false') {
            push(word, 'constant');
            expectCommand = false;
          } else if (SHELL_KEYWORDS.has(lower)) {
            push(word, 'keyword');
            expectCommand = lower === 'time' || lower === 'function';
          } else {
            push(word, 'entity');
            expectCommand = SHELL_WRAPPERS.has(lower);
          }
        } else if (SHELL_KEYWORDS.has(lower) && lower !== 'in') {
          push(word, 'keyword');
        } else if (lower === 'true' || lower === 'false') {
          push(word, 'constant');
        } else if (/^\d+(?:\.\d+)?$/.test(word)) {
          push(word, 'constant');
        } else {
          push(word, 'plain');
        }
        i += word.length;
        continue;
      }
    }

    push(ch, 'plain');
    i += 1;
  }
  return tokens;
}

export function tokenizeCommand(command: string, language: CommandLanguage): SyntaxToken[] {
  return language === 'powershell' ? tokenizePowerShell(command) : tokenizeShell(command);
}

function HighlightedCommand({ command, language }: { command: string; language: CommandLanguage }) {
  const tokens = useMemo(() => tokenizeCommand(command, language), [command, language]);
  return (
    <>
      {tokens.map((token, index) => {
        const color = SYNTAX_COLOR[token.scope];
        if (!color) {
          return (
            <span key={index} data-syntax-token="plain">
              {token.text}
            </span>
          );
        }
        return (
          <span key={index} data-syntax-token={token.scope} style={{ color }}>
            {token.text}
          </span>
        );
      })}
    </>
  );
}

interface BashArguments {
  command: string;
  description: string;
}

interface BashResult {
  output: string;
  exitCode?: number;
  error: string;
}

function parseObject(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function readString(record: Record<string, unknown> | null, keys: string[]): string {
  if (!record) return '';
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) return value;
  }
  return '';
}

function parseArguments(message: ToolCardProps['message']): BashArguments {
  const args = parseObject(message.arguments) ?? parseObject(message.content);
  const command = readString(args, ['command', 'cmd', 'script']);
  const fallbackCommand =
    !args && !command && typeof message.content === 'string' && !message.content.trim().startsWith('{')
      ? message.content
      : '';
  return {
    command: (command || fallbackCommand).trim(),
    description: readString(args, ['description', 'title']).trim(),
  };
}

function readExitCode(record: Record<string, unknown>): number | undefined {
  for (const key of ['exitCode', 'exit_code', 'exitcode']) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) return Number(value.trim());
  }
  return undefined;
}

function combineChunks(chunks: unknown): string {
  if (!Array.isArray(chunks)) return '';
  let text = '';
  let previousStream: string | undefined;
  for (const chunk of chunks) {
    if (!chunk || typeof chunk !== 'object') continue;
    const record = chunk as Record<string, unknown>;
    const stream = typeof record.stream === 'string' ? record.stream : undefined;
    const content = typeof record.content === 'string' ? record.content : '';
    if (stream && stream !== previousStream) {
      if (text && !text.endsWith('\n')) text += '\n';
      text += `[${stream}] `;
    } else if (!stream && previousStream) {
      if (text && !text.endsWith('\n')) text += '\n';
      text += '[output] ';
    }
    text += content;
    previousStream = stream;
  }
  return text;
}

function extractResult(result: unknown, depth = 0): BashResult {
  if (result === null || result === undefined) return { output: '', error: '' };
  if (typeof result === 'string') return { output: result, error: '' };
  if (typeof result === 'number' || typeof result === 'boolean') return { output: String(result), error: '' };
  if (typeof result === 'object' && !Array.isArray(result) && depth < 2) {
    const record = result as Record<string, unknown>;
    const error = typeof record.error === 'string' ? record.error : '';
    const exitCode = readExitCode(record);
    const stdout = typeof record.stdout === 'string' ? record.stdout : '';
    const stderr = typeof record.stderr === 'string' ? record.stderr : '';
    if (stdout || stderr) {
      let output = stdout;
      if (stderr) {
        if (output && !output.endsWith('\n')) output += '\n';
        output += `[stderr] ${stderr}`;
      }
      return { output, exitCode, error };
    }
    if (Array.isArray(record.outputChunks)) {
      const combined = combineChunks(record.outputChunks);
      if (combined) return { output: combined, exitCode, error };
    }
    for (const key of ['output', 'content', 'text']) {
      if (typeof record[key] === 'string') {
        return { output: record[key] as string, exitCode, error };
      }
    }
    if (record.result !== undefined) {
      const nested = extractResult(record.result, depth + 1);
      return {
        output: nested.output,
        exitCode: exitCode ?? nested.exitCode,
        error: error || nested.error,
      };
    }
    return { output: '', exitCode, error };
  }
  try {
    return { output: JSON.stringify(result, null, 2), error: '' };
  } catch {
    return { output: '', error: '' };
  }
}

function stripTrailingMarkers(text: string): string {
  return text.replace(SHELL_COMPLETED_RE, '').replace(DETACHED_RE, '').trim();
}

function detachedShellId(text: string): string | undefined {
  return text.match(DETACHED_CAPTURE_RE)?.[1];
}

function previewCommand(command: string): string {
  const trimmed = command.trim();
  if (!trimmed) return '';
  return trimmed.replace(CD_PREFIX_RE, '').replace(/[\r\n]+/g, ' ').trim();
}

function commandLanguageOf(message: ToolCardProps['message']): CommandLanguage {
  return message.toolName?.trim().toLowerCase() === 'powershell' ? 'powershell' : 'shellscript';
}

function hasOutputText(text: string): boolean {
  return text.trim().length > 0;
}

function clampOutput(text: string, limits: { maxChars: number; maxLines: number }): { text: string; isClamped: boolean } {
  let next = text;
  let isClamped = false;
  const lines = next.split('\n');
  if (lines.length > limits.maxLines) {
    next = lines.slice(0, limits.maxLines).join('\n');
    isClamped = true;
  }
  if (next.length > limits.maxChars) {
    next = next.slice(0, limits.maxChars);
    isClamped = true;
  }
  return { text: next, isClamped };
}

function parseTime(value: string | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function formatElapsed(startedAt: string | undefined, now: number): string {
  const start = startedAt ? new Date(startedAt).getTime() : Number.NaN;
  if (!Number.isFinite(start)) return '0s';
  const elapsed = now - start;
  if (elapsed < 0) return '0s';
  const seconds = Math.floor(elapsed / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function formatRunDuration(ms: number): string {
  if (!Number.isFinite(ms)) return '—';
  const rounded = Math.round(ms);
  if (rounded < 1000) return `${rounded}ms`;
  if (ms < 60000) {
    const tenths = Math.round(ms / 100);
    return tenths >= 600 ? '1m 0s' : `${(tenths / 10).toFixed(1)}s`;
  }
  const seconds = Math.round(ms / 1000);
  if (seconds >= 3600) return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

const STARTED_DATE_FORMAT = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const STARTED_TIME_FORMAT = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'UTC' });

function formatStartedAt(value: string | undefined): string {
  const date = value ? new Date(value) : new Date(Number.NaN);
  if (Number.isNaN(date.getTime())) return 'Invalid Date';
  const local = new Date(0);
  local.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());
  local.setUTCHours(date.getHours(), date.getMinutes(), date.getSeconds(), date.getMilliseconds());
  return `${STARTED_DATE_FORMAT.format(local)} · ${STARTED_TIME_FORMAT.format(local)}`;
}

function formatBytes(count: number): string {
  if (count < 1024) return `${count} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = count / 1024;
  let index = 0;
  while (index < units.length - 1 && Number(value.toFixed(1)) >= 1024) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(1)} ${units[index]}`;
}

function renderLinkedText(text: string): ReactNode {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  URL_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = URL_RE.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    const href = match[0];
    nodes.push(
      <a
        key={`url-${key++}`}
        href={href}
        target="_blank"
        rel="noreferrer noopener"
        className="text-accent hover:underline cursor-pointer break-all"
      >
        {href}
      </a>,
    );
    lastIndex = match.index + href.length;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

type BashStatus = 'running' | 'failed' | 'stopped' | 'completed';

function statusOf(message: ToolCardProps['message'], exitCode: number | undefined): BashStatus {
  const status = message.status;
  if (status === 'running' || status === 'streaming') return 'running';
  if (status === 'cancelled' || status === 'interrupted') return 'stopped';
  if (status === 'failed' || status === 'error' || message.success === false || message.isError === true) return 'failed';
  if (exitCode !== undefined && exitCode !== 0 && message.success !== true) return 'failed';
  return 'completed';
}

function ShimmerLabel({ text, className }: { text: string; className?: string }) {
  const spread = Math.max(24, Math.round(text.length * 2));
  const style = {
    '--text-shimmer-duration': '2s',
    '--text-shimmer-time-scale': '0.65',
    '--text-shimmer-spread': `${spread}px`,
  } as CSSProperties;
  return (
    <span data-text-shimmer="" className={className} style={style}>
      {text}
      <span className="text-shimmer-overlay" aria-hidden="true">
        <span className="text-shimmer-overlay-text" data-text={text} />
      </span>
    </span>
  );
}

function useElapsedLabel(startedAt: string | undefined, enabled: boolean): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [enabled]);
  return enabled ? formatElapsed(startedAt, now) : null;
}

function CollapsiblePanel({ open, children }: { open: boolean; children: ReactNode }) {
  const [mounted, setMounted] = useState(open);
  const [expanded, setExpanded] = useState(open);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const frame = window.requestAnimationFrame(() => setExpanded(true));
      return () => window.cancelAnimationFrame(frame);
    }
    setExpanded(false);
    const timer = window.setTimeout(() => setMounted(false), COLLAPSE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [open]);

  if (!open && !mounted) return null;

  const padded = open && expanded ? '-mx-1 -mb-1 px-1 pb-1 pt-1' : '';
  return (
    <div
      className="grid transition-[grid-template-rows] ease-[cubic-bezier(0.32,0.72,0,1)]"
      style={{ gridTemplateRows: open && expanded ? '1fr' : '0fr', transitionDuration: `${COLLAPSE_DURATION_MS}ms` }}
    >
      <div
        aria-hidden={open ? undefined : true}
        data-collapsible-panel-clip-state={open ? 'open' : 'closed'}
        className={`min-h-0 overflow-hidden ${padded}`.trim()}
        {...(!open ? ({ inert: '' } as Record<string, string>) : {})}
      >
        {mounted ? children : null}
      </div>
    </div>
  );
}

const OVERLAY_BUTTON_CLASS =
  'inline-flex size-6 shrink-0 items-center justify-center rounded-small text-muted hover:bg-muted hover:text-default focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default';

export interface BashToolProps extends ToolCardProps {
  /** Tight single-row layout for a bash tool nested inside a tool group: chevron + title first line, flush card body. */
  compact?: boolean;
  /** Original oO `flush` mode: no outer border/radius, command/empty padding only on the vertical axis. */
  flush?: boolean;
  /** Original oO `quietWhenEmpty`: hide the output section when the empty message would just be `No output`. */
  quietWhenEmpty?: boolean;
}

export function BashTool({ message, className, compact = false, flush: flushProp = false, quietWhenEmpty = false }: BashToolProps) {
  const { command, description } = useMemo(() => parseArguments(message), [message]);
  const parsedResult = useMemo(() => extractResult(message.result), [message.result]);
  const exitCode =
    parsedResult.exitCode ??
    message.exitCode ??
    (() => {
      const raw = typeof message.result === 'string' ? message.result : '';
      const marker = raw.match(SHELL_COMPLETED_RE);
      const code = marker?.[1] ?? marker?.[2];
      return code !== undefined ? Number(code) : undefined;
    })();

  const language = commandLanguageOf(message);
  const status = statusOf(message, exitCode);
  const running = status === 'running';
  const failed = status === 'failed';
  const flush = compact || flushProp;

  const resultText = failed ? parsedResult.error || parsedResult.output : parsedResult.output || parsedResult.error;
  const rawMarkerText = typeof message.result === 'string' ? message.result : resultText;
  const detached = DETACHED_RE.test(rawMarkerText) || detachedShellId(rawMarkerText) !== undefined;
  const rawOutput = stripTrailingMarkers(resultText);
  const hasOutput = hasOutputText(rawOutput);
  const clampState = useMemo(() => clampOutput(rawOutput, OUTPUT_CLAMP), [rawOutput]);
  const showRawButton = clampState.isClamped;

  const [expanded, setExpanded] = useState(false);
  const [rawOpen, setRawOpen] = useState(false);
  const { copy: copyOutput, copied: copiedOutput } = useClipboard();
  const { copy: copyRaw, copied: copiedRaw } = useClipboard();

  const label = description ? description.charAt(0).toUpperCase() + description.slice(1) : 'Bash';
  const preview = previewCommand(command);
  const startedAt = message.startedAt ?? message.createdAt;
  const elapsed = useElapsedLabel(startedAt, running && !expanded);
  const announce = preview ? `${label}: ${preview}` : label;

  const emptyMessage = running
    ? 'Running…'
    : detached
      ? exitCode !== undefined
        ? `Process exited with code ${exitCode}`
        : 'Started in background'
      : failed && exitCode !== undefined && exitCode !== 0
        ? `Process exited with code ${exitCode}`
        : 'No output';

  const showOutputSection = !quietWhenEmpty || hasOutput || emptyMessage !== 'No output';

  const metaItems: { label: string; value: string }[] = [];
  const startedMs = parseTime(startedAt);
  if (startedMs !== null) metaItems.push({ label: 'Started', value: formatStartedAt(startedAt) });
  const completedMs = parseTime(message.completedAt);
  const isFinished = !running;
  if (isFinished && startedMs !== null && completedMs !== null && completedMs >= startedMs) {
    metaItems.push({ label: 'Duration', value: formatRunDuration(completedMs - startedMs) });
  } else if (
    isFinished &&
    typeof message.durationMs === 'number' &&
    Number.isFinite(message.durationMs) &&
    message.durationMs >= 0
  ) {
    metaItems.push({ label: 'Duration', value: formatRunDuration(message.durationMs) });
  }
  if (hasOutput) metaItems.push({ label: 'Output', value: formatBytes(new TextEncoder().encode(rawOutput).length) });

  const bodyClass = flush ? 'w-full' : 'w-full overflow-hidden rounded-medium border border-muted bg-default';
  const commandPadding = flush ? 'py-2' : 'px-3 py-2';
  const outputPadding = flush ? '' : 'px-3';

  const body = (
    <div className={bodyClass}>
      <div className={commandPadding} data-selectable="true">
        <pre className="whitespace-pre-wrap break-all font-mono text-code-block leading-code-block text-default">
          <span className="select-none text-muted" data-testid="bash-command-prompt">$ </span>
          {command ? <HighlightedCommand command={command} language={language} /> : '(no command provided)'}
        </pre>
      </div>
      {showOutputSection ? (
        <div className="border-t border-muted" data-testid="tool-call-output">
          {hasOutput ? (
            <div className="relative w-full">
              <div className="absolute top-2 right-3 z-10 flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Copy output"
                  title={copiedOutput ? 'Copied' : 'Copy output'}
                  data-testid="bash-output-copy"
                  data-copied={copiedOutput ? '' : undefined}
                  onClick={() => {
                    void copyOutput(rawOutput);
                  }}
                  className={OVERLAY_BUTTON_CLASS}
                >
                  {copiedOutput ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
                </button>
                {showRawButton ? (
                  <button
                    type="button"
                    aria-label="Raw command output"
                    title="Raw command output"
                    onClick={() => setRawOpen(true)}
                    className={OVERLAY_BUTTON_CLASS}
                  >
                    <TerminalIcon size={12} />
                  </button>
                ) : null}
              </div>
              <div
                data-selectable="true"
                className={`${OUTPUT_SCROLL_CLASS} ${outputPadding} ${showRawButton ? 'pr-24' : 'pr-12'}`.trim()}
              >
                <pre
                  className={`min-w-0 whitespace-pre-wrap break-all font-mono text-code-block leading-code-block ${
                    failed ? 'text-danger' : 'text-muted'
                  }`}
                  data-output-state={failed ? 'error' : 'normal'}
                >
                  {renderLinkedText(clampState.text)}
                </pre>
              </div>
            </div>
          ) : (
            <div className={`text-body-ui leading-body-ui text-muted ${flush ? 'py-2' : 'px-3 py-2'}`}>{emptyMessage}</div>
          )}
        </div>
      ) : null}
      {metaItems.length > 0 ? (
        <dl
          data-testid="tool-call-meta"
          data-agent-transcript-ancillary=""
          className="flex flex-wrap gap-x-4 gap-y-1 border-t border-muted px-3 py-2 text-body-small text-muted"
        >
          {metaItems.map((item) => (
            <div key={item.label} className="flex min-w-0 items-baseline gap-1">
              <dt className="shrink-0 text-muted">{item.label}</dt>
              <dd className="min-w-0 break-words text-default">{item.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );

  return (
    <div className={`flex justify-start ${className ?? ''}`} data-testid="tool-call-row">
      <div className="w-full min-w-0" style={{ marginBottom: compact ? 4 : 8 }}>
        <div data-testid="bash-tool-call" data-a11y-chat-announcement="cli-command" className="min-w-0">
          <button
            type="button"
            data-disclosure-row-button=""
            aria-expanded={expanded}
            aria-label={announce}
            onClick={() => setExpanded((value) => !value)}
            className={compact ? COMPACT_TRIGGER_CLASS : TRIGGER_CLASS}
            {...(expanded ? ({ 'data-panel-open': '' } as Record<string, string>) : {})}
          >
            <span className="inline-flex size-3.5 shrink-0 items-center justify-center text-muted">
              {compact ? (
                <ChevronRightIcon size={12} className={`transition-transform ${expanded ? 'rotate-90' : ''}`} />
              ) : (
                <TerminalIcon size={12} />
              )}
            </span>
            <span className={`flex ${compact ? '' : 'h-[1lh]'} min-w-0 items-baseline gap-2`}>
              {running ? (
                <ShimmerLabel text={label} className="min-w-0 truncate" />
              ) : (
                <span className="min-w-0 truncate">{label}</span>
              )}
              {!expanded && preview ? (
                <span className="min-w-0 max-w-[250px] truncate font-mono text-code-inline text-disabled">{preview}</span>
              ) : null}
              {elapsed ? (
                <>
                  <span className="shrink-0 text-disabled">·</span>
                  <span className="shrink-0 text-disabled">{elapsed}</span>
                </>
              ) : null}
            </span>
          </button>
          <CollapsiblePanel open={expanded}>{body}</CollapsiblePanel>
        </div>
      </div>
      <Dialog
        open={rawOpen}
        onOpenChange={setRawOpen}
        title="Raw command output"
        width="xlarge"
        position="center"
        aria-label="Raw command output"
        footer={
          <div className="flex w-full items-center justify-end gap-2">
            <button
              type="button"
              aria-label="Copy raw output"
              onClick={() => {
                void copyRaw(rawOutput);
              }}
              className="inline-flex h-7 items-center gap-1.5 rounded-medium border border-muted bg-default px-2.5 text-body-small text-default hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-default"
            >
              {copiedRaw ? 'Copied' : 'Copy'}
            </button>
          </div>
        }
      >
        <pre
          data-selectable="true"
          className="max-h-[50vh] overflow-auto whitespace-pre-wrap break-all font-mono text-code-block leading-code-block text-default"
        >
          {rawOutput}
        </pre>
      </Dialog>
    </div>
  );
}

export default BashTool;

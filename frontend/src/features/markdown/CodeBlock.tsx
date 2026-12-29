import { useEffect, useRef, useState, type ReactNode } from 'react';

const LANGUAGE_LABELS: Record<string, string> = {
  bash: 'Bash', c: 'C', cpp: 'C++', cs: 'C#', csharp: 'C#', css: 'CSS', diff: 'Diff',
  dockerfile: 'Dockerfile', go: 'Go', html: 'HTML', java: 'Java', js: 'JavaScript',
  javascript: 'JavaScript', json: 'JSON', jsx: 'JSX', markdown: 'Markdown', md: 'Markdown',
  mdx: 'MDX', plaintext: 'Plain text', powershell: 'PowerShell', ps1: 'PowerShell',
  py: 'Python', python: 'Python', rb: 'Ruby', ruby: 'Ruby', rs: 'Rust', rust: 'Rust',
  sh: 'Bash', shell: 'Shell', shellscript: 'Shell', sql: 'SQL', swift: 'Swift',
  text: 'Plain text', toml: 'TOML', ts: 'TypeScript', tsx: 'TSX', typescript: 'TypeScript',
  xml: 'XML', yml: 'YAML', yaml: 'YAML', zsh: 'Zsh',
};

export function formatLanguage(language?: string): string {
  if (!language) return 'Code';
  const normalized = language.trim().toLowerCase();
  if (!normalized) return 'Code';
  const known = LANGUAGE_LABELS[normalized];
  if (known) return known;
  return normalized
    .split(/[-_.]+/)
    .filter((part) => part.length > 0)
    .map((part) => (part.length <= 3 ? part.toUpperCase() : `${part[0].toUpperCase()}${part.slice(1)}`))
    .join(' ') || 'Code';
}

export async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

function CopyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M3.5 10.5V4a1.5 1.5 0 0 1 1.5-1.5h5.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3 8.5 6.5 12 13 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const SIZE_CLASSES = {
  small: 'text-body-small leading-body-small',
  medium: 'text-code-block leading-code-block',
  large: 'text-body-medium leading-body-medium',
} as const;

export interface CodeBlockProps {
  code: string;
  language?: string;
  showHeader?: boolean;
  showLineNumbers?: boolean;
  headerActions?: ReactNode;
  size?: keyof typeof SIZE_CLASSES;
  className?: string;
  contentClassName?: string;
}

export function CodeBlock({
  code,
  language,
  showHeader = false,
  showLineNumbers = false,
  headerActions,
  size = 'medium',
  className,
  contentClassName,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | undefined>(undefined);
  const displayLanguage = formatLanguage(language);
  const copyLabel = language ? `Copy ${displayLanguage} code` : 'Copy code';
  const normalized = code.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const lineCount = normalized.endsWith('\n') ? lines.length - 1 : lines.length;

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const handleCopy = async () => {
    const ok = await writeClipboard(code);
    if (!ok) return;
    setCopied(true);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 1500);
  };

  const actions = (
    <div
      className={`pointer-events-none opacity-0 transition-opacity duration-150 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100${headerActions ? ' flex items-center gap-1' : ''}`}
      data-testid="code-block-copy-action"
    >
      {headerActions}
      <button
        type="button"
        aria-label={copyLabel}
        title={copied ? 'Copied' : copyLabel}
        onClick={handleCopy}
        className="inline-flex size-6 items-center justify-center rounded-small text-muted hover:bg-button-invisible-hover hover:text-default focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus-default"
      >
        {copied ? <CheckIcon /> : <CopyIcon />}
      </button>
    </div>
  );

  const codeElement = (
    <pre className={`m-0 font-mono ${SIZE_CLASSES[size]}`}>
      <code className={language ? `language-${language}` : undefined}>{normalized}</code>
    </pre>
  );

  return (
    <div className={`group relative overflow-hidden rounded-medium border border-muted bg-muted ${className ?? ''}`} data-testid="code-block">
      {showHeader ? (
        <div className="flex items-center justify-between gap-2 pt-2 pr-2 pl-4" data-testid="code-block-toolbar">
          <div
            className="text-body-small leading-[round(var(--text-body-small)*var(--leading-body-small),1px)] text-muted"
            data-code-block-language=""
            data-selectable="true"
          >
            {displayLanguage}
          </div>
          {actions}
        </div>
      ) : null}
      <div
        className={`overflow-x-auto p-4 outline-none${showHeader ? ' pt-2' : ''}${contentClassName ? ` ${contentClassName}` : ''}`}
        data-selectable="true"
        tabIndex={0}
      >
        {showLineNumbers ? (
          <div className="flex w-fit min-w-full">
            <div
              className={`select-none pr-4 text-right text-muted ${SIZE_CLASSES[size]}`}
              data-testid="code-block-line-numbers"
              aria-hidden="true"
            >
              {Array.from({ length: Math.max(1, lineCount) }, (_, index) => (
                <div key={index}>{index + 1}</div>
              ))}
            </div>
            {codeElement}
          </div>
        ) : (
          codeElement
        )}
      </div>
    </div>
  );
}

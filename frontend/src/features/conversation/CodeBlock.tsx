import { CopyButton } from './CopyButton';

interface CodeBlockProps {
  code: string;
  language?: string;
}

export function CodeBlock({ code, language }: CodeBlockProps) {
  const normalizedLanguage = language?.trim() || 'text';

  return (
    <div className="conv-code-block">
      <div className="conv-code-block-header">
        <span className="conv-code-language">{normalizedLanguage}</span>
        <CopyButton text={code} label="Copy" ariaLabel="Copy code" />
      </div>
      <pre className="conv-code-block-pre">
        <code className={`language-${normalizedLanguage}`}>{code}</code>
      </pre>
    </div>
  );
}

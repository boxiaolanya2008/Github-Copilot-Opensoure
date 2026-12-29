import { useState } from 'react';
import type { RepositoryFile } from '@shared/domain/repositories';
import { fileNameOf, languageTone } from './format';

export interface CodeViewerProps {
  file: RepositoryFile;
}

export function CodeViewer({ file }: CodeViewerProps) {
  const [copied, setCopied] = useState(false);
  const lines = file.content.length > 0 ? file.content.replace(/\n$/, '').split('\n') : [];

  const copyPath = async () => {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(file.path);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="repo-file-viewer">
      <div className="repo-file-bar">
        <div className="repo-file-bar-title">
          <span className={`repo-lang repo-lang--${languageTone(file.language)}`}>{file.language}</span>
          <span className="repo-file-name">{fileNameOf(file.path)}</span>
          <span className="subtle">{file.size} B</span>
        </div>
        <button type="button" className="ui-btn ui-btn--sm" onClick={() => void copyPath()}>
          {copied ? 'Copied path' : 'Copy path'}
        </button>
      </div>
      {file.isBinary ? (
        <div className="repo-file-binary">This binary file cannot be previewed inline.</div>
      ) : lines.length === 0 ? (
        <div className="repo-file-empty">This file is empty.</div>
      ) : (
        <div className="repo-code-scroll">
          <pre className="repo-code" aria-label={`${file.path} source`}>
            {lines.map((line, index) => (
              <div className="repo-code-line" key={index}>
                <span className="repo-code-lineno" aria-hidden="true">
                  {index + 1}
                </span>
                <span className="repo-code-text">{line.length > 0 ? line : ' '}</span>
              </div>
            ))}
          </pre>
        </div>
      )}
    </div>
  );
}

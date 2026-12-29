import type { ReactNode } from 'react';
import { cx } from '@/lib/utils';
import './onboarding.css';

const EMOJI_GLYPHS: Record<string, string> = {
  sparkles: '✨',
  rocket: '🚀',
  robot: '🤖',
  bolt: '⚡',
  tada: '🎉',
  heart: '💙',
  wave: '👋',
  copilot: '🤖',
};

const TOKEN_PATTERN = /(https?:\/\/[^\s]+|`[^`]+`|:[a-z0-9_+-]+:)/gi;

export interface GitHubTitleTextProps {
  text: string;
  className?: string;
}

export function GitHubTitleText({ text, className }: GitHubTitleTextProps) {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const pattern = new RegExp(TOKEN_PATTERN.source, TOKEN_PATTERN.flags);
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    const token = match[0];
    if (token.startsWith('http')) {
      nodes.push(
        <a key={`${match.index}-url`} className="onboarding-title-link" href={token} target="_blank" rel="noreferrer">
          {token}
        </a>,
      );
    } else if (token.startsWith('`')) {
      nodes.push(
        <code key={`${match.index}-code`} className="onboarding-title-code">
          {token.slice(1, -1)}
        </code>,
      );
    } else {
      const name = token.slice(1, -1).toLowerCase();
      const glyph = EMOJI_GLYPHS[name];
      if (glyph) {
        nodes.push(
          <span key={`${match.index}-emoji`} className="onboarding-title-emoji" role="img" aria-label={name}>
            {glyph}
          </span>,
        );
      } else {
        nodes.push(token);
      }
    }
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return <span className={cx('onboarding-title-text', className)}>{nodes}</span>;
}

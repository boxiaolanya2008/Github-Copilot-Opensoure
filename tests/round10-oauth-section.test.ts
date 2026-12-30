import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GitHubSettingsView } from '../frontend/src/features/settings/views/GitHubSettingsView';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = readFileSync(
  path.join(root, 'frontend/src/features/settings/views/GitHubSettingsView.tsx'),
  'utf8',
).replace(/\r\n/g, '\n');

function customOverrideMarkup(): string {
  const start = source.indexOf('function OAuthOverrideForm');
  const end = source.indexOf('function OAuthStatusSection');
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return source.slice(start, end);
}

describe('R10-06 GitHub OAuth custom override section', () => {
  it('renders the custom OAuth override expanded without a collapse toggle', () => {
    const form = customOverrideMarkup();
    expect(form).not.toMatch(/\bopen\b/);
    expect(form).not.toContain('aria-expanded');
    expect(form).not.toContain('▸');
    expect(form).not.toContain('▾');
    expect(form).not.toMatch(/\{open\s*&&/);
    expect(form).toContain('data-subsetting-id="oauth-custom-override"');
  });

  it('separates the OAuth status section content from its heading by mt-5', () => {
    expect(source).toContain('<div className="mt-5 flex max-w-[520px] flex-col gap-3" data-subsetting-id="oauth-status">');
  });

  it('lets the parent flex gap control spacing above the override block', () => {
    const form = customOverrideMarkup();
    expect(form).toContain('<div data-subsetting-id="oauth-custom-override">');
    expect(form).not.toContain('mt-4');
  });

  it('renders the title as a plain subsection heading with description above the form card', () => {
    const form = customOverrideMarkup();
    expect(form).toContain(
      '<h3 className="text-body-ui leading-body-ui font-semibold text-default">Use a custom GitHub OAuth App</h3>',
    );
    expect(form).toContain('<p className="mt-0.5 text-body-ui text-muted">');
    expect(form).toContain('<div className="mt-3 flex flex-col gap-3 rounded-medium border border-muted p-4">');
  });

  it('always shows client ID, client secret and Save override in the rendered settings view', () => {
    const html = renderToStaticMarkup(createElement(GitHubSettingsView));
    expect(html).toContain('Use a custom GitHub OAuth App');
    expect(html).toContain('Custom OAuth client ID');
    expect(html).toContain('Custom OAuth client secret');
    expect(html).toContain('Save override');
    expect(html).toContain('data-subsetting-id="oauth-custom-override"');
    expect(html).not.toContain('aria-expanded');
    expect(html).not.toContain('▸');
    expect(html).not.toContain('▾');
  });

  it('keeps the save and clear override behaviour and status handling', () => {
    const form = customOverrideMarkup();
    expect(form).toContain("updateSetting('github.oauthClientId', trimmedClientId)");
    expect(form).toContain("updateSetting('github.oauthClientSecret', trimmedSecret)");
    expect(form).toContain("updateSetting('github.oauthClientId', '')");
    expect(form).toContain("updateSetting('github.oauthClientSecret', '')");
    expect(form).toContain('Clear override');
    expect(form).toContain('<InlineBanner tone="info">{statusMessage}</InlineBanner>');
    expect(form).toContain('<InlineBanner tone="error">{error}</InlineBanner>');
  });

  it('has no empty paragraphs or blank-line spacer nodes in the override block', () => {
    const form = customOverrideMarkup();
    expect(form).not.toMatch(/<p[^>]*>\s*<\/p>/);
    expect(form).not.toMatch(/className="[^"]*\bmy-\d/);
  });
});

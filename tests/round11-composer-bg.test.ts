import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const COMPOSER_DIR = fileURLToPath(new URL('../frontend/src/features/composer/', import.meta.url));
const composer = readFileSync(join(COMPOSER_DIR, 'MessageComposer.tsx'), 'utf8').replace(/\r\n/g, '\n');

function styleBlock(name: string): string {
  const match = composer.match(new RegExp(`export const ${name}: CSSProperties = \\{([\\s\\S]*?)\\};`));
  expect(match, `${name} should be declared`).not.toBeNull();
  return match![1];
}

describe('R11-03 composer white frost surface', () => {
  it('defines an opaque white surface style with backdrop blur for both themes', () => {
    const style = styleBlock('COMPOSER_SURFACE_STYLE');
    expect(style).toMatch(/backgroundColor:\s*'var\(--background-color-default, #ffffff\)'/);
    expect(style).not.toMatch(/backgroundColor:\s*'(transparent|rgba|#[0-9a-f]{3,8}[0-9a-f]{2})'/i);
    expect(style).toMatch(/backdropFilter:\s*'blur\(/);
    expect(style).toMatch(/WebkitBackdropFilter:\s*'blur\(/);
    expect(style).toMatch(/borderRadius:\s*'var\(--radius-large/);
    expect(style).toMatch(/boxShadow:\s*'var\(--elevation-composer/);
  });

  it('applies the surface style unconditionally on the composer outer container', () => {
    expect(composer).toContain('data-composer-surface=""');
    expect(composer).toMatch(/data-composer-surface=""\s+style=\{COMPOSER_SURFACE_STYLE\}/);
    expect(composer).not.toContain('home-glass-surface');
    expect(composer).not.toContain('bg-muted in-data-[home-background]');
  });

  it('keeps the inner composer box and surface mode classes intact', () => {
    expect(composer).toContain('data-prompt-composer-v2=""');
    expect(composer).toContain('bg-default transition-[border-color] duration-100 rounded-large');
    expect(composer).toContain("surface === 'home' && 'z-20'");
    expect(composer).toContain('composerBoxToneClass({');
  });

  it('does not rely on arbitrary-value utility classes for the glass effect', () => {
    expect(composer).not.toMatch(/className="[^"]*backdrop-blur-\[/);
    expect(composer).not.toMatch(/className="[^"]*bg-\[#[^"]*"/);
  });
});

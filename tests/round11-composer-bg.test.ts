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
  it('defines a translucent white glass surface with backdrop blur that follows theme variables', () => {
    const style = styleBlock('COMPOSER_SURFACE_STYLE');
    expect(style).toMatch(/backgroundColor:\s*'color-mix\(in srgb, var\(--background-color-default, #ffffff\) \d+%, transparent\)'/);
    expect(style).toMatch(/backdropFilter:\s*'blur\([^']*\) saturate\(150%\)'/);
    expect(style).toMatch(/WebkitBackdropFilter:\s*'blur\([^']*\) saturate\(150%\)'/);
  });

  it('applies the glass style only on the inner composer card so there is a single shadow and radius', () => {
    const boxTag = composer.match(/<div\s+data-prompt-composer-v2=""[\s\S]*?>/);
    expect(boxTag, 'composer box should exist').not.toBeNull();
    expect(boxTag![0]).toContain('data-composer-surface=""');
    expect(boxTag![0]).toContain('style={COMPOSER_SURFACE_STYLE}');
    expect(boxTag![0]).toContain('rounded-large');
    expect(boxTag![0]).not.toContain('bg-default');
    expect(boxTag![0]).not.toContain('bg-control-disabled');

    const rootTag = composer.match(/<div\s+ref=\{rootRef\}[\s\S]*?>/);
    expect(rootTag![0]).not.toContain('COMPOSER_SURFACE_STYLE');
    expect(composer).not.toContain('home-glass-surface');
  });

  it('keeps the mode tone classes and home surface z-index on the composer box', () => {
    expect(composer).toContain('composerBoxToneClass({');
    expect(composer).toContain("surface === 'home' && 'z-20'");
  });

  it('does not rely on arbitrary-value utility classes for the glass effect', () => {
    expect(composer).not.toMatch(/className="[^"]*backdrop-blur-\[/);
    expect(composer).not.toMatch(/className="[^"]*bg-\[#[^"]*"/);
  });
});

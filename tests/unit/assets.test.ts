import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { uiFont } from '../../src/data/typography';

const projectRoot = process.cwd();

describe('bundled UI font', () => {
  it('ships the font file and its licence next to it', () => {
    expect(existsSync(join(projectRoot, 'public/fonts/PressStart2P-Regular.ttf'))).toBe(true);
    expect(existsSync(join(projectRoot, 'public/fonts/PressStart2P-OFL.txt'))).toBe(true);
  });

  it('declares a monospace fallback for the font stack', () => {
    expect(uiFont.stack).toContain(uiFont.family);
    expect(uiFont.stack).toContain('monospace');
  });

  it('asks the browser to preload the needed Cyrillic and Latin glyphs', () => {
    expect(uiFont.sampleText).toContain('ECHO');
    expect(uiFont.sampleText).toMatch(/[А-Яа-яЁё]/);
  });

  it('is credited with its source and licence in docs/CREDITS.md', () => {
    const credits = readFileSync(join(projectRoot, 'docs/CREDITS.md'), 'utf8');

    expect(credits).toContain('Press Start 2P');
    expect(credits).toContain('PressStart2P-Regular.ttf');
    expect(credits).toMatch(/Open Font License|OFL/i);
  });

  it('links the font from index.html with a relative, CDN-free URL', () => {
    const html = readFileSync(join(projectRoot, 'index.html'), 'utf8');

    expect(html).toContain(`font-family: '${uiFont.family}'`);
    expect(html).toContain('./fonts/PressStart2P-Regular.ttf');
    expect(html).not.toMatch(/https?:\/\/[^"' ]*\.(ttf|woff2?|otf)/i);
  });
});

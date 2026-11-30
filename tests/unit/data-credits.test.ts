import { describe, expect, it } from 'vitest';
import { creditsConfig } from '../../src/data/credits';
import { gameConfig } from '../../src/data/game-config';
import { palette } from '../../src/data/palette';

describe('credits copy', () => {
  it('has a title, a subtitle, a footer, a licence note and a hint', () => {
    const texts = [
      creditsConfig.title,
      creditsConfig.subtitle,
      creditsConfig.footer,
      creditsConfig.note,
      creditsConfig.hint,
    ];

    for (const text of texts) {
      expect(text.trim().length).toBeGreaterThan(0);
    }
  });

  it('credits every shipped dependency with a licence', () => {
    const labels = creditsConfig.entries.map((entry) => entry.label);
    const values = creditsConfig.entries.map((entry) => entry.value);

    expect(new Set(labels).size).toBe(labels.length);
    expect(labels).toEqual(
      expect.arrayContaining(['ДВИЖОК', 'ШРИФТ', 'ЗВУК', 'ГРАФИКА', 'МУЗЫКА']),
    );

    for (const value of values) {
      expect(value.trim().length).toBeGreaterThan(0);
    }

    const joined = values.join(' ');

    expect(joined).toContain('MIT');
    expect(joined).toContain('OFL');
    expect(joined).toContain('CC0');
  });

  it('uses only palette colours', () => {
    for (const entry of creditsConfig.entries) {
      expect(Object.keys(palette)).toContain(entry.color);
    }
  });
});

describe('credits layout', () => {
  it('fits the panel into the 1280x720 canvas', () => {
    const layout = creditsConfig.layout;
    const panelRight = layout.panelLeft + layout.panelWidth;
    const panelBottom = layout.panelTop + layout.panelHeight;

    expect(layout.panelLeft).toBeGreaterThanOrEqual(0);
    expect(panelRight).toBeLessThanOrEqual(gameConfig.width);
    expect(panelBottom).toBeLessThanOrEqual(gameConfig.height);
    expect(panelBottom).toBeLessThan(layout.footerY);
    expect(layout.footerY).toBeLessThan(layout.noteY);
    expect(layout.noteY).toBeLessThan(layout.hintY);
    expect(layout.hintY).toBeLessThan(gameConfig.height);
  });

  it('stacks every entry inside the panel without overlapping', () => {
    const { layout, sizes } = creditsConfig;
    const lastEntry = layout.firstEntryY + (creditsConfig.entries.length - 1) * layout.entryStep;

    expect(layout.firstEntryY).toBeGreaterThan(layout.panelTop);
    expect(lastEntry + sizes.value).toBeLessThan(layout.panelTop + layout.panelHeight);
    expect(layout.entryStep).toBeGreaterThan(sizes.value);
  });

  it('keeps the longest credit inside the panel width', () => {
    const { layout, sizes } = creditsConfig;
    const longest = Math.max(...creditsConfig.entries.map((entry) => entry.value.length));
    // Press Start 2P is monospaced: one glyph is as wide as the font size.
    const width = longest * sizes.value;

    expect(layout.valueX + width).toBeLessThanOrEqual(layout.panelLeft + layout.panelWidth);
  });
});

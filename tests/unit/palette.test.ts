import { describe, expect, it } from 'vitest';
import { palette } from '../../src/data/palette';

const REQUIRED_ROLES = [
  'void',
  'bg',
  'panel',
  'line',
  'text',
  'muted',
  'echo',
  'resonance',
  'danger',
  'heal',
  'shard',
  'steel',
  'fire',
  'poison',
  'shock',
  'slow',
] as const;

describe('palette', () => {
  it('has exactly 16 colours', () => {
    expect(Object.keys(palette)).toHaveLength(16);
  });

  it('covers every semantic role the game needs', () => {
    expect(Object.keys(palette).sort()).toEqual([...REQUIRED_ROLES].sort());
  });

  it('uses unique 6-digit lowercase hex values', () => {
    const values = Object.values(palette);

    expect(new Set(values).size).toBe(values.length);
    for (const value of values) {
      expect(value).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('keeps the arena background darker than the primary text', () => {
    const luminance = (hex: string): number => {
      const [r, g, b] = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };

    expect(luminance(palette.bg)).toBeLessThan(luminance(palette.text));
    expect(luminance(palette.void)).toBeLessThan(luminance(palette.bg));
  });
});

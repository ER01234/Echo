import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/sim/rng';

describe('Rng (mulberry32)', () => {
  it('repeats the same stream for the same seed', () => {
    const left = new Rng(42);
    const right = new Rng(42);

    for (let i = 0; i < 200; i += 1) {
      expect(left.uint32()).toBe(right.uint32());
    }
  });

  it('produces a different stream for a different seed', () => {
    const left = new Rng(42);
    const right = new Rng(43);
    const leftStream = Array.from({ length: 20 }, () => left.uint32());
    const rightStream = Array.from({ length: 20 }, () => right.uint32());

    expect(leftStream).not.toEqual(rightStream);
  });

  it('matches the frozen stream for seed 12345', () => {
    const rng = new Rng(12345);
    const stream = Array.from({ length: 6 }, () => rng.uint32());

    expect(stream).toEqual([
      4207900869, 1317490944, 2079646450, 3513001552, 2187978186, 1492380277,
    ]);
  });

  it('returns unsigned 32-bit integers', () => {
    const rng = new Rng(7);

    for (let i = 0; i < 1000; i += 1) {
      const value = rng.uint32();

      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(2 ** 32);
    }
  });

  it('keeps float() in [0, 1)', () => {
    const rng = new Rng(99);

    for (let i = 0; i < 5000; i += 1) {
      const value = rng.float();

      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('keeps range() within the requested bounds', () => {
    const rng = new Rng(5);

    for (let i = 0; i < 2000; i += 1) {
      const value = rng.range(-3.5, 8.25);

      expect(value).toBeGreaterThanOrEqual(-3.5);
      expect(value).toBeLessThan(8.25);
    }
  });

  it('returns integers inside [min, maxExclusive) and reaches most values', () => {
    const rng = new Rng(11);
    const seen = new Set<number>();

    for (let i = 0; i < 2000; i += 1) {
      const value = rng.int(3, 7);

      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(3);
      expect(value).toBeLessThan(7);
      seen.add(value);
    }

    expect(seen).toEqual(new Set([3, 4, 5, 6]));
  });

  it('rejects invalid int() ranges', () => {
    const rng = new Rng(1);

    expect(() => rng.int(5, 5)).toThrow();
    expect(() => rng.int(6, 2)).toThrow();
    expect(() => rng.int(0, 2.5)).toThrow();
  });

  it('treats chance(0) as never and chance(1) as always', () => {
    const rng = new Rng(3);

    for (let i = 0; i < 200; i += 1) {
      expect(rng.chance(0)).toBe(false);
      expect(rng.chance(1)).toBe(true);
    }
  });

  it('consumes exactly one value per chance() call', () => {
    const chanced = new Rng(17);
    const floated = new Rng(17);

    for (let i = 0; i < 25; i += 1) {
      chanced.chance(0.5);
      floated.float();
    }

    expect(chanced.getState()).toBe(floated.getState());
  });

  it('picks an element from a non-empty list and rejects an empty one', () => {
    const rng = new Rng(23);
    const items = ['a', 'b', 'c'] as const;

    for (let i = 0; i < 100; i += 1) {
      expect(items).toContain(rng.pick(items));
    }

    expect(() => rng.pick([])).toThrow(/non-empty/);
  });

  it('shuffles deterministically into a permutation without mutating the input', () => {
    const original = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const first = new Rng(31).shuffle(original);
    const second = new Rng(31).shuffle(original);

    expect(first).toEqual(second);
    expect([...first].sort((a, b) => a - b)).toEqual(original);
    expect(original).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(first).not.toEqual(original);
  });

  it('handles empty and single-element shuffles', () => {
    const rng = new Rng(37);

    expect(rng.shuffle([])).toEqual([]);
    expect(rng.shuffle(['only'])).toEqual(['only']);
  });

  it('resumes the stream from a saved state', () => {
    const source = new Rng(77);

    for (let i = 0; i < 13; i += 1) {
      source.uint32();
    }

    const savedState = source.getState();
    const expected = Array.from({ length: 8 }, () => source.uint32());

    const restored = new Rng(1);
    restored.setState(savedState);

    expect(Array.from({ length: 8 }, () => restored.uint32())).toEqual(expected);
  });

  it('normalises the seed and rejects non-finite seeds', () => {
    expect(new Rng(-1).getState()).toBe(0xffffffff);
    expect(new Rng(0).getState()).toBe(0);
    expect(() => new Rng(Number.NaN)).toThrow(/finite/);
    expect(() => new Rng(Number.POSITIVE_INFINITY)).toThrow(/finite/);
  });

  it('rejects a non-integer saved state', () => {
    expect(() => new Rng(1).setState(1.5)).toThrow(/integer/);
  });
});

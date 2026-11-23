import { describe, expect, it } from 'vitest';
import type { StatKey, StatModifier } from '../../src/data/stats';
import { statKeys } from '../../src/data/stats';
import { StatBlock } from '../../src/sim/stat-block';

function baseStats(): Record<StatKey, number> {
  return {
    maxHp: 100,
    moveSpeed: 200,
    damage: 10,
    attackSpeed: 2,
    critChance: 0,
    critMult: 1.5,
    area: 1,
    projectileCount: 1,
    pierce: 0,
    pickupRadius: 60,
    armor: 0,
    dashCooldown: 2.5,
    luck: 0,
  };
}

function mod(
  stat: StatKey,
  kind: StatModifier['kind'],
  value: number,
  source = 'test',
): StatModifier {
  return { stat, kind, value, source };
}

describe('StatBlock', () => {
  it('returns base values when there are no modifiers', () => {
    const block = new StatBlock(baseStats());

    expect(block.values()).toEqual(baseStats());
  });

  it('treats missing base stats as zero', () => {
    const block = new StatBlock({ damage: 5 });

    expect(block.get('damage')).toBe(5);
    expect(block.get('maxHp')).toBe(0);
    expect(block.get('projectileCount')).toBe(0);
  });

  it('copies and freezes the base block', () => {
    const base = { damage: 10 };
    const block = new StatBlock(base);

    block.addModifier(mod('damage', 'flat', 5));

    expect(base).toEqual({ damage: 10 });
    expect(block.get('damage')).toBe(15);
    expect(Object.isFrozen(block.base)).toBe(true);
  });

  it('applies flat modifiers before percentages', () => {
    const block = new StatBlock(baseStats());
    block.addModifier(mod('damage', 'flat', 5));
    block.addModifier(mod('damage', 'addPct', 0.1));

    // (10 + 5) * 1.1 = 16.5, not (10 * 1.1) + 5.
    expect(block.get('damage')).toBeCloseTo(16.5, 10);
  });

  it('sums additive percentages instead of multiplying them', () => {
    const block = new StatBlock({ damage: 100 });
    block.addModifier(mod('damage', 'addPct', 0.1));
    block.addModifier(mod('damage', 'addPct', 0.1));

    // +10% and +10% add up to +20%, never 1.21x.
    expect(block.get('damage')).toBeCloseTo(120, 10);
  });

  it('multiplies multiplicative modifiers', () => {
    const block = new StatBlock({ damage: 100 });
    block.addModifier(mod('damage', 'mult', 2));
    block.addModifier(mod('damage', 'mult', 1.5));

    expect(block.get('damage')).toBeCloseTo(300, 10);
  });

  it('combines flat, additive and multiplicative modifiers', () => {
    const block = new StatBlock({ damage: 10 });
    block.addModifier(mod('damage', 'flat', 2));
    block.addModifier(mod('damage', 'addPct', 0.5));
    block.addModifier(mod('damage', 'mult', 2));

    // (10 + 2) * 1.5 * 2 = 36.
    expect(block.get('damage')).toBeCloseTo(36, 10);
  });

  it('does not depend on modifier insertion order', () => {
    const modifiers = [
      mod('damage', 'addPct', 0.25),
      mod('damage', 'mult', 3),
      mod('damage', 'flat', 4),
      mod('damage', 'addPct', 0.15),
    ];

    const forward = new StatBlock({ damage: 10 });
    forward.addModifiers(modifiers);

    const backward = new StatBlock({ damage: 10 });
    backward.addModifiers([...modifiers].reverse());

    expect(forward.get('damage')).toBeCloseTo(backward.get('damage'), 12);
    expect(forward.get('damage')).toBeCloseTo(14 * 1.4 * 3, 10);
  });

  it('removes only the modifiers of the requested source', () => {
    const block = new StatBlock({ damage: 10 });
    block.addModifier(mod('damage', 'flat', 5, 'ember'));
    block.addModifier(mod('damage', 'addPct', 0.5, 'shard'));

    expect(block.get('damage')).toBeCloseTo(22.5, 10);

    expect(block.removeModifiersBySource('ember')).toBe(1);
    expect(block.get('damage')).toBeCloseTo(15, 10);
    expect(block.removeModifiersBySource('ember')).toBe(0);
    expect(block.removeModifiersBySource('unknown')).toBe(0);
    expect(block.modifiers).toHaveLength(1);
  });

  it('clamps negative results to zero', () => {
    const block = new StatBlock({ damage: 10, moveSpeed: 200 });
    block.addModifier(mod('damage', 'flat', -20));
    block.addModifier(mod('moveSpeed', 'mult', -1));

    expect(block.get('damage')).toBe(0);
    expect(block.get('moveSpeed')).toBe(0);
  });

  it('floors integer stats and keeps them non-negative', () => {
    const block = new StatBlock({ projectileCount: 1, pierce: 0 });
    block.addModifier(mod('projectileCount', 'addPct', 0.5));
    block.addModifier(mod('pierce', 'flat', -2));

    expect(block.get('projectileCount')).toBe(1);
    expect(block.get('pierce')).toBe(0);

    block.addModifier(mod('pierce', 'flat', 5));
    expect(block.get('pierce')).toBe(3);
  });

  it('clamps crit chance into 0..1', () => {
    const high = new StatBlock({ critChance: 0.5 });
    high.addModifier(mod('critChance', 'flat', 1));
    expect(high.get('critChance')).toBe(1);

    const low = new StatBlock({ critChance: 0.5 });
    low.addModifier(mod('critChance', 'flat', -5));
    expect(low.get('critChance')).toBe(0);
  });

  it('keeps modifiers as defensive copies', () => {
    const block = new StatBlock({ damage: 10 });
    const original = mod('damage', 'flat', 5);
    block.addModifier(original);

    expect(block.modifiers[0]).toEqual(original);
    expect(block.modifiers[0]).not.toBe(original);
  });

  it('reports every stat through values() and get() consistently', () => {
    const block = new StatBlock(baseStats());
    block.addModifier(mod('attackSpeed', 'mult', 1.2));
    const values = block.values();

    expect(Object.keys(values).sort()).toEqual([...statKeys].sort());

    for (const stat of statKeys) {
      expect(values[stat]).toBe(block.get(stat));
    }
  });

  it('rejects non-finite base values', () => {
    expect(() => new StatBlock({ damage: Number.NaN })).toThrow(/finite/);
    expect(() => new StatBlock({ maxHp: Number.POSITIVE_INFINITY })).toThrow(/finite/);
  });

  it('rejects malformed modifiers', () => {
    const block = new StatBlock();

    expect(() => block.addModifier(mod('damage', 'flat', Number.NaN))).toThrow(/finite/);
    expect(() => block.addModifier(mod('damage', 'flat', 1, '   '))).toThrow(/source/);
    expect(() =>
      block.addModifier({
        stat: 'nope' as unknown as StatKey,
        kind: 'flat',
        value: 1,
        source: 'x',
      }),
    ).toThrow(/unknown stat/);
    expect(() =>
      block.addModifier({
        stat: 'damage',
        kind: 'nope' as unknown as StatModifier['kind'],
        value: 1,
        source: 'x',
      }),
    ).toThrow(/unknown kind/);
  });
});

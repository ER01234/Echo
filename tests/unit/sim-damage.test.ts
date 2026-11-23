import { describe, expect, it } from 'vitest';
import type { StatKey } from '../../src/data/stats';
import { rollDamage } from '../../src/sim/damage';
import { Rng } from '../../src/sim/rng';
import { StatBlock } from '../../src/sim/stat-block';

function makeBlock(overrides: Partial<Record<StatKey, number>> = {}): StatBlock {
  return new StatBlock({ damage: 10, critChance: 0, critMult: 1.5, ...overrides });
}

describe('rollDamage', () => {
  it('deals base damage when crit chance is zero', () => {
    const block = makeBlock();
    const rng = new Rng(1);

    for (let i = 0; i < 20; i += 1) {
      const roll = rollDamage(block, rng);

      expect(roll.amount).toBe(10);
      expect(roll.crit).toBe(false);
    }
  });

  it('multiplies non-critical damage by the skill multiplier', () => {
    const roll = rollDamage(makeBlock(), new Rng(2), 1.5);

    expect(roll.amount).toBeCloseTo(15, 10);
    expect(roll.crit).toBe(false);
  });

  it('always crits at crit chance 1', () => {
    const block = makeBlock({ critChance: 1 });

    for (let i = 0; i < 20; i += 1) {
      const roll = rollDamage(block, new Rng(100 + i));

      expect(roll.crit).toBe(true);
      expect(roll.amount).toBeCloseTo(15, 10);
    }
  });

  it('keeps damage fractional', () => {
    const roll = rollDamage(makeBlock(), new Rng(3), 1.15);

    expect(roll.amount).toBeCloseTo(11.5, 10);
  });

  it('takes percentages and multipliers from the stat block', () => {
    const block = makeBlock();
    block.addModifier({ stat: 'damage', kind: 'addPct', value: 0.5, source: 'ember' });

    expect(rollDamage(block, new Rng(4)).amount).toBeCloseTo(15, 10);
  });

  it('is deterministic for the same seed and block', () => {
    const block = makeBlock({ critChance: 0.35 });
    const left = new Rng(1234);
    const right = new Rng(1234);

    for (let i = 0; i < 100; i += 1) {
      expect(rollDamage(block, left)).toEqual(rollDamage(block, right));
    }
  });

  it('produces a crit rate close to crit chance', () => {
    const block = makeBlock({ critChance: 0.25 });
    const rng = new Rng(2024);
    const rolls = 10_000;
    let crits = 0;

    for (let i = 0; i < rolls; i += 1) {
      const roll = rollDamage(block, rng);

      if (roll.crit) {
        crits += 1;
        expect(roll.amount).toBeCloseTo(15, 10);
      } else {
        expect(roll.amount).toBeCloseTo(10, 10);
      }
    }

    expect(crits / rolls).toBeGreaterThan(0.22);
    expect(crits / rolls).toBeLessThan(0.28);
  });

  it('clamps crit chance through the stat block', () => {
    const always = makeBlock({ critChance: 0.5 });
    always.addModifier({ stat: 'critChance', kind: 'flat', value: 5, source: 'luck' });

    const never = makeBlock({ critChance: 0.5 });
    never.addModifier({ stat: 'critChance', kind: 'flat', value: -5, source: 'curse' });

    const rng = new Rng(9);

    for (let i = 0; i < 50; i += 1) {
      expect(rollDamage(always, rng).crit).toBe(true);
      expect(rollDamage(never, rng).crit).toBe(false);
    }
  });

  it('consumes one RNG value per roll even without crits', () => {
    const used = new Rng(77);
    const control = new Rng(77);
    const block = makeBlock({ critChance: 0 });

    for (let i = 0; i < 10; i += 1) {
      rollDamage(block, used);
      control.chance(0);
    }

    expect(used.getState()).toBe(control.getState());
  });

  it('leaves the stat block untouched', () => {
    const block = makeBlock({ critChance: 0.5 });
    const rng = new Rng(11);

    for (let i = 0; i < 100; i += 1) {
      rollDamage(block, rng);
    }

    expect(block.modifiers).toHaveLength(0);
    expect(block.get('damage')).toBe(10);
  });

  it('rejects invalid multipliers', () => {
    const block = makeBlock();
    const rng = new Rng(1);

    expect(() => rollDamage(block, rng, -1)).toThrow(/multiplier/);
    expect(() => rollDamage(block, rng, Number.NaN)).toThrow(/multiplier/);
    expect(() => rollDamage(block, rng, Number.POSITIVE_INFINITY)).toThrow(/multiplier/);
  });
});

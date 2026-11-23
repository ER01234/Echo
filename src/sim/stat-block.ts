import type { StatKey, StatModifier, StatModifierKind } from '../data/stats';
import { integerStats, statKeys, statRanges } from '../data/stats';

export type StatBase = Partial<Record<StatKey, number>>;
export type StatValues = Record<StatKey, number>;

const modifierKinds: readonly StatModifierKind[] = ['flat', 'addPct', 'mult'];

function isStatKey(value: unknown): value is StatKey {
  return typeof value === 'string' && (statKeys as readonly string[]).includes(value);
}

function isModifierKind(value: unknown): value is StatModifierKind {
  return typeof value === 'string' && (modifierKinds as readonly string[]).includes(value);
}

function clampStat(stat: StatKey, value: number): number {
  const range = statRanges[stat];
  let result = range ? Math.min(range.max, Math.max(range.min, value)) : Math.max(0, value);

  if (integerStats.includes(stat)) {
    result = Math.floor(result);
  }

  return result;
}

/**
 * Effective combat stats: a base block plus modifiers from upgrades, weapons,
 * mutations and meta nodes.
 *
 * The formula follows docs/02-game-design.md:
 *
 *     value = (base + sum(flat)) * (1 + sum(addPct)) * product(mult)
 *
 * Additive percentages are summed first and only then applied, so two +10%
 * upgrades give +20%, not +21%. Results are clamped to the stat's valid range
 * (never negative, `critChance` inside 0..1) and counted stats are floored.
 *
 * Values are computed on read, so the object is cheap to build and impossible
 * to leave with stale cached numbers.
 */
export class StatBlock {
  readonly base: Readonly<StatValues>;

  private readonly modifierList: StatModifier[] = [];

  constructor(base: StatBase = {}) {
    const filled = {} as StatValues;

    for (const stat of statKeys) {
      const value = base[stat] ?? 0;

      if (!Number.isFinite(value)) {
        throw new Error(`StatBlock base ${stat} must be finite, got ${value}`);
      }

      filled[stat] = value;
    }

    this.base = Object.freeze(filled);
  }

  /** Modifiers currently applied, in insertion order. */
  get modifiers(): readonly StatModifier[] {
    return this.modifierList;
  }

  addModifier(modifier: StatModifier): void {
    if (!isStatKey(modifier.stat)) {
      throw new Error(`StatBlock modifier has an unknown stat: ${String(modifier.stat)}`);
    }

    if (!isModifierKind(modifier.kind)) {
      throw new Error(`StatBlock modifier has an unknown kind: ${String(modifier.kind)}`);
    }

    if (!Number.isFinite(modifier.value)) {
      throw new Error(`StatBlock modifier ${modifier.stat} must be finite, got ${modifier.value}`);
    }

    if (typeof modifier.source !== 'string' || modifier.source.trim() === '') {
      throw new Error(`StatBlock modifier ${modifier.stat} needs a non-empty source`);
    }

    this.modifierList.push({ ...modifier });
  }

  addModifiers(modifiers: readonly StatModifier[]): void {
    for (const modifier of modifiers) {
      this.addModifier(modifier);
    }
  }

  /** Remove every modifier contributed by `source`; returns how many went away. */
  removeModifiersBySource(source: string): number {
    const before = this.modifierList.length;

    for (let i = this.modifierList.length - 1; i >= 0; i -= 1) {
      if (this.modifierList[i].source === source) {
        this.modifierList.splice(i, 1);
      }
    }

    return before - this.modifierList.length;
  }

  /** Effective value of one stat, modifier chain applied. */
  get(stat: StatKey): number {
    let flat = 0;
    let addPct = 0;
    let mult = 1;

    for (const modifier of this.modifierList) {
      if (modifier.stat !== stat) {
        continue;
      }

      if (modifier.kind === 'flat') {
        flat += modifier.value;
      } else if (modifier.kind === 'addPct') {
        addPct += modifier.value;
      } else {
        mult *= modifier.value;
      }
    }

    return clampStat(stat, (this.base[stat] + flat) * (1 + addPct) * mult);
  }

  /** Effective values of every stat at once. */
  values(): StatValues {
    const result = {} as StatValues;

    for (const stat of statKeys) {
      result[stat] = this.get(stat);
    }

    return result;
  }
}

const TWO_POW_32 = 0x100000000;

/**
 * Deterministic seeded pseudo-random generator (mulberry32).
 *
 * Every random decision in the simulation must come from here: ambient
 * randomness is forbidden in `src/sim/`, and replays/save files rely on the
 * sequence being exactly reproducible from a seed and a state snapshot.
 *
 * The generator is a single 32-bit unsigned integer of state, so it is cheap to
 * clone (`getState`/`setState`) and cheap to serialise.
 */
export class Rng {
  private state: number;

  constructor(seed: number) {
    if (!Number.isFinite(seed)) {
      throw new Error(`Rng seed must be a finite number, got ${seed}`);
    }

    this.state = seed >>> 0;
  }

  /** Internal 32-bit state; persist it to resume the sequence later. */
  getState(): number {
    return this.state;
  }

  /** Restore a state previously returned by {@link getState}. */
  setState(state: number): void {
    if (!Number.isInteger(state)) {
      throw new Error(`Rng state must be an integer, got ${state}`);
    }

    this.state = state >>> 0;
  }

  /** Next raw value, an integer in `[0, 2^32)`. */
  uint32(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;

    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return (t ^ (t >>> 14)) >>> 0;
  }

  /** Float in `[0, 1)`. */
  float(): number {
    return this.uint32() / TWO_POW_32;
  }

  /** Float in `[min, max)`. */
  range(min: number, max: number): number {
    return min + this.float() * (max - min);
  }

  /** Integer in `[min, maxExclusive)`. */
  int(min: number, maxExclusive: number): number {
    if (!Number.isInteger(min) || !Number.isInteger(maxExclusive)) {
      throw new Error(`Rng.int bounds must be integers, got ${min}..${maxExclusive}`);
    }

    if (maxExclusive <= min) {
      throw new Error(`Rng.int needs maxExclusive > min, got ${min}..${maxExclusive}`);
    }

    return min + Math.floor(this.float() * (maxExclusive - min));
  }

  /**
   * True with the given probability. Always consumes one value, so callers can
   * rely on the RNG stream position regardless of the probability.
   */
  chance(probability: number): boolean {
    return this.float() < probability;
  }

  /** Uniform pick from a non-empty list. */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error('Rng.pick requires a non-empty list');
    }

    return items[this.int(0, items.length)];
  }

  /** Fisher-Yates copy of the list; the input is left untouched. */
  shuffle<T>(items: readonly T[]): T[] {
    const result = items.slice();

    for (let i = result.length - 1; i > 0; i -= 1) {
      const j = this.int(0, i + 1);
      const tmp = result[i];
      result[i] = result[j];
      result[j] = tmp;
    }

    return result;
  }
}

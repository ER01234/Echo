/**
 * The repeatable Memory sink (task 4.6).
 *
 * docs/02 section 8 lists Memory as the unlock currency for characters,
 * weapons and Echo slots. Task 4.6 adds achievements as a second source, so it
 * needs a sink that keeps paying after the Pyromancer is bought: each rank
 * deepens the Echo by a fixed amount of power for a flat Memory price.
 *
 * The numbers live here; `meta/memory.ts` owns the purchase rules.
 */
export const memoryRankConfig = {
  /** Highest rank a save can reach. */
  maxRanks: 3,
  /** Memory spent per rank. */
  costPerRank: 2,
  /** Additive Echo power per rank, on top of the snapshot's depth power. */
  powerPerRank: 0.1,
  /** Archive copy. */
  label: 'УГЛУБИТЬ ПАМЯТЬ',
  description: 'НАВСЕГДА: +0.1 СИЛЫ ЭХО',
} as const;

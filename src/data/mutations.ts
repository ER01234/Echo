import { upgradeDefinitions } from './upgrades';
import type { UpgradeDefinition } from './upgrades';
import type { PuddleSpec } from './weapons';

/**
 * Rules and numbers for run-defining mutations (task 4.3).
 *
 * Mutations share the upgrade registry (`kind: 'mutation'`) so the Echo snapshot
 * and the save layer accept them without a schema change, but they are offered
 * through their own pool and are limited per run.
 */
export const mutationConfig = {
  /** At most this many mutations per run. */
  maxPerRun: 2,
  /** Cards offered by the mutation screen. */
  cards: 3,
  /** Burning puddle left by the Ember Trail mutation on a dash. */
  emberTrailPuddle: {
    radius: 60,
    duration: 3,
    tickInterval: 0.5,
    status: 'burning',
  } as PuddleSpec,
  /** HP restored by the Blood Pact mutation per kill. */
  bloodPactHeal: 2,
  /** Player hits between Vampirism heals. */
  vampirismEvery: 10,
  vampirismHeal: 1,
  /** Every N-th projectile attack repeats with Echo Strike. */
  echoStrikeEvery: 5,
} as const;

/** Every mutation definition, in registry order. */
export function mutationList(): UpgradeDefinition[] {
  return Object.values(upgradeDefinitions).filter((upgrade) => upgrade.kind === 'mutation');
}

/** True when `id` names a mutation in the registry. */
export function isMutationId(id: string): boolean {
  const definition = upgradeDefinitions[id as keyof typeof upgradeDefinitions];

  return definition !== undefined && definition.kind === 'mutation';
}

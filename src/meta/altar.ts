import { altarValue } from '../data/altar';
import { echoConfig } from '../data/echo';
import type { EchoSnapshot } from '../data/echo';
import { playerLimits } from '../data/player';
import { depthNumerals } from '../data/run-end';
import { createDefaultHubState, saveLimits } from '../data/save';
import type { SaveData } from '../data/save';
import { sanitizeEchoes } from './echo';

/**
 * Altar rules (task 3.8).
 *
 * docs/02 section 6: spare Echoes can be fed to the Altar for shards. The
 * module is pure: melting returns a new save document, never mutates the input,
 * and knows nothing about storage, the DOM or the clock. `AltarScene` persists
 * the result through `writeSave`.
 */
export const altarMeltStates = ['melted', 'missing'] as const;

export type AltarMeltState = (typeof altarMeltStates)[number];

export interface AltarMeltResult {
  /** A new document when something melted; the input otherwise. */
  readonly save: SaveData;
  readonly melted: EchoSnapshot | null;
  readonly value: number;
  readonly state: AltarMeltState;
}

function readDepth(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }

  return Math.min(depthNumerals.length - 1, Math.max(0, Math.floor(value)));
}

function readCount(value: unknown, max: number): number {
  if (!Array.isArray(value)) {
    return 0;
  }

  return Math.min(max, value.length);
}

/**
 * Shards one Echo is worth: a small base, depth, and the build it carries.
 *
 * Every term comes from `data/altar.ts`; hostile values are clamped the same way
 * the save layer clamps them, so a hand-edited snapshot cannot mint shards.
 */
export function echoValue(echo: EchoSnapshot): number {
  const source = (typeof echo === 'object' && echo !== null ? echo : {}) as Partial<EchoSnapshot>;

  const value =
    altarValue.base +
    altarValue.perDepth * readDepth(source.depthReached) +
    altarValue.perWeapon * readCount(source.weapons, playerLimits.maxWeapons) +
    altarValue.perUpgrade * readCount(source.upgrades, echoConfig.maxUpgrades);

  return Math.max(1, Math.floor(value));
}

/**
 * Melt one stored Echo into shards.
 *
 * The Echo is identified by `createdAt`, the same stable handle the hub uses for
 * its pick. When that Echo was the one selected for the next run, the selection
 * is cleared (but not turned into a deliberate "no Echo"): `meta/hub.ts` then
 * offers the strongest remaining memory, or nothing when the store is empty.
 *
 * A missing timestamp changes nothing and reports `missing`, so a stale button
 * press cannot destroy the wrong memory. Duplicate timestamps remove the first
 * match, which mirrors how the hub resolves a pick.
 */
export function meltEcho(save: SaveData, createdAt: number): AltarMeltResult {
  const store = sanitizeEchoes(save.echoes);
  const index = store.findIndex((echo) => echo.createdAt === createdAt);

  if (index < 0) {
    return { save, melted: null, value: 0, state: 'missing' };
  }

  const melted = store[index];
  const value = echoValue(melted);
  const meta = save.meta ?? { shards: 0, memory: 0, purchasedNodes: [] };
  const currentShards = Number.isFinite(meta.shards) ? Math.max(0, Math.floor(meta.shards)) : 0;
  const shards = Math.min(saveLimits.maxCurrency, currentShards + value);
  const hub = save.hub ?? createDefaultHubState();
  const nextHub = hub.selectedEchoAt === createdAt ? { ...hub, selectedEchoAt: null } : { ...hub };

  return {
    save: {
      ...save,
      meta: { ...meta, shards },
      echoes: store.filter((_, position) => position !== index),
      hub: nextHub,
    },
    melted,
    value,
    state: 'melted',
  };
}

/**
 * Sound effect recipes (task 5.1).
 *
 * The roadmap calls for short ZzFX effects on shots, hits, pickups, deaths and
 * the boss. Every recipe is a ZzFX parameter list (see `audio/zzfx.ts`) plus
 * the numbers that belong to the mix: relative gain, the minimum pause between
 * two plays and a label for debug output.
 *
 * The numbers are a tuned starting point, not a licence-external asset: ZzFX
 * synthesises them at runtime, so the build ships no audio files.
 */

export const sfxIds = [
  'shot',
  'hit',
  'pickup',
  'enemyDeath',
  'eliteDeath',
  'bossPhase',
  'bossDeath',
  'playerHurt',
  'playerDeath',
  'revive',
  'ability',
  'uiClick',
] as const;

export type SfxId = (typeof sfxIds)[number];

export interface SfxDefinition {
  readonly id: SfxId;
  /** Human-readable name, used by tests and debug tooling. */
  readonly label: string;
  /** ZzFX parameters: 21 numbers in the upstream order. */
  readonly params: readonly number[];
  /** Relative loudness, 0..1; the mixer scales it by the global SFX gain. */
  readonly gain: number;
  /** Two plays of this effect cannot start closer than this, milliseconds. */
  readonly minIntervalMs: number;
}

/**
 * Mixer limits.
 *
 * With normalized buffers (peak 0.9), a per-voice ceiling of `mixGain` and at
 * most `maxVoices` voices, the worst-case sum is
 * `0.9 * 0.15 * 6 = 0.81`, below full scale even before the limiter. The
 * compressor is the second line of defence, not the only one.
 */
export const sfxMixConfig = {
  mixGain: 0.15,
  maxVoices: 6,
} as const;

export const sfxDefinitions = {
  shot: {
    id: 'shot',
    label: 'Выстрел',
    params: [1, 0, 620, 0, 0.015, 0.09, 1, 1.8, -6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1400],
    gain: 0.55,
    minIntervalMs: 60,
  },
  hit: {
    id: 'hit',
    label: 'Попадание',
    params: [1, 0.1, 180, 0, 0.01, 0.05, 4, 1, 0, 0, 0, 0, 0, 0.6, 0, 0, 0, 0.5, 0, 0, 0],
    gain: 0.35,
    minIntervalMs: 55,
  },
  pickup: {
    id: 'pickup',
    label: 'Подбор осколка',
    params: [1, 0, 900, 0, 0.01, 0.09, 0, 1, 9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    gain: 0.5,
    minIntervalMs: 40,
  },
  enemyDeath: {
    id: 'enemyDeath',
    label: 'Смерть врага',
    params: [1, 0.2, 160, 0.01, 0.05, 0.22, 4, 1.6, 0, 0, 0, 0, 0, 0.4, 0, 0, 0, 0.6, 0, 0, 900],
    gain: 0.5,
    minIntervalMs: 45,
  },
  eliteDeath: {
    id: 'eliteDeath',
    label: 'Смерть элиты',
    params: [
      1, 0.15, 110, 0.02, 0.12, 0.35, 4, 1.5, -2, 0, 0, 0, 0, 0.5, 0, 0, 0, 0.7, 0.05, 0.3, 700,
    ],
    gain: 0.65,
    minIntervalMs: 150,
  },
  bossPhase: {
    id: 'bossPhase',
    label: 'Новая фаза босса',
    params: [1, 0, 220, 0, 0.08, 0.25, 1, 1.3, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.15, 1200],
    gain: 0.7,
    minIntervalMs: 500,
  },
  bossDeath: {
    id: 'bossDeath',
    label: 'Смерть босса',
    params: [
      1, 0.25, 90, 0.02, 0.2, 0.6, 4, 1.8, 0, 0, 0, 0, 0, 0.7, 0, 0, 0.05, 0.8, 0.15, 0.4, 500,
    ],
    gain: 0.8,
    minIntervalMs: 800,
  },
  playerHurt: {
    id: 'playerHurt',
    label: 'Игрок ранен',
    params: [1, 0.15, 130, 0, 0.01, 0.16, 2, 1.2, -4, 0, 0, 0, 0, 0.3, 0, 0, 0, 0.7, 0, 0, 600],
    gain: 0.6,
    minIntervalMs: 120,
  },
  playerDeath: {
    id: 'playerDeath',
    label: 'Смерть игрока',
    params: [
      1, 0.1, 200, 0, 0.02, 0.5, 1, 1.4, -14, 0, 0, 0, 0, 0.1, 0, 0, 0.02, 0.7, 0.1, 0.2, 700,
    ],
    gain: 0.8,
    minIntervalMs: 1000,
  },
  revive: {
    id: 'revive',
    label: 'Второе дыхание',
    params: [1, 0, 440, 0.02, 0.1, 0.4, 0, 1, 14, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0, 0.1, 2200],
    gain: 0.7,
    minIntervalMs: 500,
  },
  ability: {
    id: 'ability',
    label: 'Способность',
    params: [1, 0.05, 300, 0.02, 0.06, 0.2, 1, 1.5, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 1000],
    gain: 0.6,
    minIntervalMs: 200,
  },
  uiClick: {
    id: 'uiClick',
    label: 'Щелчок интерфейса',
    params: [1, 0, 700, 0, 0.005, 0.035, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3000],
    gain: 0.3,
    minIntervalMs: 60,
  },
} as const satisfies Record<SfxId, SfxDefinition>;

/** Longest allowed effect buffer; anything longer is a runaway recipe. */
export const maxSfxSeconds = 2;

/**
 * Semantic checks for the sound registry.
 *
 * Returns a list of human-readable issues so a test can point at the broken
 * entry; an empty list means the data can be handed to the mixer.
 */
export function findSfxIssues(
  definitions: Record<string, SfxDefinition> = sfxDefinitions,
  ids: readonly string[] = sfxIds,
): string[] {
  const issues: string[] = [];

  for (const id of ids) {
    const definition = definitions[id];

    if (definition === undefined) {
      issues.push(`missing effect "${id}"`);
      continue;
    }

    if (definition.id !== id) {
      issues.push(`effect "${id}" declares id "${definition.id}"`);
    }

    if (definition.label.trim().length === 0) {
      issues.push(`effect "${id}" has no label`);
    }

    if (definition.params.length < 3 || definition.params.length > 21) {
      issues.push(`effect "${id}" needs 3..21 ZzFX parameters`);
    }

    for (const [index, value] of definition.params.entries()) {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        issues.push(`effect "${id}" parameter ${index} is not a finite number`);
      }
    }

    if (
      typeof definition.gain !== 'number' ||
      !Number.isFinite(definition.gain) ||
      definition.gain <= 0 ||
      definition.gain > 1
    ) {
      issues.push(`effect "${id}" gain must be in (0, 1]`);
    }

    if (
      typeof definition.minIntervalMs !== 'number' ||
      !Number.isFinite(definition.minIntervalMs) ||
      definition.minIntervalMs < 0 ||
      definition.minIntervalMs > 2000
    ) {
      issues.push(`effect "${id}" minIntervalMs must be 0..2000`);
    }
  }

  for (const id of Object.keys(definitions)) {
    if (!ids.includes(id)) {
      issues.push(`unknown effect "${id}" is not listed in sfxIds`);
    }
  }

  return issues;
}

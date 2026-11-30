/**
 * In-run tutorial hints (task 5.3).
 *
 * docs/02-game-design.md, section 12 asks for "three hints inside the run that
 * do not block the game". The hints are deliberately small: one line at the
 * bottom of the screen, no modal, no input capture, and each one appears at the
 * moment it becomes useful instead of covering the first seconds of combat.
 *
 * Three ideas a new player cannot infer from the HUD:
 * - movement and dash (the dash has invulnerability frames, the HUD does not
 *   say that);
 * - red telegraphs deal damage, so standing still is punished;
 * - the Echo is the previous run's build and matching tags give Resonance.
 *
 * Texts and timings live here; the state machine is `src/ui/tutorial.ts`, so
 * this module stays pure data. The seen list is stored in the save (schema v9).
 */

/** Hint ids in the order they are tried. Also fixes the save-order. */
export const tutorialHintIds = ['controls', 'danger', 'echo'] as const;

export type TutorialHintId = (typeof tutorialHintIds)[number];

/**
 * What makes a hint due. `start` is available from the first frame of a room,
 * `telegraph` waits for the first hostile wind-up and `echo` needs an Echo ally
 * in the run, so the hint never explains a ghost the player does not have.
 */
export type TutorialTrigger = 'start' | 'telegraph' | 'echo';

export interface TutorialHintDefinition {
  readonly id: TutorialHintId;
  readonly text: string;
  readonly trigger: TutorialTrigger;
  /** Seconds of room time before the hint may appear. */
  readonly delay: number;
  /** Seconds the hint stays on screen when the player does not dismiss it. */
  readonly hold: number;
  /** `true` hides the hint as soon as the player dashes once. */
  readonly dismissOnDash: boolean;
}

export const tutorialConfig = {
  /** Horizontal and vertical anchor of the line, design pixels. */
  hintY: 664,
  /** Hint font size, design pixels. */
  fontSize: 12,
  /** Break between two hints so they never stack. */
  gapSeconds: 1.5,
  /** Fade timings, seconds. */
  fadeInSeconds: 0.25,
  fadeOutSeconds: 0.45,
} as const;

/** Lookup by id; every id in `tutorialHintIds` has exactly one definition. */
export const tutorialHintById: Readonly<Record<TutorialHintId, TutorialHintDefinition>> = {
  controls: {
    id: 'controls',
    text: 'WASD / СТРЕЛКИ — ДВИЖЕНИЕ · ПРОБЕЛ — РЫВОК',
    trigger: 'start',
    delay: 0.8,
    hold: 6,
    dismissOnDash: true,
  },
  danger: {
    id: 'danger',
    text: 'КРАСНЫЕ ЗОНЫ БЬЮТ · РЫВОК ДАЁТ НЕУЯЗВИМОСТЬ',
    trigger: 'telegraph',
    delay: 0,
    hold: 6,
    dismissOnDash: false,
  },
  echo: {
    id: 'echo',
    text: 'ЭХО — ТВОЙ ПРОШЛЫЙ ЗАБЕГ · СОВПАДЕНИЕ ТЕГОВ — РЕЗОНАНС',
    trigger: 'echo',
    delay: 0.8,
    hold: 7,
    dismissOnDash: false,
  },
};

/** Definitions in presentation order; the state machine tries them in turn. */
export const tutorialHints: readonly TutorialHintDefinition[] = tutorialHintIds.map(
  (id) => tutorialHintById[id],
);

/** True for a hint id this build knows. */
export function isTutorialHintId(value: unknown): value is TutorialHintId {
  return typeof value === 'string' && (tutorialHintIds as readonly string[]).includes(value);
}

/** Hints already shown to this profile, oldest first. */
export interface TutorialProgress {
  readonly seen: TutorialHintId[];
}

/** A fresh profile has seen nothing. */
export function createDefaultTutorialProgress(): TutorialProgress {
  return { seen: [] };
}

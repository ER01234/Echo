import {
  isTutorialHintId,
  tutorialConfig,
  tutorialHintById,
  tutorialHints,
} from '../data/tutorial';
import type { TutorialHintDefinition, TutorialHintId } from '../data/tutorial';

/**
 * Tutorial hint scheduler (task 5.3).
 *
 * Pure state machine: `GameScene` feeds it a snapshot of the simulation every
 * combat frame and the scene renders whatever hint it returns. No Phaser, no
 * DOM, no clock and no randomness, so the whole flow is unit-testable and the
 * hint timing never depends on the frame rate.
 *
 * A hint is shown once per profile: the scene persists the id returned in
 * `started`, so the next room (a scene restart) creates the state from the
 * stored list and the hint cannot repeat. Hints never queue up: at most one is
 * on screen, and a `gapSeconds` break separates two of them.
 */

/** What the simulation looks like on one frame. */
export interface TutorialSnapshot {
  /** Seconds since the room started. */
  readonly elapsed: number;
  /** True while the dash burst is active. */
  readonly dashing: boolean;
  /** True while a hostile attack telegraph is on screen. */
  readonly telegraph: boolean;
  /** True when the run brought an Echo ally. */
  readonly hasEcho: boolean;
}

export interface TutorialState {
  /** Hint ids already shown, including ones from earlier rooms. */
  seen: TutorialHintId[];
  /** Hint on screen right now, or `null`. */
  activeId: TutorialHintId | null;
  /** Seconds the active hint has been visible. */
  activeFor: number;
  /** Seconds left before the next hint may start. */
  cooldown: number;
  /** Latched: a telegraph has been on screen at least once. */
  telegraphSeen: boolean;
  /** Latched: the player has dashed at least once. */
  dashSeen: boolean;
}

export interface TutorialUpdate {
  /** Hint to render this frame, or `null` for "nothing on screen". */
  readonly id: TutorialHintId | null;
  /** Set on the frame a hint begins, so the caller can persist it once. */
  readonly started: TutorialHintId | null;
}

/** Build the scheduler state from the profile's seen list. */
export function createTutorialState(seen: readonly TutorialHintId[] = []): TutorialState {
  return {
    seen: [...new Set(seen.filter((id) => isTutorialHintId(id)))],
    activeId: null,
    activeFor: 0,
    cooldown: 0,
    telegraphSeen: false,
    dashSeen: false,
  };
}

function triggerMet(
  definition: TutorialHintDefinition,
  state: TutorialState,
  snapshot: TutorialSnapshot,
): boolean {
  if (definition.trigger === 'start') {
    return true;
  }

  if (definition.trigger === 'telegraph') {
    return state.telegraphSeen;
  }

  return snapshot.hasEcho === true;
}

/**
 * Advance the scheduler by one frame.
 *
 * The same call ends an expired hint, starts the next due one and reports which
 * hint is on screen. `deltaSeconds` above a second is clamped to a second so a
 * long tab freeze cannot skip a hint's whole hold time in one step.
 */
export function updateTutorial(
  state: TutorialState,
  snapshot: TutorialSnapshot,
  deltaSeconds: number,
): TutorialUpdate {
  const rawDelta = Number.isFinite(deltaSeconds) && deltaSeconds > 0 ? deltaSeconds : 0;
  const delta = Math.min(rawDelta, 1);

  if (snapshot.telegraph === true) {
    state.telegraphSeen = true;
  }

  if (snapshot.dashing === true) {
    state.dashSeen = true;
  }

  if (state.activeId !== null) {
    const active = tutorialHintById[state.activeId];

    state.activeFor += delta;

    if ((active.dismissOnDash && state.dashSeen) || state.activeFor >= active.hold) {
      state.activeId = null;
      state.activeFor = 0;
      state.cooldown = tutorialConfig.gapSeconds;
    }
  } else if (state.cooldown > 0) {
    state.cooldown = Math.max(0, state.cooldown - delta);
  }

  let started: TutorialHintId | null = null;

  if (state.activeId === null && state.cooldown <= 0) {
    const elapsed = Number.isFinite(snapshot.elapsed) ? Math.max(0, snapshot.elapsed) : 0;
    const next = tutorialHints.find(
      (definition) =>
        !state.seen.includes(definition.id) &&
        elapsed >= definition.delay &&
        triggerMet(definition, state, snapshot),
    );

    if (next !== undefined) {
      state.seen.push(next.id);
      state.activeId = next.id;
      state.activeFor = 0;
      started = next.id;
    }
  }

  return { id: state.activeId, started };
}

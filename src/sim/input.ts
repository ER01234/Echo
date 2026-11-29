/**
 * One frame of player intent, already converted from raw keyboard input by the
 * render layer. The simulation never reads devices itself.
 */
export interface InputState {
  /** Horizontal intent in -1..1. */
  moveX: number;
  /** Vertical intent in -1..1. */
  moveY: number;
  /** Dash requested this frame (edge-triggered). */
  dash: boolean;
  /**
   * Signature ability requested this frame (edge-triggered). Optional so older
   * callers and tests keep working without an ability.
   */
  ability?: boolean;
}

/** Neutral input, used by tests and by `World.step()` when nobody steers. */
export const noInput: InputState = Object.freeze({ moveX: 0, moveY: 0, dash: false });

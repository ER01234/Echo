/**
 * Development-only URL switches.
 *
 * `?debug=1` draws the overlay, `?speed=N` multiplies the fixed simulation step
 * and `?bot=1` lets the balance bot drive the player. The last two exist so the
 * Playwright soak can cover real game time without a human at the keyboard.
 *
 * Only the search string is inspected, which keeps the rules testable without a
 * browser. The call sites read the switches only in a dev build
 * (`import.meta.env.DEV`), matching the dev-only `window.__echoGame` handle:
 * the production bundle ignores the flags and behaves normally.
 */

/** Accepted simulation speed multiplier; 1 is normal play. */
export const devSpeed = {
  min: 1,
  max: 5,
  default: 1,
} as const;

/** A present switch is on unless its value is an explicit `0` or `false`. */
export function flagEnabled(search: string, name: string): boolean {
  const value = new URLSearchParams(search).get(name);

  if (value === null) {
    return false;
  }

  const normalized = value.trim().toLowerCase();

  return normalized !== '0' && normalized !== 'false';
}

/**
 * Read `?speed=N`.
 *
 * A missing, empty or non-numeric value means normal speed; out-of-range values
 * are clamped instead of rejected, so `?speed=999` still runs (at 5x) instead of
 * silently ignoring the flag. `World.advance` caps the steps per frame, so the
 * upper bound is a data constant rather than an arbitrary loop.
 */
export function parseSpeedFlag(search: string): number {
  const value = new URLSearchParams(search).get('speed');

  if (value === null || value.trim() === '') {
    return devSpeed.default;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return devSpeed.default;
  }

  return Math.min(devSpeed.max, Math.max(devSpeed.min, Math.round(parsed)));
}

/** True when the balance bot should drive the player instead of the keyboard. */
export function isBotEnabled(search: string): boolean {
  return flagEnabled(search, 'bot');
}

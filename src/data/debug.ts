/**
 * Debug overlay copy and layout (task 1.8).
 *
 * `?debug=1` is the only way to enable the overlay; it is never shown in a
 * normal run. Labels are short so the overlay stays out of the way in a corner.
 */
export const debugOverlay = {
  fpsLabel: 'FPS',
  entitiesLabel: 'ENT',
  enemiesLabel: 'EN',
  projectilesLabel: 'PRJ',
  shardsLabel: 'SHD',
  seedLabel: 'SEED',
  /** Minimum time between text refreshes, milliseconds. */
  refreshMs: 250,
  /** Distance from the screen edges, pixels. */
  margin: 24,
} as const;

export type DebugOverlayConfig = typeof debugOverlay;

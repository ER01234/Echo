/**
 * Format a countdown for the HUD.
 *
 * Whole seconds are rounded up so a room that starts at 45 shows `0:45` on the
 * first frame and only turns `0:00` when time is actually over. Invalid and
 * negative values are treated as zero.
 */
export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '0:00';
  }

  const total = Math.ceil(seconds);
  const minutes = Math.floor(total / 60);
  const remainder = total % 60;

  return `${minutes}:${String(remainder).padStart(2, '0')}`;
}

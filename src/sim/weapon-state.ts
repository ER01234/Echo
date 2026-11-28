import type { WeaponId } from '../data/weapons';

/**
 * Per-equipment state. Kept in a tiny pure module so the player can create
 * weapon slots without importing the whole weapon-update graph.
 */
export interface EquippedWeapon {
  readonly id: WeaponId;
  /** Seconds until this weapon may act again. */
  cooldown: number;
  /** Current orbit angle in radians; unused by other kinds. */
  angle: number;
  /** Distance travelled since the last trail puddle, pixels. */
  distance: number;
}

export function createWeaponState(id: WeaponId): EquippedWeapon {
  return { id, cooldown: 0, angle: 0, distance: 0 };
}

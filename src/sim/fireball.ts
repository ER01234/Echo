import type { ContentTag } from '../data/tags';
import type { ExplosionSpec } from '../data/weapons';
import type { PaletteColor } from '../data/palette';
import { spawnEffect } from './effects';
import { damageEnemy } from './enemy';
import { applyStatus } from './status';
import type { World } from './world';

/**
 * Detonate a fireball at a point.
 *
 * Every enemy inside the radius takes area damage, including the direct target,
 * and survivors get the blast status (Burning for the Fireball). The visual
 * effect is the only rendering concern; the simulation just records it.
 */
export function explode(
  world: World,
  x: number,
  y: number,
  radius: number,
  damage: number,
  color: PaletteColor,
  spec: ExplosionSpec,
  sourceId: number | null,
  tags: readonly ContentTag[],
): void {
  spawnEffect(world, { x, y, radius, color, duration: 0.3 });

  for (const enemy of [...world.enemies]) {
    if (!enemy.entity.active) {
      continue;
    }

    const dx = enemy.entity.x - x;
    const dy = enemy.entity.y - y;

    if (dx * dx + dy * dy > radius * radius) {
      continue;
    }

    damageEnemy(world, enemy.entity, damage, { sourceId, tags });

    if (enemy.entity.active && world.enemies.includes(enemy) && spec.status !== undefined) {
      applyStatus(world, enemy, spec.status, { sourceId, tags });
    }
  }
}

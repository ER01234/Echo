import Phaser from 'phaser';
import type { EnemyId } from '../data/enemies';
import { palette } from '../data/palette';
import type { PaletteColor } from '../data/palette';
import { FACING_ROTATION_OFFSET, silhouetteDefinitions, silhouetteFor } from '../data/silhouettes';
import type { SilhouetteDefinition, SilhouetteRing } from '../data/silhouettes';

/**
 * Bakes the data-driven enemy silhouettes into textures (task 4.1c).
 *
 * Baking happens once per texture key and is cached by the global texture
 * manager, so a scene restart or the next room reuses the same images. Shapes are
 * drawn at 2x and displayed at half scale, which keeps the polygon edges smooth
 * while the sprite still matches the collision body.
 */

/** Design pixels are baked at this factor to keep diagonals readable. */
const SUPERSAMPLE = 2;

export function enemyTextureKey(id: EnemyId): string {
  return `enemy-silhouette-${id}`;
}

export function enemyRingTextureKey(id: EnemyId): string {
  return `enemy-ring-${id}`;
}

function toColor(color: PaletteColor): number {
  return Phaser.Display.Color.HexStringToColor(palette[color]).color;
}

function scaledPoints(
  points: readonly (readonly [number, number])[],
  scale: number,
): Phaser.Geom.Point[] {
  return points.map(([x, y]) => new Phaser.Geom.Point(x * scale, y * scale));
}

function drawPart(
  graphics: Phaser.GameObjects.Graphics,
  part: SilhouetteDefinition['parts'][number],
  scale: number,
): void {
  const alpha = part.alpha ?? 1;
  const fill = part.fill === undefined ? null : toColor(part.fill);
  const stroke = part.stroke === undefined ? null : toColor(part.stroke);
  const strokeWidth = (part.strokeWidth ?? 0) * scale;

  switch (part.shape) {
    case 'polygon': {
      const points = scaledPoints(part.points, scale);

      if (fill !== null) {
        graphics.fillStyle(fill, alpha);
        graphics.fillPoints(points, true);
      }

      if (stroke !== null && strokeWidth > 0) {
        graphics.lineStyle(strokeWidth, stroke, alpha);
        graphics.strokePoints(points, true);
      }
      break;
    }
    case 'circle':
      if (fill !== null) {
        graphics.fillStyle(fill, alpha);
        graphics.fillCircle(part.cx * scale, part.cy * scale, part.radius * scale);
      }

      if (stroke !== null && strokeWidth > 0) {
        graphics.lineStyle(strokeWidth, stroke, alpha);
        graphics.strokeCircle(part.cx * scale, part.cy * scale, part.radius * scale);
      }
      break;
    case 'ellipse':
      if (fill !== null) {
        graphics.fillStyle(fill, alpha);
        graphics.fillEllipse(
          part.cx * scale,
          part.cy * scale,
          part.width * scale,
          part.height * scale,
        );
      }

      if (stroke !== null && strokeWidth > 0) {
        graphics.lineStyle(strokeWidth, stroke, alpha);
        graphics.strokeEllipse(
          part.cx * scale,
          part.cy * scale,
          part.width * scale,
          part.height * scale,
        );
      }
      break;
    case 'line':
      if (stroke !== null) {
        graphics.lineStyle(part.width * scale, stroke, alpha);
        graphics.strokePoints(scaledPoints(part.points, scale), false);
      }
      break;
    case 'arc':
      if (stroke !== null) {
        graphics.lineStyle(part.width * scale, stroke, alpha);
        graphics.beginPath();
        graphics.arc(
          part.cx * scale,
          part.cy * scale,
          part.radius * scale,
          part.startAngle,
          part.endAngle,
          false,
        );
        graphics.strokePath();
      }
      break;
  }
}

function bake(
  scene: Phaser.Scene,
  key: string,
  definition: SilhouetteDefinition,
  ring: boolean,
): void {
  const pixels = definition.size * SUPERSAMPLE;
  const graphics = scene.make.graphics({ x: 0, y: 0 }, false);

  if (ring) {
    const ringSpec = definition.ring;

    if (ringSpec === undefined) {
      graphics.destroy();
      return;
    }

    const center = (definition.size / 2) * SUPERSAMPLE;

    graphics.lineStyle(ringSpec.width * SUPERSAMPLE, toColor(ringSpec.color), 1);
    graphics.strokeCircle(center, center, ringSpec.radius * SUPERSAMPLE);
  } else {
    for (const part of definition.parts) {
      drawPart(graphics, part, SUPERSAMPLE);
    }
  }

  graphics.generateTexture(key, pixels, pixels);
  graphics.destroy();
}

/** Bake every silhouette and boss ring that the texture manager does not have yet. */
export function ensureEnemySilhouettes(scene: Phaser.Scene): void {
  for (const id of Object.keys(silhouetteDefinitions) as EnemyId[]) {
    const definition = silhouetteFor(id);
    const key = enemyTextureKey(id);

    if (!scene.textures.exists(key)) {
      bake(scene, key, definition, false);
    }

    if (definition.ring !== undefined) {
      const ringKey = enemyRingTextureKey(id);

      if (!scene.textures.exists(ringKey)) {
        bake(scene, ringKey, definition, true);
      }
    }
  }
}

/** Display scale that matches the drawn body radius to the collision body. */
export function silhouetteScale(id: EnemyId, radius: number): number {
  const definition = silhouetteFor(id);

  // The texture is baked at SUPERSAMPLE, so one design pixel is SUPERSAMPLE
  // texture pixels wide; the sprite scale has to divide that back out.
  return radius / (definition.bodyRadius * SUPERSAMPLE);
}

/** Sprite rotation; only directional silhouettes follow the enemy facing. */
export function silhouetteRotation(id: EnemyId, facing: number): number {
  const definition = silhouetteFor(id);

  return definition.orientation === 'facing' ? facing + FACING_ROTATION_OFFSET : 0;
}

/** Ring of a boss silhouette, or null for regular enemies. */
export function silhouetteRing(id: EnemyId): SilhouetteRing | null {
  return silhouetteFor(id).ring ?? null;
}

/** Sprite alpha while a Ghost winds up its blink. */
export function silhouetteAlpha(kind: EnemyId, phase: string): number {
  return phase === 'windup' && kind === 'ghost' ? 0.35 : 1;
}

import Phaser from 'phaser';
import type { BiomeDefinition } from '../data/biomes';
import { palette } from '../data/palette';
import { simConfig } from '../data/sim';
import { Rng } from '../sim/rng';
import type { World } from '../sim/world';

/**
 * Procedural arena floor for one biome.
 *
 * The game ships a "geometric neon" look instead of tile images, so a biome is a
 * palette combination plus a drawing recipe (`BiomeArena` in `data/biomes.ts`).
 * Everything is drawn once per room into a single `Graphics` object: static
 * decoration costs one draw call and never touches the simulation RNG.
 */

function toColor(css: string): number {
  return Phaser.Display.Color.HexStringToColor(css).color;
}

/** Stone tiles with slabs and cracks, used by the ruins. */
function drawStoneFloor(
  graphics: Phaser.GameObjects.Graphics,
  world: World,
  grid: number,
  accent: number,
): void {
  const cell = simConfig.gridCellSize;

  graphics.lineStyle(1, grid, 0.55);

  for (let x = 0; x <= world.arenaWidth; x += cell) {
    graphics.lineBetween(x, 0, x, world.arenaHeight);
  }

  for (let y = 0; y <= world.arenaHeight; y += cell) {
    graphics.lineBetween(0, y, world.arenaWidth, y);
  }

  // Slabs and cracks are seeded from the world seed so every room looks the
  // same on a replay but different rooms do not repeat exactly.
  const rng = new Rng((world.seed ^ 0x5eed_51ab) >>> 0);
  const slab = cell * 2;
  const slabInset = 6;

  for (let y = 0; y < world.arenaHeight; y += slab) {
    for (let x = 0; x < world.arenaWidth; x += slab) {
      const insetX = rng.range(slabInset, slabInset * 3);
      const insetY = rng.range(slabInset, slabInset * 3);

      graphics.lineStyle(1, accent, 0.08);
      graphics.strokeRect(x + insetX, y + insetY, slab - insetX * 2, slab - insetY * 2);

      if (rng.chance(0.3)) {
        const crackX = x + rng.range(insetX, slab - insetX);
        const crackY = y + rng.range(insetY, slab - insetY);
        const crackLength = rng.range(10, 34);

        graphics.lineStyle(1, accent, 0.12);
        graphics.lineBetween(crackX, crackY, crackX + crackLength, crackY + crackLength * 0.4);
      }
    }
  }
}

/** Mossy swamp: no joints, just pools, ripples and tufts of reeds. */
function drawBogFloor(
  graphics: Phaser.GameObjects.Graphics,
  world: World,
  grid: number,
  accent: number,
): void {
  const rng = new Rng((world.seed ^ 0xb06_5eed) >>> 0);

  // A bog is not black: a thin venom wash over the floor turns the neutral
  // background into swamp green without adding a 17th palette colour.
  graphics.fillStyle(accent, 0.06);
  graphics.fillRect(0, 0, world.arenaWidth, world.arenaHeight);
  graphics.fillStyle(accent, 0.08);

  for (let index = 0; index < 70; index += 1) {
    const x = rng.range(0, world.arenaWidth);
    const y = rng.range(0, world.arenaHeight);
    const radius = rng.range(18, 74);

    graphics.fillCircle(x, y, radius);
  }

  // Larger water patches read as standing bog water.
  for (let index = 0; index < 12; index += 1) {
    const x = rng.range(40, world.arenaWidth - 40);
    const y = rng.range(40, world.arenaHeight - 40);
    const width = rng.range(120, 260);
    const height = rng.range(60, 120);

    graphics.fillStyle(accent, 0.11);
    graphics.fillEllipse(x, y, width, height);
  }

  graphics.lineStyle(1, grid, 0.24);

  for (let index = 0; index < 46; index += 1) {
    const x = rng.range(0, world.arenaWidth);
    const y = rng.range(0, world.arenaHeight);
    const radius = rng.range(6, 30);

    graphics.strokeCircle(x, y, radius);
  }

  // Reeds: short vertical strokes that break up the soft blobs.
  graphics.lineStyle(2, accent, 0.32);

  for (let index = 0; index < 90; index += 1) {
    const x = rng.range(0, world.arenaWidth);
    const y = rng.range(0, world.arenaHeight);
    const height = rng.range(6, 16);

    graphics.lineBetween(x, y, x + rng.range(-4, 4), y - height);
  }
}

/** Violet spire floor: a grid, thin lightning scars and arcane circles. */
function drawSpireFloor(
  graphics: Phaser.GameObjects.Graphics,
  world: World,
  grid: number,
  accent: number,
): void {
  const rng = new Rng((world.seed ^ 0x5b1_2e) >>> 0);
  const cell = simConfig.gridCellSize;

  // Faint violet wash over the neutral floor.
  graphics.fillStyle(accent, 0.05);
  graphics.fillRect(0, 0, world.arenaWidth, world.arenaHeight);

  graphics.lineStyle(1, grid, 0.28);

  for (let x = 0; x <= world.arenaWidth; x += cell) {
    graphics.lineBetween(x, 0, x, world.arenaHeight);
  }

  for (let y = 0; y <= world.arenaHeight; y += cell) {
    graphics.lineBetween(0, y, world.arenaWidth, y);
  }

  // Lightning scars: short polylines that zigzag in a seeded direction.
  graphics.lineStyle(2, accent, 0.2);

  for (let bolt = 0; bolt < 26; bolt += 1) {
    const points: Phaser.Geom.Point[] = [];
    let x = rng.range(0, world.arenaWidth);
    let y = rng.range(0, world.arenaHeight);
    const angle = rng.range(0, Math.PI * 2);
    const segments = rng.int(3, 6);

    points.push(new Phaser.Geom.Point(x, y));

    for (let segment = 0; segment < segments; segment += 1) {
      const length = rng.range(10, 28);
      const jitter = rng.range(-0.5, 0.5);

      x += Math.cos(angle + jitter) * length;
      y += Math.sin(angle + jitter) * length;
      points.push(new Phaser.Geom.Point(x, y));
    }

    graphics.strokePoints(points, false);
  }

  // Arcane circles, like floor runes under the spire.
  graphics.lineStyle(1, grid, 0.24);

  for (let rune = 0; rune < 16; rune += 1) {
    const x = rng.range(0, world.arenaWidth);
    const y = rng.range(0, world.arenaHeight);
    const radius = rng.range(10, 34);

    graphics.strokeCircle(x, y, radius);
    graphics.strokeCircle(x, y, radius * 0.55);
  }
}

/**
 * Fill the arena with the biome's floor.
 *
 * The returned graphic sits at depth 0, under every actor and effect.
 */
export function drawArenaTiles(
  scene: Phaser.Scene,
  world: World,
  biome: BiomeDefinition,
): Phaser.GameObjects.Graphics {
  const graphics = scene.add.graphics().setDepth(0);
  const { arena } = biome;
  const floor = toColor(palette[arena.floor]);
  const grid = toColor(palette[arena.grid]);
  const accent = toColor(palette[arena.accent]);

  graphics.fillStyle(floor, 1);
  graphics.fillRect(0, 0, world.arenaWidth, world.arenaHeight);

  if (arena.pattern === 'bog') {
    drawBogFloor(graphics, world, grid, accent);
  } else if (arena.pattern === 'spire') {
    drawSpireFloor(graphics, world, grid, accent);
  } else {
    drawStoneFloor(graphics, world, grid, accent);
  }

  graphics.lineStyle(2, toColor(palette.echo), 0.3);
  graphics.strokeRect(0, 0, world.arenaWidth, world.arenaHeight);

  return graphics;
}

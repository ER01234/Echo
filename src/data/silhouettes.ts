import type { EnemyId } from './enemies';
import { palette } from './palette';
import type { PaletteColor } from './palette';

/**
 * Vector silhouettes for every enemy (task 4.1c).
 *
 * The game has no sprite files, so a silhouette is a drawing recipe: a design
 * box, an orientation and a short list of shapes. `render/EnemySilhouettes.ts`
 * bakes each recipe into a texture once, and the combat scene renders ordinary
 * `Image` objects from it.
 *
 * Coordinates are pixels inside the design box, with `(0, 0)` in the top-left
 * corner. Shapes are drawn in list order, which keeps layering explicit (body,
 * then armour, then eyes).
 *
 * A "facing" silhouette is authored looking **up** (towards negative Y); the
 * renderer rotates it by `facing + PI/2`, so its front points at the target.
 */

export const silhouetteOrientations = ['facing', 'fixed'] as const;

export type SilhouetteOrientation = (typeof silhouetteOrientations)[number];

export interface SilhouettePaint {
  /** Palette key for the interior; omitted shapes are outline-only. */
  readonly fill?: PaletteColor;
  /** Palette key for the outline. */
  readonly stroke?: PaletteColor;
  /** Outline width in design pixels. */
  readonly strokeWidth?: number;
  /** Opacity 0..1 applied to both fill and outline. */
  readonly alpha?: number;
}

export type SilhouettePart =
  | (SilhouettePaint & {
      readonly shape: 'polygon';
      readonly points: readonly (readonly [number, number])[];
    })
  | (SilhouettePaint & {
      readonly shape: 'circle';
      readonly cx: number;
      readonly cy: number;
      readonly radius: number;
    })
  | (SilhouettePaint & {
      readonly shape: 'ellipse';
      readonly cx: number;
      readonly cy: number;
      readonly width: number;
      readonly height: number;
    })
  | (SilhouettePaint & {
      readonly shape: 'line';
      readonly points: readonly (readonly [number, number])[];
      /** Line width in design pixels. */
      readonly width: number;
    })
  | (SilhouettePaint & {
      readonly shape: 'arc';
      readonly cx: number;
      readonly cy: number;
      readonly radius: number;
      /** Start angle in radians, clockwise from the positive X axis. */
      readonly startAngle: number;
      readonly endAngle: number;
      /** Arc line width in design pixels. */
      readonly width: number;
    });

/** Decorative ring around a boss, drawn as a second rotating texture. */
export interface SilhouetteRing {
  readonly radius: number;
  readonly color: PaletteColor;
  readonly width: number;
}

export interface SilhouetteDefinition {
  /** Side of the square design box in pixels. */
  readonly size: number;
  readonly orientation: SilhouetteOrientation;
  /**
   * Radius of the drawn body in design pixels. The renderer scales the sprite so
   * this radius matches the collision body, which keeps the visible hitbox
   * honest even when the box carries a long bow or branches.
   */
  readonly bodyRadius: number;
  readonly parts: readonly SilhouettePart[];
  /** Present on bosses only; rendered as a slow rotating ring behind the body. */
  readonly ring?: SilhouetteRing;
}

const HALF_PI = Math.PI / 2;

export const silhouetteDefinitions = {
  crawler: {
    size: 64,
    orientation: 'fixed',
    bodyRadius: 20,
    parts: [
      {
        shape: 'polygon',
        fill: 'steel',
        stroke: 'line',
        strokeWidth: 2,
        points: [
          [32, 10],
          [52, 20],
          [52, 44],
          [32, 54],
          [12, 44],
          [12, 20],
        ],
      },
      {
        shape: 'line',
        stroke: 'steel',
        width: 2,
        points: [
          [14, 30],
          [2, 22],
        ],
      },
      {
        shape: 'line',
        stroke: 'steel',
        width: 2,
        points: [
          [14, 40],
          [2, 48],
        ],
      },
      {
        shape: 'line',
        stroke: 'steel',
        width: 2,
        points: [
          [50, 30],
          [62, 22],
        ],
      },
      {
        shape: 'line',
        stroke: 'steel',
        width: 2,
        points: [
          [50, 40],
          [62, 48],
        ],
      },
      { shape: 'circle', fill: 'text', cx: 32, cy: 29, radius: 3 },
    ],
  },
  rat: {
    size: 48,
    orientation: 'fixed',
    bodyRadius: 14,
    parts: [
      {
        shape: 'polygon',
        fill: 'muted',
        stroke: 'line',
        strokeWidth: 1,
        points: [
          [24, 10],
          [36, 18],
          [38, 32],
          [30, 42],
          [18, 42],
          [10, 32],
          [12, 18],
        ],
      },
      {
        shape: 'polygon',
        fill: 'muted',
        stroke: 'line',
        strokeWidth: 1,
        points: [
          [12, 14],
          [6, 4],
          [18, 8],
        ],
      },
      {
        shape: 'polygon',
        fill: 'muted',
        stroke: 'line',
        strokeWidth: 1,
        points: [
          [36, 14],
          [42, 4],
          [30, 8],
        ],
      },
      {
        shape: 'line',
        stroke: 'muted',
        width: 2,
        points: [
          [22, 42],
          [32, 46],
          [42, 44],
        ],
      },
      { shape: 'circle', fill: 'text', cx: 20, cy: 24, radius: 2 },
    ],
  },
  archer: {
    size: 64,
    orientation: 'facing',
    bodyRadius: 13,
    parts: [
      {
        shape: 'polygon',
        fill: 'slow',
        stroke: 'line',
        strokeWidth: 2,
        points: [
          [32, 8],
          [45, 20],
          [41, 40],
          [32, 48],
          [23, 40],
          [19, 20],
        ],
      },
      {
        shape: 'arc',
        stroke: 'text',
        width: 3,
        cx: 32,
        cy: 36,
        radius: 22,
        startAngle: -Math.PI * 0.78,
        endAngle: -Math.PI * 0.22,
      },
      {
        shape: 'line',
        stroke: 'slow',
        width: 1,
        points: [
          [15, 22],
          [49, 22],
        ],
      },
      {
        shape: 'line',
        stroke: 'text',
        width: 2,
        points: [
          [32, 10],
          [32, 30],
        ],
      },
      { shape: 'circle', fill: 'text', cx: 28, cy: 26, radius: 2 },
      { shape: 'circle', fill: 'text', cx: 36, cy: 26, radius: 2 },
    ],
  },
  shieldbearer: {
    size: 72,
    orientation: 'facing',
    bodyRadius: 12,
    parts: [
      {
        shape: 'polygon',
        fill: 'resonance',
        stroke: 'line',
        strokeWidth: 2,
        points: [
          [26, 66],
          [46, 66],
          [44, 28],
          [28, 28],
        ],
      },
      {
        shape: 'circle',
        fill: 'resonance',
        alpha: 0.35,
        cx: 36,
        cy: 26,
        radius: 22,
      },
      {
        shape: 'arc',
        stroke: 'shard',
        width: 6,
        cx: 36,
        cy: 26,
        radius: 22,
        startAngle: Math.PI,
        endAngle: Math.PI * 2,
      },
      { shape: 'circle', fill: 'shard', cx: 36, cy: 20, radius: 5 },
      { shape: 'circle', fill: 'text', cx: 32, cy: 36, radius: 2 },
      { shape: 'circle', fill: 'text', cx: 40, cy: 36, radius: 2 },
    ],
  },
  bomber: {
    size: 56,
    orientation: 'fixed',
    bodyRadius: 16,
    parts: [
      {
        shape: 'circle',
        fill: 'danger',
        stroke: 'line',
        strokeWidth: 2,
        cx: 28,
        cy: 34,
        radius: 16,
      },
      {
        shape: 'line',
        stroke: 'shard',
        width: 3,
        points: [
          [30, 18],
          [36, 10],
          [33, 3],
        ],
      },
      {
        shape: 'line',
        stroke: 'danger',
        width: 2,
        points: [
          [28, 14],
          [28, 7],
        ],
      },
      {
        shape: 'line',
        stroke: 'danger',
        width: 2,
        points: [
          [10, 34],
          [3, 34],
        ],
      },
      {
        shape: 'line',
        stroke: 'danger',
        width: 2,
        points: [
          [46, 34],
          [53, 34],
        ],
      },
      { shape: 'circle', fill: 'text', cx: 28, cy: 34, radius: 6 },
    ],
  },
  ghost: {
    size: 64,
    orientation: 'fixed',
    bodyRadius: 14,
    parts: [
      {
        shape: 'polygon',
        fill: 'echo',
        stroke: 'echo',
        strokeWidth: 2,
        alpha: 0.85,
        points: [
          [32, 6],
          [46, 20],
          [45, 42],
          [38, 54],
          [32, 48],
          [26, 54],
          [19, 42],
          [18, 20],
        ],
      },
      { shape: 'circle', fill: 'text', cx: 27, cy: 28, radius: 3 },
      { shape: 'circle', fill: 'text', cx: 37, cy: 28, radius: 3 },
      {
        shape: 'line',
        stroke: 'echo',
        width: 2,
        points: [
          [32, 54],
          [32, 60],
        ],
      },
    ],
  },
  ruinWarden: {
    size: 96,
    orientation: 'fixed',
    bodyRadius: 30,
    parts: [
      {
        shape: 'polygon',
        fill: 'shard',
        stroke: 'resonance',
        strokeWidth: 3,
        alpha: 0.92,
        points: [
          [48, 8],
          [66, 20],
          [78, 42],
          [70, 66],
          [48, 86],
          [26, 66],
          [18, 42],
          [30, 20],
        ],
      },
      {
        shape: 'line',
        stroke: 'shard',
        width: 3,
        points: [
          [30, 20],
          [22, 10],
        ],
      },
      {
        shape: 'line',
        stroke: 'shard',
        width: 3,
        points: [
          [66, 20],
          [74, 10],
        ],
      },
      { shape: 'circle', fill: 'danger', cx: 48, cy: 48, radius: 12 },
      { shape: 'circle', fill: 'text', cx: 40, cy: 38, radius: 3 },
      { shape: 'circle', fill: 'text', cx: 56, cy: 38, radius: 3 },
    ],
  },
  stoneGuardian: {
    size: 160,
    orientation: 'fixed',
    bodyRadius: 58,
    parts: [
      {
        shape: 'polygon',
        fill: 'steel',
        stroke: 'line',
        strokeWidth: 4,
        alpha: 0.92,
        points: [
          [80, 12],
          [116, 30],
          [138, 68],
          [122, 110],
          [80, 140],
          [38, 110],
          [22, 68],
          [44, 30],
        ],
      },
      {
        shape: 'line',
        stroke: 'line',
        width: 3,
        points: [
          [44, 44],
          [24, 36],
        ],
      },
      {
        shape: 'line',
        stroke: 'line',
        width: 3,
        points: [
          [116, 44],
          [136, 36],
        ],
      },
      {
        shape: 'polygon',
        fill: 'resonance',
        stroke: 'danger',
        strokeWidth: 2,
        points: [
          [80, 48],
          [102, 68],
          [94, 96],
          [66, 96],
          [58, 68],
        ],
      },
      { shape: 'circle', fill: 'text', cx: 68, cy: 60, radius: 4 },
      { shape: 'circle', fill: 'text', cx: 92, cy: 60, radius: 4 },
    ],
    ring: { radius: 70, color: 'steel', width: 3 },
  },
  mireSlug: {
    size: 64,
    orientation: 'fixed',
    bodyRadius: 26,
    parts: [
      {
        shape: 'polygon',
        fill: 'poison',
        stroke: 'line',
        strokeWidth: 2,
        alpha: 0.9,
        points: [
          [32, 8],
          [50, 16],
          [58, 32],
          [52, 48],
          [38, 56],
          [22, 54],
          [10, 44],
          [6, 28],
          [16, 14],
        ],
      },
      { shape: 'circle', fill: 'text', cx: 26, cy: 30, radius: 3 },
      { shape: 'circle', fill: 'text', cx: 38, cy: 30, radius: 3 },
      {
        shape: 'line',
        stroke: 'poison',
        width: 2,
        points: [
          [24, 56],
          [18, 62],
        ],
      },
      {
        shape: 'line',
        stroke: 'poison',
        width: 2,
        points: [
          [40, 56],
          [46, 62],
        ],
      },
    ],
  },
  spitter: {
    size: 64,
    orientation: 'fixed',
    bodyRadius: 20,
    parts: [
      {
        shape: 'polygon',
        fill: 'slow',
        stroke: 'line',
        strokeWidth: 2,
        points: [
          [32, 8],
          [48, 22],
          [52, 42],
          [40, 56],
          [24, 56],
          [12, 42],
          [16, 22],
        ],
      },
      { shape: 'circle', fill: 'danger', cx: 32, cy: 32, radius: 9 },
      { shape: 'circle', fill: 'poison', cx: 16, cy: 14, radius: 4 },
      { shape: 'circle', fill: 'poison', cx: 48, cy: 14, radius: 4 },
      {
        shape: 'line',
        stroke: 'slow',
        width: 2,
        points: [
          [32, 8],
          [32, 2],
        ],
      },
    ],
  },
  mireFrog: {
    size: 72,
    orientation: 'facing',
    bodyRadius: 26,
    parts: [
      {
        shape: 'polygon',
        fill: 'shard',
        stroke: 'line',
        strokeWidth: 2,
        points: [
          [36, 18],
          [56, 30],
          [62, 50],
          [50, 64],
          [22, 64],
          [10, 50],
          [16, 30],
        ],
      },
      { shape: 'circle', fill: 'text', cx: 28, cy: 20, radius: 5 },
      { shape: 'circle', fill: 'text', cx: 44, cy: 20, radius: 5 },
      { shape: 'circle', fill: 'void', cx: 28, cy: 20, radius: 2 },
      { shape: 'circle', fill: 'void', cx: 44, cy: 20, radius: 2 },
      {
        shape: 'line',
        stroke: 'shard',
        width: 3,
        points: [
          [14, 52],
          [2, 60],
        ],
      },
      {
        shape: 'line',
        stroke: 'shard',
        width: 3,
        points: [
          [58, 52],
          [70, 60],
        ],
      },
    ],
  },
  gnatSwarm: {
    size: 40,
    orientation: 'fixed',
    bodyRadius: 6,
    parts: [
      {
        shape: 'polygon',
        fill: 'muted',
        stroke: 'line',
        strokeWidth: 1,
        points: [
          [20, 12],
          [30, 28],
          [10, 28],
        ],
      },
      {
        shape: 'line',
        stroke: 'text',
        width: 1.5,
        points: [
          [20, 20],
          [4, 8],
        ],
      },
      {
        shape: 'line',
        stroke: 'text',
        width: 1.5,
        points: [
          [20, 20],
          [36, 8],
        ],
      },
      {
        shape: 'line',
        stroke: 'danger',
        width: 2,
        points: [
          [20, 28],
          [20, 36],
        ],
      },
    ],
  },
  rotter: {
    size: 64,
    orientation: 'fixed',
    bodyRadius: 25,
    parts: [
      {
        shape: 'polygon',
        fill: 'danger',
        stroke: 'line',
        strokeWidth: 2,
        alpha: 0.9,
        points: [
          [32, 8],
          [48, 14],
          [58, 28],
          [54, 46],
          [42, 58],
          [24, 56],
          [10, 44],
          [8, 26],
          [18, 14],
        ],
      },
      { shape: 'circle', fill: 'void', cx: 24, cy: 26, radius: 5 },
      { shape: 'circle', fill: 'void', cx: 42, cy: 34, radius: 4 },
      { shape: 'circle', fill: 'void', cx: 30, cy: 44, radius: 3 },
      { shape: 'circle', fill: 'shard', cx: 44, cy: 20, radius: 3 },
    ],
  },
  mireRoot: {
    size: 96,
    orientation: 'facing',
    bodyRadius: 16,
    parts: [
      {
        shape: 'circle',
        fill: 'steel',
        stroke: 'line',
        strokeWidth: 2,
        cx: 48,
        cy: 48,
        radius: 16,
      },
      {
        shape: 'line',
        stroke: 'steel',
        width: 3,
        points: [
          [48, 48],
          [48, 10],
        ],
      },
      {
        shape: 'line',
        stroke: 'steel',
        width: 3,
        points: [
          [48, 48],
          [20, 16],
        ],
      },
      {
        shape: 'line',
        stroke: 'steel',
        width: 3,
        points: [
          [48, 48],
          [76, 16],
        ],
      },
      {
        shape: 'line',
        stroke: 'steel',
        width: 3,
        points: [
          [48, 48],
          [12, 44],
        ],
      },
      {
        shape: 'line',
        stroke: 'steel',
        width: 3,
        points: [
          [48, 48],
          [84, 44],
        ],
      },
      {
        shape: 'line',
        stroke: 'steel',
        width: 3,
        points: [
          [48, 48],
          [28, 78],
        ],
      },
      {
        shape: 'line',
        stroke: 'steel',
        width: 3,
        points: [
          [48, 48],
          [68, 78],
        ],
      },
      {
        shape: 'line',
        stroke: 'steel',
        width: 3,
        points: [
          [48, 48],
          [48, 88],
        ],
      },
      { shape: 'circle', fill: 'poison', cx: 48, cy: 10, radius: 3 },
      { shape: 'circle', fill: 'poison', cx: 20, cy: 16, radius: 3 },
      { shape: 'circle', fill: 'poison', cx: 76, cy: 16, radius: 3 },
      { shape: 'circle', fill: 'poison', cx: 12, cy: 44, radius: 3 },
      { shape: 'circle', fill: 'poison', cx: 84, cy: 44, radius: 3 },
      { shape: 'circle', fill: 'poison', cx: 28, cy: 78, radius: 3 },
      { shape: 'circle', fill: 'poison', cx: 68, cy: 78, radius: 3 },
      { shape: 'circle', fill: 'poison', cx: 48, cy: 88, radius: 3 },
      { shape: 'circle', fill: 'danger', cx: 48, cy: 48, radius: 5 },
    ],
  },
  bogElder: {
    size: 96,
    orientation: 'fixed',
    bodyRadius: 32,
    parts: [
      {
        shape: 'polygon',
        fill: 'resonance',
        stroke: 'poison',
        strokeWidth: 3,
        alpha: 0.9,
        points: [
          [48, 14],
          [68, 26],
          [80, 48],
          [72, 70],
          [48, 86],
          [24, 70],
          [16, 48],
          [28, 26],
        ],
      },
      {
        shape: 'line',
        stroke: 'shard',
        width: 3,
        points: [
          [38, 18],
          [24, 6],
          [16, 2],
        ],
      },
      {
        shape: 'line',
        stroke: 'shard',
        width: 3,
        points: [
          [48, 12],
          [48, 2],
        ],
      },
      {
        shape: 'line',
        stroke: 'shard',
        width: 3,
        points: [
          [58, 18],
          [72, 6],
          [80, 2],
        ],
      },
      { shape: 'circle', fill: 'text', cx: 40, cy: 40, radius: 4 },
      { shape: 'circle', fill: 'text', cx: 56, cy: 40, radius: 4 },
      {
        shape: 'line',
        stroke: 'poison',
        width: 3,
        points: [
          [30, 78],
          [20, 90],
        ],
      },
      {
        shape: 'line',
        stroke: 'poison',
        width: 3,
        points: [
          [66, 78],
          [76, 90],
        ],
      },
    ],
  },
  spawnEgg: {
    size: 48,
    orientation: 'fixed',
    bodyRadius: 14,
    parts: [
      {
        shape: 'ellipse',
        fill: 'heal',
        stroke: 'line',
        strokeWidth: 2,
        alpha: 0.9,
        cx: 24,
        cy: 28,
        width: 28,
        height: 36,
      },
      {
        shape: 'line',
        stroke: 'line',
        width: 2,
        points: [
          [18, 18],
          [24, 26],
          [20, 34],
        ],
      },
      {
        shape: 'line',
        stroke: 'line',
        width: 2,
        points: [
          [30, 14],
          [26, 24],
        ],
      },
      { shape: 'circle', fill: 'poison', cx: 18, cy: 30, radius: 2 },
      { shape: 'circle', fill: 'poison', cx: 30, cy: 34, radius: 2 },
    ],
  },
  mireMother: {
    size: 160,
    orientation: 'fixed',
    bodyRadius: 48,
    parts: [
      {
        shape: 'ellipse',
        fill: 'poison',
        stroke: 'resonance',
        strokeWidth: 4,
        alpha: 0.9,
        cx: 80,
        cy: 84,
        width: 96,
        height: 80,
      },
      { shape: 'ellipse', fill: 'danger', cx: 80, cy: 92, width: 34, height: 22 },
      { shape: 'circle', fill: 'text', cx: 62, cy: 68, radius: 6 },
      { shape: 'circle', fill: 'text', cx: 98, cy: 68, radius: 6 },
      {
        shape: 'line',
        stroke: 'shard',
        width: 3,
        points: [
          [64, 48],
          [52, 32],
        ],
      },
      {
        shape: 'line',
        stroke: 'shard',
        width: 3,
        points: [
          [80, 44],
          [80, 28],
        ],
      },
      {
        shape: 'line',
        stroke: 'shard',
        width: 3,
        points: [
          [96, 48],
          [108, 32],
        ],
      },
      {
        shape: 'line',
        stroke: 'poison',
        width: 5,
        points: [
          [58, 118],
          [44, 146],
        ],
      },
      {
        shape: 'line',
        stroke: 'poison',
        width: 5,
        points: [
          [80, 120],
          [80, 152],
        ],
      },
      {
        shape: 'line',
        stroke: 'poison',
        width: 5,
        points: [
          [102, 118],
          [116, 146],
        ],
      },
    ],
    ring: { radius: 70, color: 'poison', width: 3 },
  },
  /**
   * Biome 3 "Spire": angular, technical silhouettes. The knight carries a kite
   * shield and a spear, the mage a staff, the drone a rotor cross; the clone is
   * drawn as two offset diamonds that split into a shard on death.
   */
  spireKnight: {
    size: 72,
    orientation: 'facing',
    bodyRadius: 14,
    parts: [
      {
        shape: 'polygon',
        fill: 'steel',
        stroke: 'line',
        strokeWidth: 2,
        points: [
          [28, 58],
          [44, 58],
          [42, 34],
          [30, 34],
        ],
      },
      {
        shape: 'polygon',
        fill: 'steel',
        stroke: 'shard',
        strokeWidth: 3,
        alpha: 0.35,
        points: [
          [36, 6],
          [54, 22],
          [36, 50],
          [18, 22],
        ],
      },
      {
        shape: 'line',
        stroke: 'text',
        width: 2,
        points: [
          [36, 2],
          [36, 56],
        ],
      },
      { shape: 'circle', fill: 'text', cx: 32, cy: 42, radius: 2 },
      { shape: 'circle', fill: 'text', cx: 40, cy: 42, radius: 2 },
    ],
  },
  spireMage: {
    size: 64,
    orientation: 'fixed',
    bodyRadius: 14,
    parts: [
      {
        shape: 'polygon',
        fill: 'resonance',
        stroke: 'line',
        strokeWidth: 2,
        points: [
          [32, 10],
          [44, 24],
          [52, 58],
          [12, 58],
          [20, 24],
        ],
      },
      {
        shape: 'circle',
        fill: 'resonance',
        stroke: 'text',
        strokeWidth: 2,
        cx: 32,
        cy: 18,
        radius: 8,
      },
      {
        shape: 'line',
        stroke: 'shard',
        width: 3,
        points: [
          [52, 58],
          [56, 6],
        ],
      },
      { shape: 'circle', fill: 'echo', cx: 56, cy: 6, radius: 4 },
      { shape: 'circle', fill: 'text', cx: 28, cy: 20, radius: 2 },
      { shape: 'circle', fill: 'text', cx: 36, cy: 20, radius: 2 },
    ],
  },
  spireDrone: {
    size: 48,
    orientation: 'fixed',
    bodyRadius: 9,
    parts: [
      {
        shape: 'polygon',
        fill: 'echo',
        stroke: 'line',
        strokeWidth: 2,
        points: [
          [24, 6],
          [42, 24],
          [24, 42],
          [6, 24],
        ],
      },
      {
        shape: 'line',
        stroke: 'text',
        width: 1.5,
        points: [
          [4, 24],
          [44, 24],
        ],
      },
      {
        shape: 'line',
        stroke: 'text',
        width: 1.5,
        points: [
          [24, 4],
          [24, 44],
        ],
      },
      { shape: 'circle', fill: 'danger', cx: 24, cy: 24, radius: 4 },
    ],
  },
  spireClone: {
    size: 64,
    orientation: 'fixed',
    bodyRadius: 14,
    parts: [
      {
        shape: 'polygon',
        fill: 'slow',
        stroke: 'line',
        strokeWidth: 1,
        alpha: 0.4,
        points: [
          [32, 10],
          [48, 26],
          [32, 42],
          [16, 26],
        ],
      },
      {
        shape: 'polygon',
        fill: 'slow',
        stroke: 'line',
        strokeWidth: 2,
        alpha: 0.85,
        points: [
          [40, 22],
          [54, 36],
          [40, 50],
          [26, 36],
        ],
      },
      { shape: 'circle', fill: 'text', cx: 36, cy: 34, radius: 2 },
      { shape: 'circle', fill: 'text', cx: 44, cy: 34, radius: 2 },
    ],
  },
  cloneShard: {
    size: 40,
    orientation: 'fixed',
    bodyRadius: 8,
    parts: [
      {
        shape: 'polygon',
        fill: 'muted',
        stroke: 'line',
        strokeWidth: 1.5,
        points: [
          [20, 6],
          [34, 20],
          [20, 34],
          [6, 20],
        ],
      },
      { shape: 'circle', fill: 'text', cx: 20, cy: 20, radius: 2 },
    ],
  },
  spireSpark: {
    size: 48,
    orientation: 'fixed',
    bodyRadius: 9,
    parts: [
      {
        shape: 'polygon',
        fill: 'shock',
        stroke: 'line',
        strokeWidth: 1.5,
        alpha: 0.9,
        points: [
          [26, 4],
          [14, 24],
          [22, 24],
          [16, 44],
          [34, 22],
          [26, 22],
        ],
      },
      { shape: 'circle', fill: 'danger', cx: 26, cy: 24, radius: 3 },
    ],
  },
  spireKeeper: {
    size: 96,
    orientation: 'fixed',
    bodyRadius: 18,
    parts: [
      {
        shape: 'polygon',
        fill: 'shard',
        stroke: 'line',
        strokeWidth: 2,
        alpha: 0.85,
        points: [
          [48, 6],
          [62, 24],
          [58, 84],
          [38, 84],
          [34, 24],
        ],
      },
      { shape: 'ellipse', fill: 'danger', cx: 48, cy: 34, width: 22, height: 10 },
      { shape: 'circle', fill: 'text', cx: 48, cy: 34, radius: 3 },
      {
        shape: 'polygon',
        fill: 'steel',
        stroke: 'line',
        strokeWidth: 1.5,
        points: [
          [30, 84],
          [66, 84],
          [72, 92],
          [24, 92],
        ],
      },
    ],
  },
  spireWarden: {
    size: 96,
    orientation: 'fixed',
    bodyRadius: 32,
    parts: [
      {
        shape: 'circle',
        fill: 'danger',
        stroke: 'shard',
        strokeWidth: 3,
        alpha: 0.9,
        cx: 48,
        cy: 48,
        radius: 30,
      },
      { shape: 'circle', stroke: 'shard', strokeWidth: 2, cx: 48, cy: 48, radius: 38 },
      {
        shape: 'line',
        stroke: 'text',
        width: 3,
        points: [
          [48, 48],
          [48, 26],
        ],
      },
      {
        shape: 'line',
        stroke: 'text',
        width: 3,
        points: [
          [48, 48],
          [62, 54],
        ],
      },
      {
        shape: 'line',
        stroke: 'shard',
        width: 2,
        points: [
          [48, 8],
          [48, 13],
        ],
      },
      {
        shape: 'line',
        stroke: 'shard',
        width: 2,
        points: [
          [48, 83],
          [48, 88],
        ],
      },
      {
        shape: 'line',
        stroke: 'shard',
        width: 2,
        points: [
          [8, 48],
          [13, 48],
        ],
      },
      {
        shape: 'line',
        stroke: 'shard',
        width: 2,
        points: [
          [83, 48],
          [88, 48],
        ],
      },
      { shape: 'circle', fill: 'text', cx: 48, cy: 48, radius: 5 },
    ],
  },
  antichronicler: {
    size: 160,
    orientation: 'fixed',
    bodyRadius: 56,
    parts: [
      {
        shape: 'polygon',
        fill: 'resonance',
        stroke: 'danger',
        strokeWidth: 4,
        alpha: 0.9,
        points: [
          [80, 10],
          [112, 40],
          [104, 104],
          [80, 142],
          [56, 104],
          [48, 40],
        ],
      },
      {
        shape: 'polygon',
        fill: 'text',
        stroke: 'echo',
        strokeWidth: 2,
        alpha: 0.25,
        points: [
          [80, 40],
          [98, 66],
          [80, 92],
          [62, 66],
        ],
      },
      {
        shape: 'line',
        stroke: 'shard',
        width: 3,
        points: [
          [60, 22],
          [52, 8],
        ],
      },
      {
        shape: 'line',
        stroke: 'shard',
        width: 3,
        points: [
          [80, 14],
          [80, 4],
        ],
      },
      {
        shape: 'line',
        stroke: 'shard',
        width: 3,
        points: [
          [100, 22],
          [108, 8],
        ],
      },
      { shape: 'circle', fill: 'text', cx: 68, cy: 48, radius: 5 },
      { shape: 'circle', fill: 'text', cx: 92, cy: 48, radius: 5 },
      {
        shape: 'line',
        stroke: 'resonance',
        width: 4,
        points: [
          [58, 112],
          [44, 140],
        ],
      },
      {
        shape: 'line',
        stroke: 'resonance',
        width: 4,
        points: [
          [102, 112],
          [116, 140],
        ],
      },
    ],
    ring: { radius: 72, color: 'resonance', width: 3 },
  },
} as const satisfies Record<EnemyId, SilhouetteDefinition>;

export type SilhouetteDefinitions = typeof silhouetteDefinitions;

/** Half a turn, used by tests and by the facing-orientation rule. */
export const FACING_ROTATION_OFFSET = HALF_PI;

/**
 * Lookup widened to the interface so callers can read optional fields
 * (`ring`) without narrowing the literal registry type.
 */
export function silhouetteFor(id: EnemyId): SilhouetteDefinition {
  return silhouetteDefinitions[id];
}

export interface SilhouetteIssue {
  readonly path: string;
  readonly message: string;
}

function isPaletteColor(value: unknown): value is PaletteColor {
  return typeof value === 'string' && value in palette;
}

function checkPoint(
  issues: SilhouetteIssue[],
  path: string,
  point: readonly [number, number],
  bounds: number,
): void {
  for (const [index, value] of [point[0], point[1]].entries()) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      issues.push({ path: `${path}[${index}]`, message: 'must be a finite number' });
      continue;
    }

    if (value < -bounds || value > bounds) {
      issues.push({
        path: `${path}[${index}]`,
        message: `must be inside the design box (0..${bounds})`,
      });
    }
  }
}

function checkPart(
  issues: SilhouetteIssue[],
  path: string,
  part: SilhouettePart,
  size: number,
): void {
  const bounds = size + Math.max(4, (part.strokeWidth ?? 0) * 2);
  const usesShapeWidth = part.shape === 'line' || part.shape === 'arc';

  if (part.fill !== undefined && !isPaletteColor(part.fill)) {
    issues.push({ path: `${path}.fill`, message: `unknown palette colour ${String(part.fill)}` });
  }

  if (part.stroke !== undefined) {
    if (!isPaletteColor(part.stroke)) {
      issues.push({
        path: `${path}.stroke`,
        message: `unknown palette colour ${String(part.stroke)}`,
      });
    }

    if (!usesShapeWidth && !(typeof part.strokeWidth === 'number' && part.strokeWidth > 0)) {
      issues.push({ path: `${path}.strokeWidth`, message: 'must be > 0 when stroke is set' });
    }
  }

  if (part.stroke === undefined && part.strokeWidth !== undefined) {
    issues.push({ path: `${path}.strokeWidth`, message: 'has no effect without stroke' });
  }

  if (part.alpha !== undefined) {
    if (typeof part.alpha !== 'number' || !Number.isFinite(part.alpha)) {
      issues.push({ path: `${path}.alpha`, message: 'must be a finite number' });
    } else if (part.alpha < 0 || part.alpha > 1) {
      issues.push({ path: `${path}.alpha`, message: 'must be between 0 and 1' });
    }
  }

  if (
    part.shape !== 'line' &&
    part.shape !== 'arc' &&
    part.fill === undefined &&
    part.stroke === undefined
  ) {
    issues.push({ path, message: 'needs a fill or a stroke' });
  }

  switch (part.shape) {
    case 'polygon':
      if (part.points.length < 3) {
        issues.push({ path: `${path}.points`, message: 'must list at least three points' });
      }

      part.points.forEach((point, index) =>
        checkPoint(issues, `${path}.points[${index}]`, point, bounds),
      );
      break;
    case 'line':
      if (part.points.length < 2) {
        issues.push({ path: `${path}.points`, message: 'must list at least two points' });
      }

      if (!(typeof part.width === 'number' && part.width > 0)) {
        issues.push({ path: `${path}.width`, message: 'must be > 0' });
      }

      if (part.stroke === undefined) {
        issues.push({ path: `${path}.stroke`, message: 'a line needs a stroke colour' });
      }

      part.points.forEach((point, index) =>
        checkPoint(issues, `${path}.points[${index}]`, point, bounds),
      );
      break;
    case 'circle':
      checkFiniteNumber(issues, `${path}.cx`, part.cx);
      checkFiniteNumber(issues, `${path}.cy`, part.cy);
      checkPositive(issues, `${path}.radius`, part.radius);
      break;
    case 'ellipse':
      checkFiniteNumber(issues, `${path}.cx`, part.cx);
      checkFiniteNumber(issues, `${path}.cy`, part.cy);
      checkPositive(issues, `${path}.width`, part.width);
      checkPositive(issues, `${path}.height`, part.height);
      break;
    case 'arc':
      checkFiniteNumber(issues, `${path}.cx`, part.cx);
      checkFiniteNumber(issues, `${path}.cy`, part.cy);
      checkFiniteNumber(issues, `${path}.startAngle`, part.startAngle);
      checkFiniteNumber(issues, `${path}.endAngle`, part.endAngle);
      checkPositive(issues, `${path}.radius`, part.radius);

      if (!(typeof part.width === 'number' && part.width > 0)) {
        issues.push({ path: `${path}.width`, message: 'must be > 0' });
      }

      if (part.stroke === undefined) {
        issues.push({ path: `${path}.stroke`, message: 'an arc needs a stroke colour' });
      }
      break;
  }
}

function checkFiniteNumber(issues: SilhouetteIssue[], path: string, value: number): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    issues.push({ path, message: 'must be a finite number' });
  }
}

function checkPositive(issues: SilhouetteIssue[], path: string, value: number): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    issues.push({ path, message: 'must be a finite number' });
    return;
  }

  if (value <= 0) {
    issues.push({ path, message: 'must be > 0' });
  }
}

/** Collect every problem in the silhouette recipes (empty array = valid). */
export function findSilhouetteIssues(
  definitions: Readonly<Record<string, SilhouetteDefinition>> = silhouetteDefinitions,
): SilhouetteIssue[] {
  const issues: SilhouetteIssue[] = [];

  for (const [id, definition] of Object.entries(definitions)) {
    const path = `silhouettes.${id}`;

    if (!Number.isFinite(definition.size) || definition.size < 16 || definition.size > 512) {
      issues.push({ path: `${path}.size`, message: 'must be between 16 and 512' });
      continue;
    }

    if (!(typeof definition.bodyRadius === 'number' && Number.isFinite(definition.bodyRadius))) {
      issues.push({ path: `${path}.bodyRadius`, message: 'must be a finite number' });
    } else if (definition.bodyRadius <= 0) {
      issues.push({ path: `${path}.bodyRadius`, message: 'must be > 0' });
    } else if (definition.bodyRadius > definition.size / 2) {
      issues.push({ path: `${path}.bodyRadius`, message: 'must fit inside the design box' });
    }

    if (!Array.isArray(definition.parts) || definition.parts.length === 0) {
      issues.push({ path: `${path}.parts`, message: 'must list at least one shape' });
    } else {
      definition.parts.forEach((part, index) =>
        checkPart(issues, `${path}.parts[${index}]`, part, definition.size),
      );
    }

    if (definition.ring !== undefined) {
      const ring = definition.ring;

      if (!(typeof ring.radius === 'number' && ring.radius > 0)) {
        issues.push({ path: `${path}.ring.radius`, message: 'must be > 0' });
      } else if (ring.radius > definition.size / 2 + 16) {
        issues.push({ path: `${path}.ring.radius`, message: 'must fit the design box' });
      }

      if (!(typeof ring.width === 'number' && ring.width > 0)) {
        issues.push({ path: `${path}.ring.width`, message: 'must be > 0' });
      }

      if (!isPaletteColor(ring.color)) {
        issues.push({
          path: `${path}.ring.color`,
          message: `unknown palette colour ${String(ring.color)}`,
        });
      }
    }
  }

  return issues;
}

/**
 * Uniform spatial hash grid for broad-phase collision queries.
 *
 * Entities are inserted once per simulation tick and then queried with circles
 * (or, later, rectangles). The grid is rebuilt from scratch every tick: at the
 * entity counts ECHO targets (a few hundred) that is cheaper and far simpler to
 * keep deterministic than incremental inserts and removals.
 *
 * The grid is deliberately allocation-free on the hot path: storage is a flat
 * array of cells, entries live in parallel arrays, and `queryCircle` accepts a
 * reusable output buffer. Empty cells are pooled per grid instance.
 */
export class SpatialGrid {
  readonly cellSize: number;
  readonly cols: number;
  readonly rows: number;

  private readonly cells: number[][];
  /** Indices of cells that are non-empty, so `clear` stays O(occupied). */
  private readonly occupiedCells: number[] = [];

  // Entries in insertion order: id + bounding circle.
  private readonly ids: number[] = [];
  private readonly xs: number[] = [];
  private readonly ys: number[] = [];
  private readonly radii: number[] = [];
  private entryCount = 0;

  // Per-query stamps, used to drop duplicates when one entry spans several cells.
  private readonly seen: number[] = [];
  private queryStamp = 0;

  constructor(width: number, height: number, cellSize: number) {
    if (!(width > 0) || !(height > 0)) {
      throw new Error(`SpatialGrid needs positive bounds, got ${width}x${height}`);
    }

    if (!(cellSize > 0) || !Number.isFinite(cellSize)) {
      throw new Error(`SpatialGrid needs a positive cell size, got ${cellSize}`);
    }

    this.cellSize = cellSize;
    this.cols = Math.max(1, Math.ceil(width / cellSize));
    this.rows = Math.max(1, Math.ceil(height / cellSize));
    this.cells = Array.from({ length: this.cols * this.rows }, () => []);
  }

  /** Number of entries inserted since the last {@link clear}. */
  get count(): number {
    return this.entryCount;
  }

  /** Drop every entry, keeping the allocated cell arrays for the next tick. */
  clear(): void {
    for (const cell of this.occupiedCells) {
      this.cells[cell].length = 0;
    }

    this.occupiedCells.length = 0;
    this.ids.length = 0;
    this.xs.length = 0;
    this.ys.length = 0;
    this.radii.length = 0;
    this.entryCount = 0;
  }

  /**
   * Insert an entry identified by `id` with a bounding circle at `(x, y)`.
   * Returns the entry index used by {@link queryCircle}.
   *
   * Positions outside the grid bounds are clamped into the edge cells: such
   * entries are still found by distance filtering, which keeps the grid robust
   * against knockback pushing bodies out of the arena for a tick.
   */
  insert(id: number, x: number, y: number, radius = 0): number {
    const index = this.entryCount;

    this.ids[index] = id;
    this.xs[index] = x;
    this.ys[index] = y;
    this.radii[index] = radius;
    this.entryCount += 1;

    const minCol = this.clampCol(x - radius);
    const maxCol = this.clampCol(x + radius);
    const minRow = this.clampRow(y - radius);
    const maxRow = this.clampRow(y + radius);

    for (let row = minRow; row <= maxRow; row += 1) {
      const rowOffset = row * this.cols;

      for (let col = minCol; col <= maxCol; col += 1) {
        const cell = rowOffset + col;

        if (this.cells[cell].length === 0) {
          this.occupiedCells.push(cell);
        }

        this.cells[cell].push(index);
      }
    }

    return index;
  }

  /**
   * Collect ids of entries whose bounding circle overlaps the query circle.
   *
   * Results are written into `out` (cleared first) so renderer/debug code can
   * reuse one buffer. The array is also returned for convenience.
   */
  queryCircle(x: number, y: number, radius: number, out: number[] = []): number[] {
    out.length = 0;

    if (radius < 0) {
      return out;
    }

    const stamp = (this.queryStamp += 1);
    const minCol = this.clampCol(x - radius);
    const maxCol = this.clampCol(x + radius);
    const minRow = this.clampRow(y - radius);
    const maxRow = this.clampRow(y + radius);

    for (let row = minRow; row <= maxRow; row += 1) {
      const rowOffset = row * this.cols;

      for (let col = minCol; col <= maxCol; col += 1) {
        const cell = this.cells[rowOffset + col];

        for (const index of cell) {
          if (this.seen[index] === stamp) {
            continue;
          }

          this.seen[index] = stamp;

          const dx = this.xs[index] - x;
          const dy = this.ys[index] - y;
          const reach = radius + this.radii[index];

          if (dx * dx + dy * dy <= reach * reach) {
            out.push(this.ids[index]);
          }
        }
      }
    }

    return out;
  }

  private clampCol(value: number): number {
    return Math.min(this.cols - 1, Math.max(0, Math.floor(value / this.cellSize)));
  }

  private clampRow(value: number): number {
    return Math.min(this.rows - 1, Math.max(0, Math.floor(value / this.cellSize)));
  }
}

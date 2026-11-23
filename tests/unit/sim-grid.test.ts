import { describe, expect, it } from 'vitest';
import { SpatialGrid } from '../../src/sim/grid';

const CELL = 64;

function makeGrid(width = 256, height = 256): SpatialGrid {
  return new SpatialGrid(width, height, CELL);
}

describe('SpatialGrid', () => {
  it('rejects invalid bounds and cell sizes', () => {
    expect(() => new SpatialGrid(0, 10, CELL)).toThrow(/positive bounds/);
    expect(() => new SpatialGrid(10, -1, CELL)).toThrow(/positive bounds/);
    expect(() => new SpatialGrid(10, 10, 0)).toThrow(/cell size/);
    expect(() => new SpatialGrid(10, 10, Number.NaN)).toThrow(/cell size/);
  });

  it('rounds the arena up to whole cells', () => {
    const grid = new SpatialGrid(100, 70, CELL);

    expect(grid.cols).toBe(2);
    expect(grid.rows).toBe(2);
  });

  it('finds entries inside the query circle and skips those outside', () => {
    const grid = makeGrid();

    grid.insert(1, 100, 100, 5);
    grid.insert(2, 130, 100, 5);
    grid.insert(3, 200, 200, 5);

    expect(grid.queryCircle(100, 100, 0)).toEqual([1]);
    expect(grid.queryCircle(100, 100, 24)).toEqual([1]);
    expect(grid.queryCircle(100, 100, 25)).toEqual([1, 2]);
    expect(grid.queryCircle(100, 100, 100)).toEqual([1, 2]);
    expect(grid.queryCircle(100, 100, 200)).toEqual([1, 2, 3]);
  });

  it('accounts for both radii when testing overlap', () => {
    const grid = makeGrid();

    grid.insert(7, 100, 100, 10);

    // Distance 14 vs reach 15 -> overlap; distance 16.5 vs reach 15 -> no overlap.
    expect(grid.queryCircle(114, 100, 5)).toEqual([7]);
    expect(grid.queryCircle(116.5, 100, 5)).toEqual([]);
  });

  it('finds entries that sit on a cell boundary', () => {
    const grid = makeGrid();

    grid.insert(4, CELL, CELL, 0);

    expect(grid.queryCircle(CELL - 0.5, CELL, 0.5)).toEqual([4]);
    expect(grid.queryCircle(CELL + 0.5, CELL, 0.5)).toEqual([4]);
  });

  it('returns each entry once even when it spans several cells', () => {
    const grid = makeGrid();

    grid.insert(9, 128, 128, 100);

    expect(grid.queryCircle(128, 128, 0)).toEqual([9]);
    expect(grid.queryCircle(128, 128, 100)).toEqual([9]);
  });

  it('keeps entries outside the bounds queryable at the edge', () => {
    const grid = makeGrid();

    grid.insert(11, -10, -10, 0);

    expect(grid.queryCircle(-10, -10, 1)).toEqual([11]);
    expect(grid.queryCircle(0, 0, 12)).toEqual([]);
  });

  it('clears every entry and can be refilled', () => {
    const grid = makeGrid();

    grid.insert(1, 10, 10);
    grid.insert(2, 20, 20);
    expect(grid.count).toBe(2);

    grid.clear();

    expect(grid.count).toBe(0);
    expect(grid.queryCircle(10, 10, 100)).toEqual([]);

    grid.insert(3, 50, 50);
    expect(grid.queryCircle(50, 50, 1)).toEqual([3]);
  });

  it('fills and reuses a caller-provided output buffer', () => {
    const grid = makeGrid();
    const buffer = [999];

    grid.insert(5, 60, 60);

    const returned = grid.queryCircle(60, 60, 10, buffer);

    expect(returned).toBe(buffer);
    expect(buffer).toEqual([5]);

    expect(grid.queryCircle(200, 200, 1, buffer)).toEqual([]);
    expect(buffer).toEqual([]);
  });

  it('returns entries deterministically in insertion order within a cell', () => {
    const grid = makeGrid();

    grid.insert(30, 10, 10);
    grid.insert(10, 12, 12);
    grid.insert(20, 14, 14);

    expect(grid.queryCircle(12, 12, 10)).toEqual([30, 10, 20]);
  });

  it('returns nothing for a negative query radius', () => {
    const grid = makeGrid();

    grid.insert(1, 10, 10);

    expect(grid.queryCircle(10, 10, -1)).toEqual([]);
  });
});

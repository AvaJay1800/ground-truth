import { describe, expect, it } from 'vitest';
import { photoDate, photoPlacement } from '../src/estimator/aerial';
import type { Comparison } from '../src/estimator/compare';
import { classing, renderOverlay } from '../src/estimator/render';

describe('where an aerial photo sits on the grid', () => {
  it('covers the grid exactly when the photo and the grid share a footprint', () => {
    // Little Dry Creek: 960 by 720 m in UTM meters, compared on a 2 ft grid.
    const cell = 0.6096;
    const grid = { originX: 496900, originY: 4408420, cell, width: Math.round(960 / cell), height: Math.round(720 / cell) };
    const p = photoPlacement([496900, 4407700, 497860, 4408420], 1, grid);
    expect(p.col).toBeCloseTo(0, 9);
    expect(p.row).toBeCloseTo(0, 9);
    expect(p.cols).toBeCloseTo(960 / cell, 6);
    expect(p.rows).toBeCloseTo(720 / cell, 6);
  });

  it('starts off the grid when the photo is larger, and converts feet to the grid\'s meters', () => {
    // A photo 1,200 by 900 US survey ft, over a grid that starts 300 ft east and 200 ft south of its corner.
    const usft = 1200 / 3937;
    const grid = { originX: (3224984 + 300) * usft, originY: (1626659 - 200) * usft, cell: 2 * usft, width: 250, height: 150 };
    const p = photoPlacement([3224984, 1625759, 3226184, 1626659], usft, grid);
    expect(p.col).toBeCloseTo(-150, 6);   // 300 ft west of the grid, in 2 ft cells
    expect(p.row).toBeCloseTo(-100, 6);   // 200 ft north of it
    expect(p.cols).toBeCloseTo(600, 6);
    expect(p.rows).toBeCloseTo(450, 6);
  });

  it('puts a known point of the photo on the cell with the same coordinates', () => {
    const grid = { originX: 1000, originY: 5000, cell: 0.5, width: 400, height: 400 };
    const bounds: [number, number, number, number] = [900, 4700, 1300, 5100];
    const p = photoPlacement(bounds, 1, grid);
    // The point east 1050, north 4950 is 150/400 across the photo and 150/400 down it.
    const col = p.col + (150 / 400) * p.cols, row = p.row + (150 / 400) * p.rows;
    expect(grid.originX + col * grid.cell).toBeCloseTo(1050, 9);
    expect(grid.originY - row * grid.cell).toBeCloseTo(4950, 9);
  });
});

describe('how a photo date is written', () => {
  it('writes the day in full and the month alone for a short label', () => {
    expect(photoDate('2013-07-16')).toBe('July 16, 2013');
    expect(photoDate('2021-08-13', true)).toBe('August 2021');
  });
  it('leaves anything that is not a date as it came', () => {
    expect(photoDate('unknown')).toBe('unknown');
  });
});

describe('cut and fill drawn over a photo', () => {
  const W = 6, H = 1;
  // One row: outside the design, cut 4, cut 0.2, on grade, fill 0.2, fill 4 (meters).
  const diff = new Float32Array([NaN, -4, -0.2, 0.01, 0.2, 4]);
  const existing = new Float32Array(W).fill(100), design = new Float32Array(W).fill(100);
  const c = { grid: { width: W, height: H, cell: 1, originX: 0, originY: 0 }, existing, design, diff, result: { max_cut_m: 4, max_fill_m: 4 }, raise_m: 0, cellLimited: false } as unknown as Comparison;
  const px = renderOverlay(c, classing(c, 'metric', 0.05));
  const at = (i: number) => Array.from(px.slice(i * 4, i * 4 + 4));

  it('leaves the photo clear outside the graded area and where the ground is on grade', () => {
    expect(at(0)[3]).toBe(0);
    expect(at(3)[3]).toBe(0);
  });
  it('colors cut blue and fill orange, fully opaque before the sheet fades it', () => {
    for (const i of [1, 2]) { const [r, , b, a] = at(i); expect(a).toBe(255); expect(b).toBeGreaterThan(r); }
    for (const i of [4, 5]) { const [r, , b, a] = at(i); expect(a).toBe(255); expect(r).toBeGreaterThan(b); }
  });
  it('draws deeper cut and deeper fill darker', () => {
    const sum = (i: number) => at(i)[0] + at(i)[1] + at(i)[2];
    expect(sum(1)).toBeLessThan(sum(2));
    expect(sum(5)).toBeLessThan(sum(4));
  });
});

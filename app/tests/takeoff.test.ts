import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { balance } from '../src/math/haul';
import { lengthNumber } from '../src/math/units';
import { compare } from '../src/estimator/compare';
import { cutFill } from '../src/estimator/cutfill';
import { loadSurface } from '../src/estimator/load';
import { planMoves, transport } from '../src/estimator/movement';
import { autoSquare, comparedExtent, depthBands, rowLabel, squareChoices, takeoff, MAX_SQUARES } from '../src/estimator/takeoff';

/** A small repeatable random source, so failures can be reproduced. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/** A difference grid with a hole of missing data, cut on the west side and fill on the east. */
function wedge(width: number, height: number) {
  const existing = new Float32Array(width * height), design = new Float32Array(width * height);
  const rand = rng(7);
  for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) {
    const i = r * width + c;
    existing[i] = 100 + rand() * 0.4;
    design[i] = 100 + (c - width / 2) * 0.05 + rand() * 0.4;
    if (r < 3 || (c > 30 && c < 34 && r > 20)) design[i] = NaN;
  }
  return { existing, design };
}

describe('lengths as bare numbers', () => {
  it('groups thousands and drops trailing zeros', () => {
    expect(lengthNumber(381, 'us')).toBe('1,250');
    expect(lengthNumber(60.96, 'us', 1)).toBe('200');
    expect(lengthNumber(0.084, 'us', 2)).toBe('0.28');
    expect(lengthNumber(1234.5, 'metric', 1)).toBe('1,234.5');
  });
});

describe('square labels', () => {
  it('runs A to Z, then AA', () => {
    expect(rowLabel(0)).toBe('A'); expect(rowLabel(25)).toBe('Z'); expect(rowLabel(26)).toBe('AA'); expect(rowLabel(27)).toBe('AB'); expect(rowLabel(52)).toBe('BA');
  });
});

describe('the takeoff grid', () => {
  const W = 73, H = 41, cell = 0.5, tol = 0.05;
  const { existing, design } = wedge(W, H);
  const { result, diff } = cutFill(existing, design, { cellArea_m2: cell * cell, tolerance_m: tol });
  const t = takeoff(diff, W, H, cell, tol, 5)!;

  it('starts at the first compared cell and covers the compared area', () => {
    const ext = comparedExtent(diff, W, H)!;
    expect(ext).toEqual({ c0: 0, r0: 3, c1: W, r1: H });
    expect(t.per).toBe(10); expect(t.size_m).toBe(5);
    expect(t.cols).toBe(Math.ceil(W / 10)); expect(t.rows).toBe(Math.ceil((H - 3) / 10));
    expect(t.squares.length).toBe(t.rows * t.cols);
    expect(t.squares[0].label).toBe('A1'); expect(t.squares[t.cols + 2].label).toBe('B3');
  });

  it('adds up to the totals, square by square', () => {
    const sum = (f: (q: typeof t.squares[number]) => number) => t.squares.reduce((a, q) => a + f(q), 0);
    expect(sum((q) => q.cut_m3)).toBeCloseTo(result.cut_m3, 6);
    expect(sum((q) => q.fill_m3)).toBeCloseTo(result.fill_m3, 6);
    expect(sum((q) => q.cutArea_m2)).toBeCloseTo(result.cut_area_m2, 6);
    expect(sum((q) => q.fillArea_m2)).toBeCloseTo(result.fill_area_m2, 6);
    expect(sum((q) => q.cells)).toBe(result.cells);
    expect(t.cut_m3).toBeCloseTo(result.cut_m3, 6);
  });

  it('puts the center of the cut inside its own square', () => {
    for (const q of t.squares) {
      if (q.cut_m3 > 0) { expect(q.cutC).toBeGreaterThanOrEqual(q.c0); expect(q.cutC).toBeLessThanOrEqual(q.c1); expect(q.cutR).toBeGreaterThanOrEqual(q.r0); expect(q.cutR).toBeLessThanOrEqual(q.r1); }
      else expect(Number.isNaN(q.cutC)).toBe(true);
    }
  });

  it('gives one level square the volume of a box', () => {
    // 20 by 20 cells of 1 m, all cut 2 m: one 20 m square holds 800 m³, centered.
    const d = new Float32Array(400).fill(-2);
    const one = takeoff(d, 20, 20, 1, 0, 20)!;
    expect(one.squares.length).toBe(1);
    expect(one.squares[0].cut_m3).toBeCloseTo(800, 9);
    expect(one.squares[0].cutC).toBeCloseTo(10, 9); expect(one.squares[0].cutR).toBeCloseTo(10, 9);
    expect(takeoff(new Float32Array(4).fill(NaN), 2, 2, 1, 0, 1)).toBeNull();
  });

  it('splits by depth without losing anything', () => {
    const bands = depthBands(diff, cell * cell, tol, 0.5);
    expect(bands.length).toBe(8);
    const cut = bands.filter((b) => b.kind === 'cut'), fill = bands.filter((b) => b.kind === 'fill');
    expect(cut.reduce((a, b) => a + b.volume_m3, 0)).toBeCloseTo(result.cut_m3, 6);
    expect(fill.reduce((a, b) => a + b.volume_m3, 0)).toBeCloseTo(result.fill_m3, 6);
    expect(cut.reduce((a, b) => a + b.area_m2, 0)).toBeCloseTo(result.cut_area_m2, 6);
    expect(cut[0].to_m).toBeNull(); expect(cut[3].from_m).toBe(tol); expect(fill[0].from_m).toBe(tol); expect(fill[1].from_m).toBe(0.5);
  });

  it('picks a round square size and never too many squares', () => {
    expect(autoSquare(830, 590, 0.6096, 'us') / 0.3048).toBeCloseTo(200, 6);
    expect(autoSquare(140, 90, 0.3048, 'us') / 0.3048).toBeCloseTo(50, 6);
    expect(autoSquare(830, 590, 1, 'metric')).toBe(100);
    for (const s of squareChoices(3000, 2000, 1, 'metric')) expect(Math.ceil(3000 / s) * Math.ceil(2000 / s)).toBeLessThanOrEqual(MAX_SQUARES);
    // Never smaller than the grid cell.
    expect(Math.min(...squareChoices(100, 100, 12, 'metric'))).toBeGreaterThanOrEqual(12);
  });
});

describe('least-haul transport', () => {
  const total = (flow: Float64Array, n: number, m: number, cost: (i: number, j: number) => number) => {
    let s = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) s += flow[i * m + j] * cost(i, j);
    return s;
  };

  it('does not fall for the nearest pair', () => {
    // Sources at 0 and 10, sinks at 9 and 20, ten units each. Sending 10 to 9 first costs 210; the best plan costs 190.
    const xs = [0, 10], xd = [9, 20];
    const cost = (i: number, j: number) => Math.abs(xs[i] - xd[j]);
    const f = transport([10, 10], [10, 10], cost);
    expect(total(f, 2, 2, cost)).toBeCloseTo(190, 9);
  });

  it('ships everything and nothing extra', () => {
    const rand = rng(11);
    const n = 9, m = 7;
    const supply = Array.from({ length: n }, () => 1 + rand() * 50);
    const sum = supply.reduce((a, b) => a + b, 0);
    const w = Array.from({ length: m }, () => 0.2 + rand());
    const ws = w.reduce((a, b) => a + b, 0);
    const demand = w.map((x) => (x / ws) * sum);
    const ps = supply.map(() => [rand() * 100, rand() * 100]), pd = demand.map(() => [rand() * 100, rand() * 100]);
    const cost = (i: number, j: number) => Math.hypot(ps[i][0] - pd[j][0], ps[i][1] - pd[j][1]);
    const f = transport(supply, demand, cost);
    for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < m; j++) { expect(f[i * m + j]).toBeGreaterThanOrEqual(0); s += f[i * m + j]; } expect(s).toBeCloseTo(supply[i], 6); }
    for (let j = 0; j < m; j++) { let s = 0; for (let i = 0; i < n; i++) s += f[i * m + j]; expect(s).toBeCloseTo(demand[j], 6); }
  });

  it('matches brute force on one-to-one problems', () => {
    // With one unit at every source and sink the best plan is a pairing, and 6 by 6 has only 720 of them.
    const rand = rng(3);
    for (let trial = 0; trial < 25; trial++) {
      const n = 6;
      const ps = Array.from({ length: n }, () => [rand() * 100, rand() * 100]), pd = Array.from({ length: n }, () => [rand() * 100, rand() * 100]);
      const cost = (i: number, j: number) => Math.hypot(ps[i][0] - pd[j][0], ps[i][1] - pd[j][1]);
      let best = Infinity;
      const permute = (used: number, i: number, acc: number) => {
        if (acc >= best) return;
        if (i === n) { best = acc; return; }
        for (let j = 0; j < n; j++) if (!(used & (1 << j))) permute(used | (1 << j), i + 1, acc + cost(i, j));
      };
      permute(0, 0, 0);
      const f = transport(new Array(n).fill(1), new Array(n).fill(1), cost);
      expect(total(f, n, n, cost)).toBeCloseTo(best, 6);
    }
  });

  it('leaves no pair of moves that would be shorter swapped', () => {
    const rand = rng(29);
    const n = 14, m = 12;
    const supply = Array.from({ length: n }, () => 5 + rand() * 80);
    const sum = supply.reduce((a, b) => a + b, 0);
    const demand = Array.from({ length: m }, () => sum / m);
    const ps = supply.map(() => [rand() * 500, rand() * 300]), pd = demand.map(() => [rand() * 500, rand() * 300]);
    const cost = (i: number, j: number) => Math.hypot(ps[i][0] - pd[j][0], ps[i][1] - pd[j][1]);
    const f = transport(supply, demand, cost);
    const used: Array<[number, number]> = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (f[i * m + j] > 1e-7) used.push([i, j]);
    for (const [i, j] of used) for (const [k, l] of used) expect(cost(i, j) + cost(k, l)).toBeLessThanOrEqual(cost(i, l) + cost(k, j) + 1e-7);
  });
});

describe('the earth-movement plan', () => {
  /** Three 10 m squares in a row on a 1 m grid: depth given per square (negative is cut). */
  const row3 = (depths: number[]) => {
    const W = 30, H = 10, d = new Float32Array(W * H);
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) d[r * W + c] = depths[Math.floor(c / 10)];
    return takeoff(d, W, H, 1, 0, 10)!;
  };

  it('balances the same way as the one-line balance', () => {
    for (const depths of [[-2, 1, -1], [-1, 3, 0.5], [-1, 0.9, 0]]) {
      for (const shrink of [1, 0.9]) {
        const t = row3(depths), p = planMoves(t, 1, shrink);
        const b = balance(t.cut_m3, t.fill_m3, shrink);
        expect(p.reuse_bank_m3).toBeCloseTo(b.reuse_bank_m3, 6);
        expect(p.out_bank_m3).toBeCloseTo(b.surplus_bank_m3, 6);
        expect(p.in_bank_m3).toBeCloseTo(b.borrow_bank_m3, 6);
        // Every square's cut goes somewhere, and every square's fill comes from somewhere.
        t.squares.forEach((q, i) => {
          const left = p.moves.filter((m) => m.from === i).reduce((a, m) => a + m.bank_m3, 0);
          const arrived = p.moves.filter((m) => m.to === i).reduce((a, m) => a + m.bank_m3, 0);
          expect(left).toBeCloseTo(q.cut_m3, 6);
          expect(arrived * shrink).toBeCloseTo(q.fill_m3, 6);
        });
      }
    }
  });

  it('measures the haul between the centers of cut and fill', () => {
    // Cut 1 m over square A1, fill 1 m over square A3, nothing between: 100 m³ moves 20 m.
    const p = planMoves(row3([-1, 0, 1]), 1, 1);
    const site = p.moves.filter((m) => m.kind === 'site');
    expect(site.length).toBe(1);
    expect(site[0].bank_m3).toBeCloseTo(100, 6); expect(site[0].dist_m).toBeCloseTo(20, 6);
    expect(p.avgHaul_m).toBeCloseTo(20, 6); expect(p.maxHaul_m).toBeCloseTo(20, 6); expect(p.haul_m3m).toBeCloseTo(2000, 6);
    expect(p.out_bank_m3).toBe(0); expect(p.in_bank_m3).toBe(0);
  });

  it('sends the surplus out from whichever side the gate is on', () => {
    // Cut on both ends, fill in the middle that only needs one of them.
    const t = row3([-1, 1, -1]);
    const west = planMoves(t, 1, 1, { c: 0, r: 5 }), east = planMoves(t, 1, 1, { c: 30, r: 5 });
    const out = (p: typeof west) => p.moves.find((m) => m.kind === 'out')!;
    expect(out(west).from).toBe(0); expect(out(east).from).toBe(2);
    expect(out(west).dist_m).toBeCloseTo(5, 6);
    // Without a gate the surplus still leaves, but no distance is claimed for it.
    const none = planMoves(t, 1, 1);
    expect(none.out_bank_m3).toBeCloseTo(100, 6);
    expect(Number.isNaN(out(none).dist_m)).toBe(true);
  });

  it('counts cut and fill inside one square as moved within it', () => {
    const W = 10, H = 10, d = new Float32Array(W * H);
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) d[r * W + c] = c < 5 ? -1 : 1;
    const p = planMoves(takeoff(d, W, H, 1, 0, 10)!, 1, 1);
    expect(p.moves.length).toBe(1);
    expect(p.moves[0].kind).toBe('within'); expect(p.moves[0].bank_m3).toBeCloseTo(50, 6); expect(p.moves[0].dist_m).toBeCloseTo(5, 6);
  });
});

describe('the Westminster example, as a takeoff and a haul plan', () => {
  const dir = resolve(import.meta.dirname, '..', 'public', 'samples');
  const buf = (name: string) => { const b = readFileSync(resolve(dir, name)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
  it('adds up to the estimate and to the balance', async () => {
    const existing = await loadSurface('westminster-2013-existing.tif', buf('westminster-2013-existing.tif'));
    const asbuilt = await loadSurface('westminster-2020-asbuilt.tif', buf('westminster-2020-asbuilt.tif'));
    const tol = 0.084;
    const c = compare(existing, asbuilt, { cell_m: null, strip_m: 0, subgrade_m: 0, tolerance_m: tol, accuracy_m: tol }, true);
    const ext = comparedExtent(c.diff, c.grid.width, c.grid.height)!;
    const size = autoSquare((ext.c1 - ext.c0) * c.grid.cell, (ext.r1 - ext.r0) * c.grid.cell, c.grid.cell, 'us');
    const t = takeoff(c.diff, c.grid.width, c.grid.height, c.grid.cell, tol, size)!;
    expect(t.cut_m3 / c.result.cut_m3).toBeCloseTo(1, 9);
    expect(t.fill_m3 / c.result.fill_m3).toBeCloseTo(1, 9);
    const shrink = 0.9;
    const p = planMoves(t, c.grid.cell, shrink);
    const b = balance(c.result.cut_m3, c.result.fill_m3, shrink);
    expect(p.reuse_bank_m3 / b.reuse_bank_m3).toBeCloseTo(1, 6);
    expect(p.out_bank_m3 / b.surplus_bank_m3).toBeCloseTo(1, 6);
    expect(p.in_bank_m3).toBe(0);
    expect(p.maxHaul_m).toBeLessThan(Math.hypot(c.grid.width, c.grid.height) * c.grid.cell);
    // Marking a gate routes the surplus to it without changing how the site is balanced.
    const gated = planMoves(t, c.grid.cell, shrink, { c: c.grid.width - 100, r: c.grid.height - 100 });
    expect(gated.reuse_bank_m3 / p.reuse_bank_m3).toBeCloseTo(1, 9);
    expect(gated.haul_m3m / p.haul_m3m).toBeCloseTo(1, 3);
    expect(gated.moves.filter((m) => m.kind === 'out').every((m) => m.dist_m > 0)).toBe(true);
  });
});

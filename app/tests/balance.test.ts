import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compare } from '../src/estimator/compare';
import { balanceShift, cutFill, quantitiesAt } from '../src/estimator/cutfill';
import { loadSurface } from '../src/estimator/load';
import { balance } from '../src/math/haul';

/** A slope from -1 m to +1 m against a level design at zero: design minus existing, at cell centers. */
function ramp(n = 4000): Float32Array {
  const d = new Float32Array(n);
  for (let i = 0; i < n; i++) d[i] = -(-1 + (2 * (i + 0.5)) / n);
  return d;
}

describe('balancing the site', () => {
  it('leaves a design alone that already balances', () => {
    expect(balanceShift(ramp(), 0, 1)).toBeCloseTo(0, 4);
  });

  it('matches the closed form on a ramp with shrink', () => {
    // Cut is (1 - s)^2 / 2 and fill is (1 + s)^2 / 2 per unit width, so
    // shrink (1 - s)^2 = (1 + s)^2 and s = (sqrt(k) - 1) / (sqrt(k) + 1).
    for (const k of [0.9, 0.8, 0.72]) {
      const want = (Math.sqrt(k) - 1) / (Math.sqrt(k) + 1);
      expect(balanceShift(ramp(), 0, k)).toBeCloseTo(want, 4);
    }
  });

  it('lowers the design when the site is short of cut, and raises it when there is too much', () => {
    const short = ramp().map((d) => d + 0.3), long = ramp().map((d) => d - 0.3);
    expect(balanceShift(short, 0, 1)).toBeCloseTo(-0.3, 4);
    expect(balanceShift(long, 0, 1)).toBeCloseTo(0.3, 4);
  });

  it('finds a balance even when the design is all cut or all fill', () => {
    const allCut = new Float32Array(100).fill(-2), allFill = new Float32Array(100).fill(1.5);
    // A level difference can only balance at zero difference: everything on grade.
    expect(balanceShift(allCut, 0, 0.9)).toBeCloseTo(2, 4);
    expect(balanceShift(allFill, 0, 0.9)).toBeCloseTo(-1.5, 4);
  });

  it('ignores empty cells and says so when there is nothing to compare', () => {
    const d = ramp(); const holes = new Float32Array(d.length * 2).fill(NaN); holes.set(d, 7);
    expect(balanceShift(holes, 0, 0.9)).toBeCloseTo(balanceShift(d, 0, 0.9)!, 6);
    expect(balanceShift(new Float32Array(10).fill(NaN), 0, 0.9)).toBeNull();
    expect(balanceShift(new Float32Array(10), 0, 0.9)).toBe(0);
  });

  it('leaves nothing to haul once the shift is applied', () => {
    const d = ramp().map((x, i) => x * (1 + 0.4 * Math.sin(i / 37)) + 0.2);
    for (const tol of [0, 0.05]) {
      const s = balanceShift(d, tol, 0.85)!;
      const q = quantitiesAt(d, 1, tol, s);
      const b = balance(q.cut_m3, q.fill_m3, 0.85);
      // With a tolerance the quantities step as cells cross it, so allow a few cells of slack.
      expect(b.surplus_bank_m3 + b.borrow_bank_m3).toBeLessThan(tol === 0 ? 0.01 : 0.5);
      expect(q.cut_m3).toBeGreaterThan(100);
    }
  });

  it('agrees with cut and fill measured on a design that was really moved', () => {
    const existing = new Float32Array(900), design = new Float32Array(900);
    for (let i = 0; i < 900; i++) { existing[i] = 100 + Math.sin(i / 11) * 2 + (i % 30) * 0.1; design[i] = 101.5; }
    const base = cutFill(existing, design, { cellArea_m2: 4, strip_m: 0.15, subgrade_m: 0.2, tolerance_m: 0.03 });
    const s = balanceShift(base.diff, 0.03, 0.9)!;
    const moved = cutFill(existing, design.map((z) => z + s), { cellArea_m2: 4, strip_m: 0.15, subgrade_m: 0.2, tolerance_m: 0.03 });
    const q = quantitiesAt(base.diff, 4, 0.03, s);
    expect(moved.result.cut_m3).toBeCloseTo(q.cut_m3, 1);
    expect(moved.result.fill_m3).toBeCloseTo(q.fill_m3, 1);
    expect(Math.abs(moved.result.cut_m3 * 0.9 - moved.result.fill_m3)).toBeLessThan(0.02 * moved.result.fill_m3);
  });
});

describe('balancing the practice site', () => {
  const dir = resolve(import.meta.dirname, '..', 'public', 'samples');
  const buf = (name: string) => { const b = readFileSync(resolve(dir, name)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
  it('lowers the pad until the import is gone', async () => {
    const e = { ...(await loadSurface('sample-existing-ground.tif', buf('sample-existing-ground.tif'), { fallbackUnit: 'usft' })), hUnit: 'usft' as const, vUnit: 'usft' as const };
    const d = await loadSurface('sample-design-grade.xml', buf('sample-design-grade.xml'), { fallbackUnit: 'usft' });
    const s = { cell_m: null, strip_m: 0, subgrade_m: 0, tolerance_m: 0, accuracy_m: 0.03 };
    const drawn = compare(e, d, s, true);
    const before = balance(drawn.result.cut_m3, drawn.result.fill_m3, 0.9);
    expect(before.borrow_bank_m3).toBeGreaterThan(1500);
    const shift = balanceShift(drawn.diff, 0, 0.9)!;
    expect(shift).toBeLessThan(0);
    const moved = compare(e, d, { ...s, raise_m: shift }, true);
    const after = balance(moved.result.cut_m3, moved.result.fill_m3, 0.9);
    // Within a cubic meter either way on a site that needed about 1,800 m3 brought in.
    expect(after.borrow_bank_m3 + after.surplus_bank_m3).toBeLessThan(1);
    // The design surface the app shows is the moved one.
    const i = moved.design.findIndex((z) => z === z);
    expect(moved.design[i] - drawn.design[i]).toBeCloseTo(shift, 3);
  });
});

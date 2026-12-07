import { describe, expect, it } from 'vitest';
import type { Comparison } from '../src/estimator/compare';
import { classing, renderLayer } from '../src/estimator/render';

const W = 14, H = 12;
const inPad = (c: number, r: number) => c >= 4 && c <= 9 && r >= 3 && r <= 8;

/** A slope with a level pad cut and filled into the middle of it. Without the pad, there is no design at all. */
function site(withPad: boolean): Comparison {
  const n = W * H;
  const existing = new Float32Array(n), design = new Float32Array(n).fill(NaN), diff = new Float32Array(n).fill(NaN);
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const i = r * W + c;
    existing[i] = 100 + c * 0.6 + r * 0.25;
    if (withPad && inPad(c, r)) { design[i] = 104; diff[i] = design[i] - existing[i]; }
  }
  return { grid: { width: W, height: H, cell: 1, originX: 0, originY: 0 }, existing, design, diff, result: { max_cut_m: 3, max_fill_m: 3 }, raise_m: 0, cellLimited: false } as unknown as Comparison;
}
const pixel = (px: Uint8ClampedArray, c: number, r: number) => Array.from(px.slice((r * W + c) * 4, (r * W + c) * 4 + 4));

describe('before and after', () => {
  const c = site(true), cl = classing(c, 'us', 0);
  const before = renderLayer(c, cl, 'before'), after = renderLayer(c, cl, 'after');

  it('draws the before side from existing ground alone', () => {
    const bare = site(false);
    expect(Array.from(before)).toEqual(Array.from(renderLayer(bare, cl, 'before')));
  });

  it('changes nothing outside the graded area', () => {
    for (let r = 0; r < H; r++) for (let col = 0; col < W; col++) {
      // A cell beside the pad is shaded from its neighbors, so leave a one-cell margin around it.
      if (inPad(col, r) || inPad(col - 1, r) || inPad(col + 1, r) || inPad(col, r - 1) || inPad(col, r + 1)) continue;
      expect(pixel(after, col, r)).toEqual(pixel(before, col, r));
    }
  });

  it('shows the design inside the graded area', () => {
    let changed = 0;
    for (let r = 4; r <= 7; r++) for (let col = 5; col <= 8; col++) if (pixel(after, col, r).join() !== pixel(before, col, r).join()) changed++;
    expect(changed).toBeGreaterThan(8);
  });

  it('paints every cell that has ground on both sides', () => {
    for (let i = 3; i < before.length; i += 4) { expect(before[i]).toBe(255); expect(after[i]).toBe(255); }
  });
});

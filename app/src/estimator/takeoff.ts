// The takeoff grid: the site cut into squares, with the cut and fill in each one.
//
// This is the old grid method turned around. The volumes are already known cell by
// cell; the squares are how a person checks them, and where earth movement is planned.
// Every counted cell lands in exactly one square, so the squares add up to the totals.
import type { UnitSystem } from '../math/units';

export interface Square {
  row: number;
  col: number;
  /** Row letter and column number, "C4". Rows run north to south, columns west to east. */
  label: string;
  /** Bounds in grid cells; c1 and r1 are one past the last cell. */
  c0: number; r0: number; c1: number; r1: number;
  /** Cells where both surfaces exist. */
  cells: number;
  cut_m3: number;
  fill_m3: number;
  cutArea_m2: number;
  fillArea_m2: number;
  /** Volume-weighted center of the cut and of the fill, in grid cells. NaN when there is none. */
  cutC: number; cutR: number; fillC: number; fillR: number;
}

export interface Takeoff {
  /** Grid cells along one side of a square. */
  per: number;
  /** Side of a square, meters. */
  size_m: number;
  /** Upper-left corner of square A1, in grid cells. */
  c0: number; r0: number;
  rows: number;
  cols: number;
  /** Row-major, rows * cols long, empty squares included. */
  squares: Square[];
  cut_m3: number;
  fill_m3: number;
}

/** A, B ... Z, AA, AB ... */
export function rowLabel(i: number): string {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

const FT = 0.3048;
export const SQUARE_CHOICES_FT = [25, 50, 100, 200, 500, 1000];
export const SQUARE_CHOICES_M = [10, 20, 50, 100, 200, 500];
/** More squares than this is unreadable as a sheet and slow to plan moves across. */
export const MAX_SQUARES = 900;

/** Rows and columns of the compared area, in grid cells: where both surfaces exist. */
export function comparedExtent(diff: Float32Array, width: number, height: number): { c0: number; r0: number; c1: number; r1: number } | null {
  let c0 = width, r0 = height, c1 = -1, r1 = -1;
  for (let r = 0; r < height; r++) {
    const o = r * width;
    for (let c = 0; c < width; c++) {
      if (diff[o + c] !== diff[o + c]) continue;
      if (c < c0) c0 = c;
      if (c > c1) c1 = c;
      if (r < r0) r0 = r;
      r1 = r;
    }
  }
  return c1 < 0 ? null : { c0, r0, c1: c1 + 1, r1: r1 + 1 };
}

/** Square sizes that keep the sheet under MAX_SQUARES, in meters, smallest first. */
export function squareChoices(extentW_m: number, extentH_m: number, cell_m: number, system: UnitSystem): number[] {
  const all = system === 'us' ? SQUARE_CHOICES_FT.map((f) => f * FT) : SQUARE_CHOICES_M;
  const ok = all.filter((s) => s >= cell_m * 0.999 && Math.ceil(extentW_m / s) * Math.ceil(extentH_m / s) <= MAX_SQUARES);
  return ok.length ? ok : [all[all.length - 1]];
}

/** A round square size that puts about ten squares along the longer side. */
export function autoSquare(extentW_m: number, extentH_m: number, cell_m: number, system: UnitSystem): number {
  const target = Math.max(extentW_m, extentH_m) / 10;
  const choices = squareChoices(extentW_m, extentH_m, cell_m, system);
  let best = choices[0];
  for (const s of choices) if (Math.abs(Math.log(s / target)) < Math.abs(Math.log(best / target))) best = s;
  return best;
}

/**
 * Sum the difference grid into squares. Uses the same rule as the totals: a cell counts as
 * cut below -tolerance, as fill above +tolerance, and as on grade in between.
 */
export function takeoff(diff: Float32Array, width: number, height: number, cell_m: number, tolerance_m: number, size_m: number): Takeoff | null {
  const ext = comparedExtent(diff, width, height);
  if (!ext) return null;
  const per = Math.max(1, Math.round(size_m / cell_m));
  const cols = Math.ceil((ext.c1 - ext.c0) / per), rows = Math.ceil((ext.r1 - ext.r0) / per);
  const a = cell_m * cell_m;
  const squares: Square[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      squares.push({
        row: r, col: c, label: `${rowLabel(r)}${c + 1}`,
        c0: ext.c0 + c * per, r0: ext.r0 + r * per, c1: Math.min(ext.c1, ext.c0 + (c + 1) * per), r1: Math.min(ext.r1, ext.r0 + (r + 1) * per),
        cells: 0, cut_m3: 0, fill_m3: 0, cutArea_m2: 0, fillArea_m2: 0, cutC: 0, cutR: 0, fillC: 0, fillR: 0,
      });
    }
  }
  for (let r = ext.r0; r < ext.r1; r++) {
    const o = r * width, sr = Math.floor((r - ext.r0) / per) * cols;
    for (let c = ext.c0; c < ext.c1; c++) {
      const dz = diff[o + c];
      if (dz !== dz) continue;
      const q = squares[sr + Math.floor((c - ext.c0) / per)];
      q.cells++;
      if (dz < -tolerance_m) { q.cut_m3 -= dz; q.cutArea_m2++; q.cutC -= dz * (c + 0.5); q.cutR -= dz * (r + 0.5); }
      else if (dz > tolerance_m) { q.fill_m3 += dz; q.fillArea_m2++; q.fillC += dz * (c + 0.5); q.fillR += dz * (r + 0.5); }
    }
  }
  let cut = 0, fill = 0;
  for (const q of squares) {
    // Centers were accumulated as depth-weighted sums; finish them before depths become volumes.
    q.cutC = q.cut_m3 > 0 ? q.cutC / q.cut_m3 : NaN; q.cutR = q.cut_m3 > 0 ? q.cutR / q.cut_m3 : NaN;
    q.fillC = q.fill_m3 > 0 ? q.fillC / q.fill_m3 : NaN; q.fillR = q.fill_m3 > 0 ? q.fillR / q.fill_m3 : NaN;
    q.cut_m3 *= a; q.fill_m3 *= a; q.cutArea_m2 *= a; q.fillArea_m2 *= a;
    cut += q.cut_m3; fill += q.fill_m3;
  }
  return { per, size_m: per * cell_m, c0: ext.c0, r0: ext.r0, rows, cols, squares, cut_m3: cut, fill_m3: fill };
}

export interface Band {
  kind: 'cut' | 'fill';
  /** Depth range, meters. `to_m` is null for the open-ended deepest band. */
  from_m: number;
  to_m: number | null;
  area_m2: number;
  volume_m3: number;
}

/** Cut and fill split by depth, deepest cut first, in the same bands the map is colored by. */
export function depthBands(diff: Float32Array, cellArea_m2: number, tolerance_m: number, step_m: number, bands = 4): Band[] {
  const cutA = new Float64Array(bands), cutV = new Float64Array(bands), fillA = new Float64Array(bands), fillV = new Float64Array(bands);
  for (let i = 0; i < diff.length; i++) {
    const dz = diff[i];
    if (dz !== dz) continue;
    const d = Math.abs(dz);
    if (d <= tolerance_m) continue;
    const k = Math.min(bands - 1, Math.floor(d / step_m));
    if (dz < 0) { cutA[k]++; cutV[k] += d; } else { fillA[k]++; fillV[k] += d; }
  }
  const out: Band[] = [];
  const band = (kind: 'cut' | 'fill', k: number, A: Float64Array, V: Float64Array): Band => ({
    kind, from_m: k === 0 ? tolerance_m : k * step_m, to_m: k === bands - 1 ? null : (k + 1) * step_m, area_m2: A[k] * cellArea_m2, volume_m3: V[k] * cellArea_m2,
  });
  for (let k = bands - 1; k >= 0; k--) out.push(band('cut', k, cutA, cutV));
  for (let k = 0; k < bands; k++) out.push(band('fill', k, fillA, fillV));
  return out;
}

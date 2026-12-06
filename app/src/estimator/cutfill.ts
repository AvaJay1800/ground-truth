// Cut and fill between an existing surface and a design surface on one grid.
//
// Convention, the same as the rest of Ground Truth: difference = design minus
// existing. Negative means the design is lower, so earth is CUT. Positive means
// the design is higher, so earth is FILLED. Volumes are bank measure.

export interface CutFillOptions {
  /** Area of one grid cell, square meters. */
  cellArea_m2: number;
  /** Topsoil stripped over the whole graded area before cut and fill are measured, meters. */
  strip_m?: number;
  /** Thickness of pavement or slab below finished grade. The earthwork target is this far below the design, meters. */
  subgrade_m?: number;
  /** Differences smaller than this are treated as on grade, meters. */
  tolerance_m?: number;
  /** Vertical accuracy of the surfaces, used for the plus-or-minus range, meters. */
  accuracy_m?: number;
}

export interface CutFillResult {
  cut_m3: number;
  fill_m3: number;
  /** fill minus cut. Negative means surplus to export, positive means material to import. */
  net_m3: number;
  cut_area_m2: number;
  fill_area_m2: number;
  /** Area where both surfaces exist. */
  area_m2: number;
  strip_m3: number;
  max_cut_m: number;
  max_fill_m: number;
  cut_pm_m3: number;
  fill_pm_m3: number;
  net_pm_m3: number;
  cells: number;
}

/**
 * Returns totals and the difference grid (design target minus stripped existing), NaN where
 * either surface is missing.
 */
export function cutFill(existing: Float32Array, design: Float32Array, o: CutFillOptions): { result: CutFillResult; diff: Float32Array } {
  const n = existing.length;
  const diff = new Float32Array(n);
  const strip = o.strip_m ?? 0, sub = o.subgrade_m ?? 0, tol = o.tolerance_m ?? 0, acc = o.accuracy_m ?? 0;
  let cut = 0, fill = 0, cutCells = 0, fillCells = 0, cells = 0, maxCut = 0, maxFill = 0;
  for (let i = 0; i < n; i++) {
    const e = existing[i], d = design[i];
    if (e !== e || d !== d) { diff[i] = NaN; continue; }
    const dz = (d - sub) - (e - strip);
    diff[i] = dz;
    cells++;
    if (dz < -tol) { cut -= dz; cutCells++; if (-dz > maxCut) maxCut = -dz; }
    else if (dz > tol) { fill += dz; fillCells++; if (dz > maxFill) maxFill = dz; }
  }
  const a = o.cellArea_m2;
  const result: CutFillResult = {
    cut_m3: cut * a,
    fill_m3: fill * a,
    net_m3: (fill - cut) * a,
    cut_area_m2: cutCells * a,
    fill_area_m2: fillCells * a,
    area_m2: cells * a,
    strip_m3: cells * a * strip,
    max_cut_m: maxCut,
    max_fill_m: maxFill,
    // Conservative: the accuracy is applied to every counted cell as if the error were systematic.
    cut_pm_m3: cutCells * a * acc,
    fill_pm_m3: fillCells * a * acc,
    net_pm_m3: (cutCells + fillCells) * a * acc,
    cells,
  };
  return { result, diff };
}

/** Values of both surfaces along a straight line, for a cross-section. Nearest cell, evenly spaced. */
export function sampleSection(
  existing: Float32Array, design: Float32Array, width: number, height: number,
  c0: number, r0: number, c1: number, r1: number, cell_m: number, samples = 240,
): { dist_m: Float64Array; existing: Float32Array; design: Float32Array; length_m: number } {
  const dist = new Float64Array(samples), ex = new Float32Array(samples), de = new Float32Array(samples);
  const length = Math.hypot(c1 - c0, r1 - r0) * cell_m;
  for (let i = 0; i < samples; i++) {
    const t = samples === 1 ? 0 : i / (samples - 1);
    const c = Math.floor(c0 + (c1 - c0) * t), r = Math.floor(r0 + (r1 - r0) * t);
    dist[i] = t * length;
    if (c < 0 || r < 0 || c >= width || r >= height) { ex[i] = NaN; de[i] = NaN; continue; }
    ex[i] = existing[r * width + c];
    de[i] = design[r * width + c];
  }
  return { dist_m: dist, existing: ex, design: de, length_m: length };
}

/** A round step (1, 2, 5 times a power of ten) no larger than the value. */
export function niceStep(value: number): number {
  if (!(value > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(value)));
  const f = value / p;
  return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p;
}

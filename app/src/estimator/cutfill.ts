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
  /** A what-if: the whole design raised (positive) or lowered (negative) by this much, meters. */
  raise_m?: number;
  /** Topsoil put back at the end, meters deep. */
  respread_m?: number;
  /** Area that gets topsoil back, square meters. Null or missing means the whole graded area. */
  respreadArea_m2?: number | null;
  /**
   * True (the default) when the design is finished grade, so earthwork stops below the topsoil.
   * The app does not know where the landscaped areas are, so the lowering is spread evenly:
   * respread depth x respread area / graded area, taken off every cell's target.
   */
  respreadLowers?: boolean;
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
  /** Topsoil put back: respread depth x respread area. */
  respread_m3: number;
  respread_area_m2: number;
  /** How far the earthwork target was lowered, on average, to leave room for that topsoil. */
  respread_lower_m: number;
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
  const strip = o.strip_m ?? 0, sub = o.subgrade_m ?? 0, tol = o.tolerance_m ?? 0, acc = o.accuracy_m ?? 0, raise = o.raise_m ?? 0;
  const respread = Math.max(0, o.respread_m ?? 0);
  let respreadArea = 0, lower = 0;
  if (respread > 0) {
    // The graded area is needed before the first difference is taken, to spread the lowering over it.
    let both = 0;
    for (let i = 0; i < n; i++) if (existing[i] === existing[i] && design[i] === design[i]) both++;
    const area = both * o.cellArea_m2;
    respreadArea = Math.min(area, Math.max(0, o.respreadArea_m2 ?? area));
    if (o.respreadLowers !== false && area > 0) lower = respread * respreadArea / area;
  }
  let cut = 0, fill = 0, cutCells = 0, fillCells = 0, cells = 0, maxCut = 0, maxFill = 0;
  for (let i = 0; i < n; i++) {
    const e = existing[i], d = design[i];
    if (e !== e || d !== d) { diff[i] = NaN; continue; }
    const dz = (d + raise - sub - lower) - (e - strip);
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
    respread_m3: respread * respreadArea,
    respread_area_m2: respreadArea,
    respread_lower_m: lower,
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

/** Cut and fill (bank volume) if every difference in the grid were moved by `shift_m`. */
export function quantitiesAt(diff: Float32Array, cellArea_m2: number, tolerance_m: number, shift_m: number): { cut_m3: number; fill_m3: number } {
  let cut = 0, fill = 0;
  for (let i = 0; i < diff.length; i++) {
    const dz = diff[i] + shift_m;
    if (dz !== dz) continue;
    if (dz < -tolerance_m) cut -= dz; else if (dz > tolerance_m) fill += dz;
  }
  return { cut_m3: cut * cellArea_m2, fill_m3: fill * cellArea_m2 };
}

/**
 * How far the whole design surface would have to rise (positive) or drop (negative) for the
 * cut to make the fill exactly: cut x shrink = fill. Raising the design can only reduce cut and
 * add fill, so the answer is found by halving the range between "all cut" and "all fill".
 * `extraFill_m3` is fill the map does not show, such as replacing over-excavated ground; the cut
 * has to make that too. Returns null when the grid has no compared cells.
 */
export function balanceShift(diff: Float32Array, tolerance_m: number, shrink: number, extraFill_m3 = 0, cellArea_m2 = 1): number | null {
  // Keep only the compared cells, and find the deepest cut and fill to bound the search.
  let n = 0, lo = Infinity, hi = -Infinity;
  for (let i = 0; i < diff.length; i++) { const d = diff[i]; if (d === d) { n++; if (d < lo) lo = d; if (d > hi) hi = d; } }
  if (n === 0) return null;
  const dz = new Float32Array(n);
  for (let i = 0, j = 0; i < diff.length; i++) { const d = diff[i]; if (d === d) dz[j++] = d; }
  const extra = extraFill_m3 / cellArea_m2;
  // Cut that is left over after making the fill, per unit of cell area. Falls as the design rises.
  const spare = (s: number): number => {
    let cut = 0, fill = 0;
    for (let i = 0; i < n; i++) { const d = dz[i] + s; if (d < -tolerance_m) cut -= d; else if (d > tolerance_m) fill += d; }
    return cut * shrink - fill - extra;
  };
  // At a = -hi nothing is fill; at b = -lo nothing is cut.
  let a = -hi, b = -lo;
  for (let k = 0; k < 60 && b - a > 1e-6; k++) {
    const m = (a + b) / 2;
    if (spare(m) > 0) a = m; else b = m;
  }
  // A level difference has one answer, the shift that puts everything on grade. `|| 0` turns -0 into 0.
  return (a + b) / 2 || 0;
}

/**
 * Cut that would be rock if rock lay at one depth below the existing ground everywhere.
 * `diff` is measured from the stripped ground, so the strip depth is added back to get the
 * depth below the ground as surveyed. Bank volume, cubic meters.
 */
export function rockCut(diff: Float32Array, cellArea_m2: number, tolerance_m: number, strip_m: number, depthToRock_m: number): number {
  let rock = 0;
  for (let i = 0; i < diff.length; i++) {
    const dz = diff[i];
    if (!(dz < -tolerance_m)) continue;
    const cut = -dz, belowRock = cut + strip_m - depthToRock_m;
    if (belowRock > 0) rock += Math.min(cut, belowRock);
  }
  return rock * cellArea_m2;
}

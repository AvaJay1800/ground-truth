// Existing surface + design surface -> one grid, a difference, and quantities.
import { cutFill, type CutFillResult } from './cutfill';
import type { LoadedSurface } from './load';
import { bboxMeters, gridFor, intersect, nativeSpacing, rasterize, UNIT_M, type BBox, type GridSpec } from './surface';

export interface CompareSettings {
  /** Grid cell in meters, or null to choose automatically. */
  cell_m: number | null;
  strip_m: number;
  subgrade_m: number;
  tolerance_m: number;
  accuracy_m: number;
  /** A what-if: the whole design surface raised (positive) or lowered (negative) by this much, meters. */
  raise_m?: number;
  /** Topsoil respread: depth, area (null for the whole site) and whether it lowers the earthwork target. */
  respread_m?: number;
  respreadArea_m2?: number | null;
  respreadLowers?: boolean;
}

export interface Comparison {
  grid: GridSpec;
  existing: Float32Array;
  design: Float32Array;
  diff: Float32Array;
  result: CutFillResult;
  /** The what-if shift this comparison was made with, meters. Zero is the design as drawn. */
  raise_m: number;
  /** True when the automatic cell size was limited by the cell budget rather than the data. */
  cellLimited: boolean;
}

export class NoOverlapError extends Error {
  existing: BBox;
  design: BBox;
  constructor(existing: BBox, design: BBox) {
    super('The two surfaces do not overlap. They must be in the same coordinate system and the same units.');
    this.existing = existing;
    this.design = design;
  }
}

const MAX_CELLS = 2_500_000;
/** Cell sizes offered and chosen from, in meters: round numbers in feet and in meters. */
export const CELL_CHOICES_FT = [0.5, 1, 2, 5, 10, 20];
export const CELL_CHOICES_M = [0.1, 0.25, 0.5, 1, 2, 5];

export function overlapMeters(existing: LoadedSurface, design: LoadedSurface): BBox {
  const a = bboxMeters(existing.surface, UNIT_M[existing.hUnit]);
  const b = bboxMeters(design.surface, UNIT_M[design.hUnit]);
  const box = intersect(a, b);
  if (!box) throw new NoOverlapError(a, b);
  return box;
}

/** The finest round cell size that the data supports and the cell budget allows. */
export function autoCell(existing: LoadedSurface, design: LoadedSurface, box: BBox, imperial: boolean): { cell_m: number; limited: boolean } {
  const area = (box.maxX - box.minX) * (box.maxY - box.minY);
  const budget = Math.sqrt(area / MAX_CELLS);
  // No point gridding finer than half the finer input's own spacing.
  const native = Math.min(nativeSpacing(existing.surface) * UNIT_M[existing.hUnit], nativeSpacing(design.surface) * UNIT_M[design.hUnit]) / 2;
  const choices = (imperial ? CELL_CHOICES_FT.map((c) => c * 0.3048) : CELL_CHOICES_M);
  const want = Math.max(budget, native);
  const pick = choices.find((c) => c >= want * 0.999) ?? choices[choices.length - 1];
  return { cell_m: Math.max(pick, budget), limited: budget > native };
}

export function compare(existing: LoadedSurface, design: LoadedSurface, s: CompareSettings, imperial: boolean): Comparison {
  const box = overlapMeters(existing, design);
  const auto = autoCell(existing, design, box, imperial);
  const area = (box.maxX - box.minX) * (box.maxY - box.minY);
  // A hand-picked cell that would blow the budget is coarsened rather than freezing the browser.
  const cell = s.cell_m ? Math.max(s.cell_m, Math.sqrt(area / (MAX_CELLS * 2))) : auto.cell_m;
  const grid = gridFor(box, cell);
  const ex = rasterize(existing.surface, UNIT_M[existing.hUnit], UNIT_M[existing.vUnit], grid);
  const de = rasterize(design.surface, UNIT_M[design.hUnit], UNIT_M[design.vUnit], grid);
  const { result, diff } = cutFill(ex, de, {
    cellArea_m2: cell * cell, strip_m: s.strip_m, subgrade_m: s.subgrade_m, tolerance_m: s.tolerance_m, accuracy_m: s.accuracy_m, raise_m: s.raise_m,
    respread_m: s.respread_m, respreadArea_m2: s.respreadArea_m2, respreadLowers: s.respreadLowers,
  });
  // The quantities above took the shift in full precision. The gridded design is moved afterwards,
  // for the map, the readout and the section; 32-bit elevations would round the shift a little.
  if (s.raise_m) for (let i = 0; i < de.length; i++) de[i] += s.raise_m;
  if (result.cells === 0) throw new NoOverlapError(bboxMeters(existing.surface, UNIT_M[existing.hUnit]), bboxMeters(design.surface, UNIT_M[design.hUnit]));
  return { grid, existing: ex, design: de, diff, result, raise_m: s.raise_m ?? 0, cellLimited: !s.cell_m && auto.limited };
}

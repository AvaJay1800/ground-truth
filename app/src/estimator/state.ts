import { computed, signal } from '@preact/signals';
import { SOILS } from '../content/haulDefaults';
import { balance, type Balance } from '../math/haul';
import { lengthNumber, type UnitSystem } from '../math/units';
import type { AerialSite } from './aerial';
import type { Comparison } from './compare';
import { quantitiesAt, rockCut } from './cutfill';
import type { LoadedSurface } from './load';
import { HAUL_EDGES_FT, HAUL_EDGES_M, haulBands, overhaul, planMoves, type HaulBand, type MovePlan } from './movement';
import { autoSquare, comparedExtent, squareChoices, takeoff, type Takeoff } from './takeoff';

export type Slot = 'existing' | 'design';
/** The sheets of the plan set. Takeoff and haul are drawn over the cut and fill map. */
export type Layer = 'cutfill' | 'takeoff' | 'haul' | 'existing' | 'design' | 'swipe';
/** What kind of handover a report or exported sheet is. */
export type ReportStyle = 'bid' | 'takeoff' | 'haul';

export const surfaces = { existing: signal<LoadedSurface | null>(null), design: signal<LoadedSurface | null>(null) };
export const loading = { existing: signal(false), design: signal(false) };
export const loadError = { existing: signal<string | null>(null), design: signal<string | null>(null) };

export const projectName = signal('');
export const units = signal<UnitSystem>('us');
/** Which built-in example is loaded, if any, so every view can say what is real and what is not. */
export type SampleId = 'pad' | 'westminster';
export const sample = signal<SampleId | null>(null);

export interface SampleWords { short: string; long: string; report: string; }
const SAMPLE_WORDS: Record<SampleId, SampleWords> = {
  pad: {
    short: 'Practice site: real USGS terrain. The pad design is made up.',
    long: 'You are looking at the practice site. The terrain is real USGS lidar near Parker, Colorado. The building pad is made up.',
    report: 'Practice data: the terrain is real USGS lidar; the design surface is made up for demonstration.',
  },
  westminster: {
    short: 'Real USGS lidar, 2013 and 2020. As built, not a design.',
    long: 'A real job. Both surfaces are USGS lidar over Little Dry Creek in Westminster, Colorado: one flown between October 2013 and May 2014, one between May 2020 and March 2021. '
      + 'No design file is public, so the later survey stands in for the design and these are the quantities that were built. '
      + 'The later surface was shifted 0.28 ft (0.085 m) to agree with the earlier one on ground that did not move, and clipped to a project area drawn by hand around the grading. '
      + 'Lidar does not see below water, so the pond counts only down to its water surface.',
    report: 'Real data: two USGS lidar surveys of Little Dry Creek in Westminster, Colorado (2013 to 2014, and 2020 to 2021). The later survey stands in for a design surface, so these are as-built quantities. '
      + 'It was shifted 0.28 ft (0.085 m) to match the earlier survey on stable ground and clipped to a hand-drawn project area. The pond is measured to its water surface.',
  },
};
export const sampleWords = computed<SampleWords | null>(() => (sample.value ? SAMPLE_WORDS[sample.value] : null));
/** What the second surface is called. For the Westminster example it is the site as built. */
export const designWord = computed(() => (sample.value === 'westminster' ? 'As built' : 'Design'));
/** The same word inside a sentence: "the as-built surface", "the design surface". */
export const designAdjective = computed(() => (sample.value === 'westminster' ? 'as-built' : 'design'));

// Settings, stored in meters whatever the display units.
export const cellChoice = signal<number | null>(null);
export const strip_m = signal(0);
export const subgrade_m = signal(0);
export const tolerance_m = signal(0);
/** A what-if: the whole design raised (positive) or lowered (negative) from the file. Zero is the design as drawn. */
export const raise_m = signal(0);
/** The settings "Find the balance" last solved for, or null when the shift was typed or those settings have changed. */
export const raiseSolvedFor = signal<string | null>(null);
const solveKey = () => [raise_m.value, soilId.value, strip_m.value, subgrade_m.value, tolerance_m.value, cellChoice.value, respread_m.value, respreadArea_m2.value, respreadLowers.value, overex_m.value, overexArea_m2.value].join('|');
export const markSolved = (): void => { raiseSolvedFor.value = solveKey(); };
export const raiseSolved = computed(() => raiseSolvedFor.value !== null && raiseSolvedFor.value === solveKey());
/** Topsoil put back at the end: how deep, over what area (null is the whole graded area), and whether the design is finished grade. */
export const respread_m = signal(0);
export const respreadArea_m2 = signal<number | null>(null);
export const respreadLowers = signal(true);
/** Unsuitable ground dug out below the design and replaced: how deep and over what area (null is the whole graded area). */
export const overex_m = signal(0);
export const overexArea_m2 = signal<number | null>(null);
/** Depth to rock below existing ground, from borings. Null means no rock is counted. */
export const rockDepth_m = signal<number | null>(null);
/** The haul distance the excavation price already covers. Null means overhaul is not worked out. */
export const freeHaul_m = signal<number | null>(null);
export const accuracy_m = signal(0.03048006096);   // 0.1 ft, a typical drone or RTK survey figure; the user sets it

export const comparison = signal<Comparison | null>(null);
export const compareError = signal<string | null>(null);
export const calculating = signal(false);

export const layer = signal<Layer>('cutfill');
/** Where the before-and-after line sits across the sheet, 0 at the left edge to 1 at the right. Existing ground is left of it. */
export const swipe = signal(0.5);
/** What the before-and-after view is drawn from: the two shaded surfaces, or aerial photos. Photos exist for the built-in examples only. */
export const swipeBase = signal<'ground' | 'photo'>('ground');
/** Whether cut and fill is drawn over the photo on the after side. */
export const photoOverlay = signal(true);
/** The loaded photos, and which example they belong to. */
export const aerial = signal<null | { id: SampleId; site: AerialSite; before: HTMLImageElement; after: HTMLImageElement | null }>(null);
export const aerialError = signal<string | null>(null);
/** The photos now on the sheet, or null when the view is the shaded ground. */
export const aerialShown = computed(() => (swipeBase.value === 'photo' && aerial.value && aerial.value.id === sample.value ? aerial.value : null));
export const hover = signal<{ c: number; r: number } | null>(null);
/** Section line in grid cells (fractional), A to B. */
export const section = signal<{ c0: number; r0: number; c1: number; r1: number } | null>(null);
export const sectionMode = signal<'off' | 'first' | 'second'>('off');
export const sectionStart = signal<{ c: number; r: number } | null>(null);

// Material, haul and cost. Unit prices start empty: none are assumed.
export const soilId = signal('earth_wet');
export const truckId = signal('highway');
export const haulMin = signal(15);
export const nTrucks = signal(6);
export const hoursPerDay = signal(8);
export const priceCut = signal<number | null>(null);
export const priceFill = signal<number | null>(null);
export const priceExport = signal<number | null>(null);
export const priceImport = signal<number | null>(null);
export const priceRock = signal<number | null>(null);
/** Per cubic meter moved one meter beyond free haul; entered per station yard or per m3 x 100 m. */
export const priceOverhaul = signal<number | null>(null);

/** The plan sheet, or the full worksheet behind the numbers. */
export const view = signal<'plan' | 'worksheet'>('plan');
/** The steps of an estimate in the order the work is done, plus two checks that sit outside the order: the section and the before and after. One is open in the right-hand panel. */
export type ToolId = 'surfaces' | 'topsoil' | 'soil' | 'balance' | 'haul' | 'trucks' | 'price' | 'compare' | 'section';
export const TOOL_ORDER: ToolId[] = ['surfaces', 'topsoil', 'soil', 'balance', 'haul', 'trucks', 'price'];
export const TOOL_EXTRAS: ToolId[] = ['section', 'compare'];
export const tool = signal<ToolId>('surfaces');

// Takeoff squares and the earth-movement plan, both derived from the comparison.
/** Side of a takeoff square in meters; null picks a round size automatically. */
export const squareChoice = signal<number | null>(null);
/** Where trucks enter and leave, in grid cells. Placed by the user; null until then. */
export const gate = signal<{ c: number; r: number } | null>(null);
export const gateMode = signal(false);

/** Square sizes on offer for this site, in meters, and the one in use. */
export const squareSizes = computed<{ choices: number[]; auto: number } | null>(() => {
  const c = comparison.value;
  if (!c) return null;
  const ext = comparedExtent(c.diff, c.grid.width, c.grid.height);
  if (!ext) return null;
  const w = (ext.c1 - ext.c0) * c.grid.cell, h = (ext.r1 - ext.r0) * c.grid.cell;
  return { choices: squareChoices(w, h, c.grid.cell, units.value), auto: autoSquare(w, h, c.grid.cell, units.value) };
});
export const takeoffData = computed<Takeoff | null>(() => {
  const c = comparison.value, sizes = squareSizes.value;
  if (!c || !sizes) return null;
  const chosen = squareChoice.value;
  const size = chosen !== null && sizes.choices.some((s) => Math.abs(s - chosen) < 1e-6) ? chosen : sizes.auto;
  return takeoff(c.diff, c.grid.width, c.grid.height, c.grid.cell, tolerance_m.value, size);
});
export const movePlan = computed<MovePlan | null>(() => {
  const c = comparison.value, t = takeoffData.value;
  if (!c || !t) return null;
  const soil = SOILS.find((x) => x.id === soilId.value) ?? SOILS[0];
  return planMoves(t, c.grid.cell, soil.shrink, gate.value);
});

/** Over-excavation, bank m3: depth times the area it applies to. The app does not know where it is. */
export const overex_m3 = computed(() => {
  const c = comparison.value;
  if (!c || !(overex_m.value > 0)) return 0;
  return overex_m.value * Math.min(c.result.area_m2, Math.max(0, overexArea_m2.value ?? c.result.area_m2));
});
/** Cut below the depth to rock, bank m3, as if rock lay at one depth under the whole site. */
export const rock_m3 = computed(() => {
  const c = comparison.value, d = rockDepth_m.value;
  if (!c || d === null) return 0;
  return rockCut(c.diff, c.grid.cell * c.grid.cell, tolerance_m.value, strip_m.value, d);
});
/** Earth moved on site, grouped by how far it goes. */
export const haulByDistance = computed<HaulBand[] | null>(() => {
  const p = movePlan.value;
  return p ? haulBands(p, units.value === 'us' ? HAUL_EDGES_FT : HAUL_EDGES_M) : null;
});
/** Earth moved farther than the free-haul distance, once one is entered. */
export const overhaulData = computed<null | { bank_m3: number; m3m: number }>(() => {
  const p = movePlan.value, free = freeHaul_m.value;
  return p && free !== null ? overhaul(p, free) : null;
});

/** With a what-if shift on, the quantities for the design as it is in the file, for a side-by-side. */
export const asDrawn = computed<null | { cut_m3: number; fill_m3: number; balance: Balance }>(() => {
  const c = comparison.value;
  if (!c || !c.raise_m) return null;
  const soil = SOILS.find((x) => x.id === soilId.value) ?? SOILS[0];
  const q = quantitiesAt(c.diff, c.grid.cell * c.grid.cell, tolerance_m.value, -c.raise_m);
  return { ...q, balance: balance(q.cut_m3, q.fill_m3, soil.shrink) };
});
/** "raised 0.42 ft" or "lowered 0.13 m", or null for the design as drawn. */
export const raiseWords = computed<string | null>(() => {
  const r = comparison.value?.raise_m ?? 0;
  if (!r) return null;
  return `${r > 0 ? 'raised' : 'lowered'} ${lengthNumber(Math.abs(r), units.value, units.value === 'us' ? 2 : 3)} ${units.value === 'us' ? 'ft' : 'm'}`;
});

export const ready = computed(() => !!surfaces.existing.value && !!surfaces.design.value);

/** Set by the plan sheet so the report and the PNG export can ask for the current drawing. */
export const sheetImage: { current: null | ((width: number, style?: ReportStyle) => HTMLCanvasElement | null) } = { current: null };

import { computed, signal } from '@preact/signals';
import { SOILS } from '../content/haulDefaults';
import { balance, type Balance } from '../math/haul';
import { lengthNumber, type UnitSystem } from '../math/units';
import type { Comparison } from './compare';
import { quantitiesAt } from './cutfill';
import type { LoadedSurface } from './load';
import { planMoves, type MovePlan } from './movement';
import { autoSquare, comparedExtent, squareChoices, takeoff, type Takeoff } from './takeoff';

export type Slot = 'existing' | 'design';
/** The sheets of the plan set. Takeoff and haul are drawn over the cut and fill map. */
export type Layer = 'cutfill' | 'takeoff' | 'haul' | 'existing' | 'design';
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
const solveKey = () => [raise_m.value, soilId.value, strip_m.value, subgrade_m.value, tolerance_m.value, cellChoice.value].join('|');
export const markSolved = (): void => { raiseSolvedFor.value = solveKey(); };
export const raiseSolved = computed(() => raiseSolvedFor.value !== null && raiseSolvedFor.value === solveKey());
export const accuracy_m = signal(0.03048006096);   // 0.1 ft, a typical drone or RTK survey figure; the user sets it

export const comparison = signal<Comparison | null>(null);
export const compareError = signal<string | null>(null);
export const calculating = signal(false);

export const layer = signal<Layer>('cutfill');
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

/** The plan sheet, or the full worksheet behind the numbers. */
export const view = signal<'plan' | 'worksheet'>('plan');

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

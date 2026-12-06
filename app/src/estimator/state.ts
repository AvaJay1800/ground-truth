import { computed, signal } from '@preact/signals';
import type { UnitSystem } from '../math/units';
import type { Comparison } from './compare';
import type { LoadedSurface } from './load';

export type Slot = 'existing' | 'design';
export type Layer = 'cutfill' | 'existing' | 'design';

export const surfaces = { existing: signal<LoadedSurface | null>(null), design: signal<LoadedSurface | null>(null) };
export const loading = { existing: signal(false), design: signal(false) };
export const loadError = { existing: signal<string | null>(null), design: signal<string | null>(null) };

export const projectName = signal('');
export const units = signal<UnitSystem>('us');
/** True once the sample has been loaded, so the screen can say the design is made up. */
export const usingSample = signal(false);

// Settings, stored in meters whatever the display units.
export const cellChoice = signal<number | null>(null);
export const strip_m = signal(0);
export const subgrade_m = signal(0);
export const tolerance_m = signal(0);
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

export const ready = computed(() => !!surfaces.existing.value && !!surfaces.design.value);

/** Set by the plan sheet so the report and the PNG export can ask for the current drawing. */
export const sheetImage: { current: null | ((width: number) => HTMLCanvasElement | null) } = { current: null };

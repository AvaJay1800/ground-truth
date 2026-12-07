// Everything the interface can ask for: load a file, change a setting, recalculate, export.
import { effect } from '@preact/signals';
import { SOILS } from '../content/haulDefaults';
import { overhaulUnits } from './movement';
import { formatArea, formatLength, formatVolume, ftToM, m3ToYd3, mToFt } from '../math/units';
import { loadAerial } from './aerial';
import { compare, NoOverlapError } from './compare';
import { balanceShift } from './cutfill';
import { haulCost } from './haulCost';
import { flatSurface, loadSurface, loadSurfaceText, type LoadedSurface } from './load';
import type { ColumnOrder } from './parse/points';
import { UNIT_M, UNIT_WORD, type LinearUnit } from './surface';
import {
  accuracy_m, calculating, cellChoice, compareError, comparison, haulMin, hoursPerDay, loadError, loading, nTrucks,
  priceCut, priceExport, priceFill, priceImport, projectName, section, sectionMode, sectionStart, sheetImage, soilId,
  gate, gateMode, markSolved, movePlan, overex_m, overexArea_m2, overex_m3, overhaulData, priceOverhaul, priceRock, rockDepth_m, rock_m3, freeHaul_m, respread_m, respreadArea_m2, respreadLowers, raise_m, raiseSolvedFor, raiseWords, sample, strip_m, subgrade_m, surfaces, takeoffData, tolerance_m, truckId, units, layer, swipe, swipeBase, aerial, aerialError, tool, view, type ReportStyle, type Slot, type ToolId,
} from './state';

function adopt(slot: Slot, s: LoadedSurface) {
  // The first file decides the display units; the user can switch at any time.
  const other = surfaces[slot === 'existing' ? 'design' : 'existing'].value;
  if (!other) units.value = s.hUnit === 'm' ? 'metric' : 'us';
  surfaces[slot].value = s;
  section.value = null; sectionMode.value = 'off'; sectionStart.value = null;
  gate.value = null; gateMode.value = false;
  // A what-if shift belongs to the design it was worked out for.
  raise_m.value = 0; raiseSolvedFor.value = null;
}

export async function loadBuffer(slot: Slot, name: string, buffer: ArrayBuffer): Promise<void> {
  loading[slot].value = true;
  loadError[slot].value = null;
  try {
    const other = surfaces[slot === 'existing' ? 'design' : 'existing'].value;
    adopt(slot, await loadSurface(name, buffer, { fallbackUnit: other?.hUnit ?? 'ft' }));
  } catch (e) {
    loadError[slot].value = (e as Error).message;
  } finally {
    loading[slot].value = false;
  }
}

const DEFAULT_ACCURACY_M = 0.03048006096;

/** Leaving a built-in example: its tolerance and accuracy were specific to that data. */
function leaveSample(): void {
  if (sample.value === 'westminster') { tolerance_m.value = 0; accuracy_m.value = DEFAULT_ACCURACY_M; }
  sample.value = null;
}

export async function loadFile(slot: Slot, file: File): Promise<void> {
  leaveSample();
  await loadBuffer(slot, file.name, await file.arrayBuffer());
}

/** A built-in example opens with its own published numbers, so adjustments left over from another job are cleared. */
function clearAdjustments(): void {
  strip_m.value = 0; subgrade_m.value = 0; respread_m.value = 0; respreadArea_m2.value = null; respreadLowers.value = true;
  overex_m.value = 0; overexArea_m2.value = null; rockDepth_m.value = null; freeHaul_m.value = null;
}

export async function loadSample(): Promise<void> {
  clearAdjustments();
  const base = `${import.meta.env.BASE_URL}samples/`;
  loading.existing.value = loading.design.value = true;
  try {
    const [e, d] = await Promise.all([
      fetch(`${base}sample-existing-ground.tif`).then((r) => r.arrayBuffer()),
      fetch(`${base}sample-design-grade.xml`).then((r) => r.arrayBuffer()),
    ]);
    await loadBuffer('existing', 'sample-existing-ground.tif', e);
    await loadBuffer('design', 'sample-design-grade.xml', d);
    // The generator wrote this GeoTIFF in US survey feet, horizontal and vertical (see sample.json).
    setSurfaceUnits('existing', 'usft', 'usft');
    leaveSample();
    sample.value = 'pad';
    projectName.value = 'Practice site: building pad';
    if (swipeBase.value === 'photo') void showAerial(true);
  } catch (e) {
    loadError.existing.value = `The sample could not be loaded: ${(e as Error).message}`;
    loading.existing.value = loading.design.value = false;
  }
}

/** The real example: Little Dry Creek in Westminster, Colorado, from two USGS lidar surveys. */
export async function loadWestminster(): Promise<void> {
  clearAdjustments();
  const base = `${import.meta.env.BASE_URL}samples/`;
  loading.existing.value = loading.design.value = true;
  try {
    const [e, d, info] = await Promise.all([
      fetch(`${base}westminster-2013-existing.tif`).then((r) => r.arrayBuffer()),
      fetch(`${base}westminster-2020-asbuilt.tif`).then((r) => r.arrayBuffer()),
      fetch(`${base}westminster.json`).then((r) => r.json()),
    ]);
    await loadBuffer('existing', 'USGS lidar 2013.tif', e);
    await loadBuffer('design', 'USGS lidar 2020.tif', d);
    // Both files are UTM zone 13N in meters with NAVD88 elevations in meters (see westminster.json).
    setSurfaceUnits('existing', 'm', 'm');
    setSurfaceUnits('design', 'm', 'm');
    // The two surveys agree to this level on ground that did not move; smaller differences are noise.
    const lod = Number(info?.survey_agreement?.level_of_detection_m) || 0.084;
    tolerance_m.value = lod;
    accuracy_m.value = lod;
    units.value = 'us';
    sample.value = 'westminster';
    projectName.value = 'Little Dry Creek, Westminster CO';
    if (swipeBase.value === 'photo') void showAerial(true);
  } catch (e) {
    loadError.existing.value = `The Westminster example could not be loaded: ${(e as Error).message}`;
    loading.existing.value = loading.design.value = false;
  }
}

export function removeSurface(slot: Slot): void {
  surfaces[slot].value = null; loadError[slot].value = null; comparison.value = null; compareError.value = null; raise_m.value = 0; raiseSolvedFor.value = null;
  leaveSample();
}

/** Re-read a multi-surface LandXML or a points file with a different choice. */
export function reread(slot: Slot, o: { choice?: number; columnOrder?: ColumnOrder }): void {
  const s = surfaces[slot].value;
  if (!s?.text) return;
  try {
    const next = loadSurfaceText(s.fileName, s.format, s.text, o, s.hUnit);
    surfaces[slot].value = { ...next, hUnit: s.unitsAssumed ? s.hUnit : next.hUnit, vUnit: s.unitsAssumed ? s.vUnit : next.vUnit };
  } catch (e) { loadError[slot].value = (e as Error).message; }
}

export function setSurfaceUnits(slot: Slot, hUnit: LinearUnit, vUnit: LinearUnit): void {
  const s = surfaces[slot].value;
  if (s) surfaces[slot].value = { ...s, hUnit, vUnit, unitsAssumed: false };
}

/** Use a level pad as the design: one elevation, in the existing survey's elevation units, over its whole extent. */
export function setLevelPad(elevation: number): void {
  const e = surfaces.existing.value;
  if (!e || !Number.isFinite(elevation)) return;
  leaveSample();
  adopt('design', flatSurface(elevation, e.surface.bbox, e.hUnit, e.vUnit));
}

let timer: number | undefined;
/** Recalculate whenever a surface or a setting changes. Deferred so the screen can say it is working. */
export function startAutoCompare(): () => void {
  return effect(() => {
    const e = surfaces.existing.value, d = surfaces.design.value;
    const s = { cell_m: cellChoice.value, strip_m: strip_m.value, subgrade_m: subgrade_m.value, tolerance_m: tolerance_m.value, accuracy_m: accuracy_m.value, raise_m: raise_m.value,
      respread_m: respread_m.value, respreadArea_m2: respreadArea_m2.value, respreadLowers: respreadLowers.value };
    const imperial = units.value === 'us';
    window.clearTimeout(timer);
    if (!e || !d) { comparison.value = null; compareError.value = null; return; }
    calculating.value = true;
    timer = window.setTimeout(() => {
      try {
        comparison.value = compare(e, d, s, imperial);
        compareError.value = null;
      } catch (err) {
        comparison.value = null;
        if (err instanceof NoOverlapError) {
          const k = UNIT_M[e.hUnit];
          const f = (v: number) => Math.round(v / k).toLocaleString('en-US');
          compareError.value = `${err.message} Existing spans east ${f(err.existing.minX)} to ${f(err.existing.maxX)}, north ${f(err.existing.minY)} to ${f(err.existing.maxY)}. `
            + `Design spans east ${f(err.design.minX)} to ${f(err.design.maxX)}, north ${f(err.design.minY)} to ${f(err.design.maxY)}. `
            + 'If one is a points file, try the other column order. If the numbers differ by about 3.28 times, the units are mixed.';
        } else compareError.value = (err as Error).message;
      } finally { calculating.value = false; }
    }, 40);
  });
}

/** The smallest step a design elevation is quoted to: a hundredth of a foot, or a millimeter. */
const raiseStep = () => (units.value === 'us' ? ftToM(0.01) : 0.001);

/** Set the what-if shift by hand, in meters. */
export function setRaise(m: number, solved = false): void {
  raise_m.value = Number.isFinite(m) ? Math.round(m / raiseStep()) * raiseStep() || 0 : 0;
  if (solved) markSolved(); else raiseSolvedFor.value = null;
}

/** Raise or lower the whole design until the cut makes the fill after compaction. */
export function balanceSite(): void {
  const c = comparison.value;
  if (!c) return;
  const soil = SOILS.find((x) => x.id === soilId.value) ?? SOILS[0];
  // The grid already includes any shift in force, so the answer is added to it.
  // Replacing over-excavated ground is fill the map does not show; the cut has to make that too.
  const more = balanceShift(c.diff, tolerance_m.value, soil.shrink, overex_m3.value, c.grid.cell * c.grid.cell);
  if (more !== null) setRaise(c.raise_m + more, true);
}

export function currentHaul() {
  const c = comparison.value;
  if (!c) return null;
  return haulCost(c.result, {
    soilId: soilId.value, truckId: truckId.value, haulMin: haulMin.value, nTrucks: nTrucks.value, hoursPerDay: hoursPerDay.value,
    priceCut: priceCut.value, priceFill: priceFill.value, priceExport: priceExport.value, priceImport: priceImport.value,
    overex_m3: overex_m3.value, rock_m3: rock_m3.value, priceRock: priceRock.value,
    overhaul_m3m: overhaulData.value?.m3m ?? 0, priceOverhaul: priceOverhaul.value,
  });
}

function download(name: string, blob: Blob): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

const baseSlug = () => (projectName.value || 'earthwork-estimate').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'earthwork-estimate';
// A file made with the design shifted says so in its name.
const slug = () => `${baseSlug()}${comparison.value?.raise_m ? '-what-if' : ''}`;

export function exportCsv(): void {
  const c = comparison.value, e = surfaces.existing.value, d = surfaces.design.value;
  if (!c || !e || !d) return;
  const u = units.value, r = c.result, h = currentHaul();
  const v = (m3: number) => formatVolume(m3, u), a = (m2: number) => formatArea(m2, u), l = (m: number) => formatLength(m, u, 2);
  const rows: Array<[string, string, string]> = [
    ['Project', projectName.value || '', ''],
    ['Existing ground', e.fileName, e.detail],
    [sample.value === 'westminster' ? 'As-built surface' : 'Design surface', d.fileName, d.detail],
    ['Grid cell', l(c.grid.cell).value, l(c.grid.cell).unit],
    ...(raiseWords.value ? [['What-if', `Design ${raiseWords.value} from the file`, 'All quantities below are for the shifted design'] as [string, string, string]] : []),
    ['Graded area', a(r.area_m2).value, a(r.area_m2).unit],
    ['Cut (bank)', v(r.cut_m3).value, v(r.cut_m3).unit],
    ['Fill (bank)', v(r.fill_m3).value, v(r.fill_m3).unit],
    ['Net (fill minus cut)', v(r.net_m3).value, v(r.net_m3).unit],
    ['Cut plus or minus', v(r.cut_pm_m3).value, v(r.cut_pm_m3).unit],
    ['Fill plus or minus', v(r.fill_pm_m3).value, v(r.fill_pm_m3).unit],
    ['Topsoil stripped', v(r.strip_m3).value, v(r.strip_m3).unit],
    ['Deepest cut', l(r.max_cut_m).value, l(r.max_cut_m).unit],
    ['Deepest fill', l(r.max_fill_m).value, l(r.max_fill_m).unit],
    ['Strip depth', l(strip_m.value).value, l(strip_m.value).unit],
    ['Pavement or slab below finished grade', l(subgrade_m.value).value, l(subgrade_m.value).unit],
    ['Surface accuracy used', l(accuracy_m.value).value, l(accuracy_m.value).unit],
  ];
  if (r.respread_m3 > 0) {
    rows.push(['Topsoil respread', v(r.respread_m3).value, `${v(1).unit}, ${l(respread_m.value).value} ${l(1).unit} over ${a(r.respread_area_m2).value} ${a(r.respread_area_m2).unit}`]);
    rows.push([r.strip_m3 >= r.respread_m3 ? 'Topsoil left over' : 'Topsoil to buy', v(Math.abs(r.strip_m3 - r.respread_m3)).value, v(1).unit]);
    rows.push(['Earthwork target lowered for topsoil (site average)', l(r.respread_lower_m).value, l(1).unit]);
  }
  if (overex_m3.value > 0) rows.push(['Over-excavated and replaced (bank)', v(overex_m3.value).value, `${v(1).unit}, ${l(overex_m.value).value} ${l(1).unit} deep; not located on the map`]);
  if (rockDepth_m.value !== null) rows.push(['Rock in the cut (bank)', v(rock_m3.value).value, `${v(1).unit}, cut deeper than ${l(rockDepth_m.value).value} ${l(1).unit} below existing ground`]);
  const oh = overhaulData.value;
  if (oh && freeHaul_m.value !== null) {
    rows.push(['Free haul distance', l(freeHaul_m.value).value, l(1).unit]);
    rows.push(['Moved beyond free haul (bank)', v(oh.bank_m3).value, v(1).unit]);
    rows.push(['Overhaul', overhaulUnits(oh.m3m, u).toFixed(0), u === 'us' ? 'station yards (yd3 x 100 ft)' : 'm3 x 100 m']);
  }
  if (h) {
    rows.push(['Material', h.soil.label, `swell ${h.soil.swell.toFixed(2)}, shrink ${h.soil.shrink.toFixed(2)}`]);
    rows.push(['Reused on site (bank)', v(h.balance.reuse_bank_m3).value, v(1).unit]);
    rows.push(['Export (bank)', v(h.balance.surplus_bank_m3).value, v(1).unit]);
    rows.push(['Import (bank)', v(h.balance.borrow_bank_m3).value, v(1).unit]);
    rows.push(['Truckloads', String(h.loads), h.truck.label]);
    rows.push(['Working days', h.days.toFixed(1), `${nTrucks.value} trucks, ${hoursPerDay.value} h days`]);
    if (h.cost) rows.push(['Cost from your unit prices', h.cost.total.toFixed(0), 'dollars']);
  }
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  download(`${slug()}.csv`, new Blob([['Quantity,Value,Unit or note', ...rows.map((x) => x.map(esc).join(','))].join('\r\n')], { type: 'text/csv' }));
}

const SHEET_NAME: Record<ReportStyle, string> = { bid: 'cut-fill', takeoff: 'takeoff-grid', haul: 'haul-plan' };

export function exportPng(style: ReportStyle = 'bid'): void {
  const canvas = sheetImage.current?.(2400, style);
  if (!canvas) return;
  canvas.toBlob((b) => b && download(`${slug()}-${SHEET_NAME[style]}.png`, b), 'image/png');
}

const csvCell = (v: string | number): string => {
  const text = typeof v === 'number' ? (Number.isFinite(v) ? String(Number(v.toFixed(2))) : '') : v;
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const toCsv = (rows: Array<Array<string | number>>): Blob => new Blob([rows.map((r) => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv' });

/** Numbers for data files: display units, no thousands separators. */
function dataUnits() {
  const us = units.value === 'us';
  return {
    vol: (m3: number) => (us ? m3ToYd3(m3) : m3), volUnit: us ? 'yd3' : 'm3',
    len: (m: number) => (us ? mToFt(m) : m), lenUnit: us ? 'ft' : 'm',
    area: (m2: number) => (us ? m2 * mToFt(1) * mToFt(1) : m2), areaUnit: us ? 'ft2' : 'm2',
  };
}

/** Grid cells to the coordinates of the existing-ground file, in that file's own units. */
function fileCoords() {
  const c = comparison.value!, e = surfaces.existing.value!;
  const k = UNIT_M[e.hUnit];
  return { unit: `file ${UNIT_WORD[e.hUnit]}`, east: (col: number) => (c.grid.originX + col * c.grid.cell) / k, north: (row: number) => (c.grid.originY - row * c.grid.cell) / k };
}

/** Every takeoff square: where it is and what is in it. */
export function exportSquaresCsv(): void {
  const c = comparison.value, t = takeoffData.value;
  if (!c || !t || !surfaces.existing.value) return;
  const d = dataUnits(), xy = fileCoords();
  const rows: Array<Array<string | number>> = [[
    'Square', 'Row', 'Column', `Center easting (${xy.unit})`, `Center northing (${xy.unit})`, `Compared area (${d.areaUnit})`,
    `Cut bank (${d.volUnit})`, `Fill (${d.volUnit})`, `Net fill minus cut (${d.volUnit})`, `Cut area (${d.areaUnit})`, `Fill area (${d.areaUnit})`,
  ]];
  const cellArea = c.grid.cell * c.grid.cell;
  for (const q of t.squares) {
    if (!q.cells) continue;
    rows.push([
      q.label, q.label.replace(/\d+$/, ''), q.col + 1, xy.east((q.c0 + q.c1) / 2), xy.north((q.r0 + q.r1) / 2), d.area(q.cells * cellArea),
      d.vol(q.cut_m3), d.vol(q.fill_m3), d.vol(q.fill_m3 - q.cut_m3), d.area(q.cutArea_m2), d.area(q.fillArea_m2),
    ]);
  }
  rows.push(['Total', '', '', '', '', d.area(c.result.area_m2), d.vol(t.cut_m3), d.vol(t.fill_m3), d.vol(t.fill_m3 - t.cut_m3), d.area(c.result.cut_area_m2), d.area(c.result.fill_area_m2)]);
  download(`${slug()}-takeoff-squares.csv`, toCsv(rows));
}

/** Every move in the haul plan: from where, to where, how much and how far. */
export function exportMovesCsv(): void {
  const c = comparison.value, t = takeoffData.value, plan = movePlan.value, h = currentHaul();
  if (!c || !t || !plan || !h || !surfaces.existing.value) return;
  const d = dataUnits(), xy = fileCoords(), g = gate.value;
  const off = g ? 'Gate' : 'Off site';
  const KIND = { site: 'Between squares', within: 'Within one square', out: 'Haul away', in: 'Bring in' };
  const rows: Array<Array<string | number>> = [[
    'Move', 'From', 'To', `Bank volume (${d.volUnit})`, `Loose volume in trucks (${d.volUnit})`, `Straight-line distance (${d.lenUnit})`,
    `From easting (${xy.unit})`, `From northing (${xy.unit})`, `To easting (${xy.unit})`, `To northing (${xy.unit})`,
  ]];
  for (const m of plan.moves) {
    const a = m.from >= 0 ? t.squares[m.from] : null, b = m.to >= 0 ? t.squares[m.to] : null;
    const from = a ? [xy.east(a.cutC), xy.north(a.cutR)] : g ? [xy.east(g.c), xy.north(g.r)] : ['', ''];
    const to = b ? [xy.east(b.fillC), xy.north(b.fillR)] : g ? [xy.east(g.c), xy.north(g.r)] : ['', ''];
    rows.push([KIND[m.kind], a ? a.label : off, b ? b.label : off, d.vol(m.bank_m3), d.vol(m.bank_m3 * h.soil.swell), Number.isFinite(m.dist_m) ? d.len(m.dist_m) : '', ...from, ...to]);
  }
  download(`${slug()}-haul-moves.csv`, toCsv(rows));
}

export function exportStyleCsv(style: ReportStyle): void {
  if (style === 'takeoff') exportSquaresCsv(); else if (style === 'haul') exportMovesCsv(); else exportCsv();
}

/** Per-volume price entered in the display unit (per cubic yard or per cubic meter), stored per cubic meter. */
export const priceToPerM3 = (p: number | null, system: 'us' | 'metric'): number | null => (p === null ? null : system === 'us' ? m3ToYd3(1) * p : p);
/** Overhaul price entered per station yard (or per m3 x 100 m), stored per cubic meter moved one meter. */
export const overhaulPriceToStored = (p: number | null, system: 'us' | 'metric'): number | null => (p === null ? null : p * overhaulUnits(1, system));
export const overhaulPriceFromStored = (p: number | null, system: 'us' | 'metric'): number | null => (p === null ? null : p / overhaulUnits(1, system));
export const priceFromPerM3 = (p: number | null, system: 'us' | 'metric'): number | null => (p === null ? null : system === 'us' ? p / m3ToYd3(1) : p);

/** Open a step in the right-hand panel and put the matching drawing on the sheet. */
export function pickTool(id: ToolId): void {
  tool.value = id;
  if (id !== 'haul') gateMode.value = false;
  if (id !== 'section') { sectionMode.value = 'off'; sectionStart.value = null; }
  if (id !== 'compare') stopSweep();
  if (id === 'haul') { layer.value = 'haul'; view.value = 'plan'; }
  else if (id === 'compare') { layer.value = 'swipe'; view.value = 'plan'; }
  else if (layer.value === 'swipe' || (layer.value === 'haul' && id !== 'trucks' && id !== 'price')) layer.value = 'cutfill';
}

/** Switch the before-and-after view between the shaded ground and aerial photos. Photos exist for the two built-in examples only. */
export async function showAerial(on: boolean): Promise<void> {
  swipeBase.value = on ? 'photo' : 'ground';
  aerialError.value = null;
  const id = sample.value;
  if (!on || !id || aerial.value?.id === id) return;
  try {
    const loaded = await loadAerial(id, `${import.meta.env.BASE_URL}samples/`);
    // The example may have changed while the photos were on their way.
    if (sample.value === id) aerial.value = { id, ...loaded };
  } catch (e) {
    if (sample.value === id) { aerialError.value = `The aerial photos could not be loaded: ${(e as Error).message}.`; swipeBase.value = 'ground'; }
  }
}

let sweeping = 0;
/** Stop the automatic pass of the before-and-after line, for instance when the user takes hold of it. */
export function stopSweep(): void { if (sweeping) cancelAnimationFrame(sweeping); sweeping = 0; }

/** Carry the before-and-after line across the sheet once: all existing ground, then all design, then back to the middle. */
export function sweepSwipe(): void {
  stopSweep();
  if (typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { swipe.value = swipe.value < 0.5 ? 1 : 0; return; }
  const legs: Array<[number, number, number]> = [[swipe.value, 1, 700], [1, 0, 2600], [0, 0.5, 1100]];
  let leg = 0, t0 = performance.now();
  const step = (t: number) => {
    const [from, to, ms] = legs[leg];
    const k = Math.min(1, (t - t0) / ms), e = k * k * (3 - 2 * k);
    swipe.value = from + (to - from) * e;
    if (k >= 1) { leg++; t0 = t; }
    sweeping = leg < legs.length ? requestAnimationFrame(step) : 0;
  };
  sweeping = requestAnimationFrame(step);
}

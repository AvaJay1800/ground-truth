// Everything the interface can ask for: load a file, change a setting, recalculate, export.
import { effect } from '@preact/signals';
import { formatArea, formatLength, formatVolume, m3ToYd3 } from '../math/units';
import { compare, NoOverlapError } from './compare';
import { haulCost } from './haulCost';
import { flatSurface, loadSurface, loadSurfaceText, type LoadedSurface } from './load';
import type { ColumnOrder } from './parse/points';
import { UNIT_M, type LinearUnit } from './surface';
import {
  accuracy_m, calculating, cellChoice, compareError, comparison, haulMin, hoursPerDay, loadError, loading, nTrucks,
  priceCut, priceExport, priceFill, priceImport, projectName, section, sectionMode, sectionStart, sheetImage, soilId,
  sample, strip_m, subgrade_m, surfaces, tolerance_m, truckId, units, type Slot,
} from './state';

function adopt(slot: Slot, s: LoadedSurface) {
  // The first file decides the display units; the user can switch at any time.
  const other = surfaces[slot === 'existing' ? 'design' : 'existing'].value;
  if (!other) units.value = s.hUnit === 'm' ? 'metric' : 'us';
  surfaces[slot].value = s;
  section.value = null; sectionMode.value = 'off'; sectionStart.value = null;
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

export async function loadSample(): Promise<void> {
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
  } catch (e) {
    loadError.existing.value = `The sample could not be loaded: ${(e as Error).message}`;
    loading.existing.value = loading.design.value = false;
  }
}

/** The real example: Little Dry Creek in Westminster, Colorado, from two USGS lidar surveys. */
export async function loadWestminster(): Promise<void> {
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
  } catch (e) {
    loadError.existing.value = `The Westminster example could not be loaded: ${(e as Error).message}`;
    loading.existing.value = loading.design.value = false;
  }
}

export function removeSurface(slot: Slot): void {
  surfaces[slot].value = null; loadError[slot].value = null; comparison.value = null; compareError.value = null;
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
    const s = { cell_m: cellChoice.value, strip_m: strip_m.value, subgrade_m: subgrade_m.value, tolerance_m: tolerance_m.value, accuracy_m: accuracy_m.value };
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

export function currentHaul() {
  const c = comparison.value;
  if (!c) return null;
  return haulCost(c.result, {
    soilId: soilId.value, truckId: truckId.value, haulMin: haulMin.value, nTrucks: nTrucks.value, hoursPerDay: hoursPerDay.value,
    priceCut: priceCut.value, priceFill: priceFill.value, priceExport: priceExport.value, priceImport: priceImport.value,
  });
}

function download(name: string, blob: Blob): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

const slug = () => (projectName.value || 'earthwork-estimate').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'earthwork-estimate';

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
  if (h) {
    rows.push(['Material', h.soil.label, `swell ${h.soil.swell.toFixed(2)}, shrink ${h.soil.shrink.toFixed(2)}`]);
    rows.push(['Reused on site (bank)', v(h.balance.reuse_bank_m3).value, v(1).unit]);
    rows.push(['Export (bank)', v(h.balance.surplus_bank_m3).value, v(1).unit]);
    rows.push(['Import (bank)', v(h.balance.borrow_bank_m3).value, v(1).unit]);
    rows.push(['Truckloads', String(h.loads), h.truck.label]);
    rows.push(['Working days', h.days.toFixed(1), `${nTrucks.value} trucks, ${hoursPerDay.value} h days`]);
    if (h.cost) rows.push(['Cost from your unit prices', h.cost.total.toFixed(0), 'currency as entered']);
  }
  const esc = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  download(`${slug()}.csv`, new Blob([['Quantity,Value,Unit or note', ...rows.map((x) => x.map(esc).join(','))].join('\r\n')], { type: 'text/csv' }));
}

export function exportPng(): void {
  const canvas = sheetImage.current?.(2400);
  if (!canvas) return;
  canvas.toBlob((b) => b && download(`${slug()}-cut-fill.png`, b), 'image/png');
}

/** Per-volume price entered in the display unit (per cubic yard or per cubic meter), stored per cubic meter. */
export const priceToPerM3 = (p: number | null, system: 'us' | 'metric'): number | null => (p === null ? null : system === 'us' ? m3ToYd3(1) * p : p);
export const priceFromPerM3 = (p: number | null, system: 'us' | 'metric'): number | null => (p === null ? null : system === 'us' ? p / m3ToYd3(1) : p);

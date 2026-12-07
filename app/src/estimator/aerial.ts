// Aerial photos for the two built-in examples: where a photo sits on the comparison grid, and the words that say what it is.
// The photos are cut to each example's footprint by pipeline/make_aerial_samples.py; samples/aerial.json records where each came from.
import type { GridSpec } from './surface';

export interface AerialPhoto {
  file: string;
  /** The day the photo was flown, as YYYY-MM-DD. */
  date: string;
  item: string;
  url: string;
  native_pixel_m: number | null;
  pixel: number;
  width: number;
  height: number;
}

export interface AerialSite {
  crs: string;
  /** Meters in one unit of the example's coordinate system. */
  unit_m: number;
  unit: string;
  /** West, south, east, north, in the example's coordinate system. */
  bounds: [number, number, number, number];
  before: AerialPhoto | null;
  /** Null when nothing was built, as on the practice site: the before photo then stands on both sides. */
  after: AerialPhoto | null;
}

export interface AerialRecord { source: string; license: string; read_from: string; pad?: AerialSite; westminster?: AerialSite; }

/** Where a photo lands on the comparison grid: its top-left corner and its size, in grid cells. */
export function photoPlacement(bounds: [number, number, number, number], unit_m: number, grid: GridSpec): { col: number; row: number; cols: number; rows: number } {
  const [west, south, east, north] = bounds;
  return {
    col: (west * unit_m - grid.originX) / grid.cell,
    row: (grid.originY - north * unit_m) / grid.cell,
    cols: ((east - west) * unit_m) / grid.cell,
    rows: ((north - south) * unit_m) / grid.cell,
  };
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2013-07-16" as "July 16, 2013", or as "July 2013" for a short label. Read as written, with no time zone involved. */
export function photoDate(iso: string, short = false): string {
  const [y, m, d] = iso.split('-').map(Number);
  const month = MONTHS[m - 1];
  if (!month || !y || !d) return iso;
  return short ? `${month} ${y}` : `${month} ${d}, ${y}`;
}

const images = new Map<string, Promise<HTMLImageElement>>();
function image(url: string): Promise<HTMLImageElement> {
  let p = images.get(url);
  if (!p) {
    p = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => { images.delete(url); reject(new Error('the photo did not load')); };
      img.src = url;
    });
    images.set(url, p);
  }
  return p;
}

let record: Promise<AerialRecord> | null = null;

/** The photos for one example, fetched the first time they are asked for. */
export async function loadAerial(id: 'pad' | 'westminster', base: string): Promise<{ site: AerialSite; before: HTMLImageElement; after: HTMLImageElement | null }> {
  record ??= fetch(`${base}aerial.json`).then((r) => { if (!r.ok) throw new Error('the photo list did not load'); return r.json() as Promise<AerialRecord>; }).catch((e) => { record = null; throw e; });
  const site = (await record)[id];
  if (!site?.before) throw new Error('there is no photo for this example');
  const [before, after] = await Promise.all([image(base + site.before.file), site.after ? image(base + site.after.file) : Promise.resolve(null)]);
  return { site, before, after };
}

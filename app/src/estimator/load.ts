// One entry point for every supported file: decide the format, parse it, and
// report what was found in words a non-specialist can check.
import { isAsciiGrid, parseAsciiGrid } from './parse/asciiGrid';
import { parseDxf } from './parse/dxf';
import { parseGeoTiff } from './parse/geotiffSurface';
import { parseLandXml } from './parse/landxml';
import { parsePoints, COLUMN_ORDER_LABEL, type ColumnOrder } from './parse/points';
import { makeTin, triangulate, UNIT_LABEL, type LinearUnit, type Surface } from './surface';

export type Format = 'LandXML' | 'GeoTIFF' | 'ASCII grid' | 'DXF' | 'Points' | 'Flat';

export interface LoadedSurface {
  fileName: string;
  format: Format;
  surface: Surface;
  hUnit: LinearUnit;
  vUnit: LinearUnit;
  /** True when the file did not state its units and a default was assumed. */
  unitsAssumed: boolean;
  /** What was assumed, in a sentence, when unitsAssumed is true. */
  unitsNote?: string;
  /** One line describing the contents, e.g. "TIN, 8,412 points, 16,540 triangles". */
  detail: string;
  notes: string[];
  /** LandXML files can hold several surfaces. */
  choices?: string[];
  choice?: number;
  columnOrder?: ColumnOrder;
  /** Kept so a points file or a multi-surface file can be re-read with another choice. */
  text?: string;
}

export const ACCEPT = '.xml,.landxml,.tif,.tiff,.dxf,.csv,.txt,.xyz,.pts,.asc';
const n = (v: number) => v.toLocaleString('en-US');

/** The format by file name. A .asc or .txt file may still turn out to be an Esri ASCII grid once its first line is read. */
export function formatOf(fileName: string): Format | null {
  const ext = fileName.toLowerCase().split('.').pop() ?? '';
  if (ext === 'xml' || ext === 'landxml') return 'LandXML';
  if (ext === 'tif' || ext === 'tiff') return 'GeoTIFF';
  if (ext === 'dxf') return 'DXF';
  if (['csv', 'txt', 'xyz', 'pts', 'asc'].includes(ext)) return 'Points';
  return null;
}

export interface LoadOptions { fallbackUnit?: LinearUnit; choice?: number; columnOrder?: ColumnOrder; }

export async function loadSurface(fileName: string, buffer: ArrayBuffer, o: LoadOptions = {}): Promise<LoadedSurface> {
  const format = formatOf(fileName);
  if (!format) {
    throw new Error(`"${fileName}" is not a file type this tool reads. Use LandXML (.xml), GeoTIFF (.tif), an Esri ASCII grid (.asc), DXF, or a points file (.csv, .txt, .xyz). DWG files must be exported to LandXML or DXF first.`);
  }
  const fallback = o.fallbackUnit ?? 'ft';
  if (format === 'GeoTIFF') {
    const t = await parseGeoTiff(buffer);
    const g = t.grid;
    const hUnit = t.hUnit ?? fallback;
    const notes: string[] = [];
    if (!t.hUnit) notes.push('The file does not state its horizontal units.');
    if (!t.vUnit) notes.push('The file does not state its elevation units; assumed the same as horizontal. Check the elevation range.');
    if (t.decimated) notes.push(`Large raster: read at ${n(g.width)} by ${n(g.height)} cells to fit in memory.`);
    return {
      fileName, format, surface: g, hUnit, vUnit: t.vUnit ?? hUnit, unitsAssumed: !t.hUnit || !t.vUnit,
      unitsNote: !t.hUnit ? 'This file does not state its units. Feet were assumed; change them if that is wrong.'
        : !t.vUnit ? 'This file does not state its elevation units. They were assumed to match the horizontal units, which is usual but not certain: check the elevation range above.' : undefined,
      detail: `Elevation grid, ${n(g.width)} by ${n(g.height)} cells${t.epsg ? `, EPSG:${t.epsg}` : ''}`, notes,
    };
  }
  const text = new TextDecoder('utf-8').decode(buffer);
  return loadSurfaceText(fileName, format, text, o, fallback);
}

export function loadSurfaceText(fileName: string, format: Format, text: string, o: LoadOptions, fallback: LinearUnit): LoadedSurface {
  if (format === 'LandXML') {
    const f = parseLandXml(text);
    // Default to the surface with the most triangles: a file often carries small reference surfaces too.
    const choice = o.choice ?? f.surfaces.reduce((best, s, i) => (s.triangles > f.surfaces[best].triangles ? i : best), 0);
    const s = f.surfaces[choice];
    const unit = f.unit ?? fallback;
    return {
      fileName, format, surface: s.tin, hUnit: unit, vUnit: unit, unitsAssumed: !f.unit,
      detail: `TIN "${s.name}", ${n(s.points)} points, ${n(s.triangles)} triangles`,
      notes: f.unit ? [] : ['The file does not state its units.'],
      choices: f.surfaces.length > 1 ? f.surfaces.map((x) => `${x.name} (${n(x.triangles)} triangles)`) : undefined,
      choice, text: f.surfaces.length > 1 ? text : undefined,
    };
  }
  if (format === 'DXF') {
    const f = parseDxf(text);
    const unit = f.unit ?? fallback;
    const what = f.faces ? `${n(f.faces)} 3D faces` : `${n(f.points)} points and ${n(f.contourVertices)} contour vertices, triangulated`;
    return {
      fileName, format, surface: f.tin, hUnit: unit, vUnit: unit, unitsAssumed: !f.unit,
      detail: `TIN from ${what}`,
      notes: [
        ...(f.unit ? [] : ['The file does not state its units.']),
        ...(f.faces ? [] : ['Built from points and contours. Triangles much longer than typical were dropped so gaps are not bridged.']),
      ],
    };
  }
  // A grid written as text looks like a points file by its name. Its first line tells them apart.
  if (format === 'ASCII grid' || isAsciiGrid(text)) {
    const a = parseAsciiGrid(text);
    const g = a.grid;
    return {
      fileName, format: 'ASCII grid', surface: g, hUnit: fallback, vUnit: fallback, unitsAssumed: true,
      unitsNote: `A grid file like this does not state its units. ${UNIT_LABEL[fallback]} were assumed; change them if that is wrong.`,
      detail: `Elevation grid, ${n(g.width)} by ${n(g.height)} cells`,
      notes: [
        'The file does not state its units.',
        ...(a.decimated ? [`Large grid: ${n(a.fullWidth)} by ${n(a.fullHeight)} cells in the file, averaged down to ${n(g.width)} by ${n(g.height)} to fit in memory.`] : []),
      ],
    };
  }
  const f = parsePoints(text, o.columnOrder);
  const tin = triangulate(f.points);
  if (!tin.triangles.length) {
    throw new Error(`${n(f.points.length / 3)} points were read from "${fileName}" but they do not form a surface. They may lie along one line, or this may not be a points file.`);
  }
  return {
    fileName, format: 'Points', surface: tin, hUnit: fallback, vUnit: fallback, unitsAssumed: true,
    detail: `${n(f.points.length / 3)} points, triangulated into ${n(tin.triangles.length / 3)} triangles`,
    notes: [
      f.byHeader ? 'Columns matched by name from the header row.'
        : `Columns read as: ${COLUMN_ORDER_LABEL[f.order]}${f.guessed ? ' (a guess; change it if the map looks mirrored or the surfaces do not overlap)' : ''}.`,
      'Point files do not state their units.',
      ...(f.skipped ? [`${n(f.skipped)} lines could not be read and were skipped.`] : []),
    ],
    columnOrder: f.byHeader ? undefined : f.order, text,
  };
}

/** A level design surface: a pad at one elevation over a rectangle given in the existing survey's units. */
export function flatSurface(elevation: number, box: { minX: number; minY: number; maxX: number; maxY: number }, hUnit: LinearUnit, vUnit: LinearUnit = hUnit): LoadedSurface {
  const p = Float64Array.from([box.minX, box.minY, elevation, box.maxX, box.minY, elevation, box.maxX, box.maxY, elevation, box.minX, box.maxY, elevation]);
  return {
    fileName: `Level pad at ${elevation}`, format: 'Flat', surface: makeTin(p, Uint32Array.from([0, 1, 2, 0, 2, 3])),
    hUnit, vUnit, unitsAssumed: false,
    detail: 'A level surface at one elevation over the whole existing survey', notes: [],
  };
}

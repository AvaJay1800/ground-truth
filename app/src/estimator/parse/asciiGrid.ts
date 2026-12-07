// Esri ASCII grids (.asc): a short header, then the elevations row by row, top row first.
//
//   ncols        4
//   nrows        3
//   xllcorner    1000      (or xllcenter)
//   yllcorner    2000      (or yllcenter)
//   cellsize     10        (or dx and dy)
//   NODATA_value -9999     (optional)
//   101 102 103 104
//   ...
//
// GIS and lidar tools write them. They look like text, but they are not a list of points.
import type { GridSurface } from '../surface';

export interface AsciiGridFile { grid: GridSurface; decimated: boolean; fullWidth: number; fullHeight: number; }

const MAX_CELLS = 6_000_000;
const HEADER_KEYS = ['ncols', 'nrows', 'xllcorner', 'xllcenter', 'yllcorner', 'yllcenter', 'cellsize', 'dx', 'dy', 'nodata_value'];

/** True when the text starts the way an Esri ASCII grid does. A points file never opens with "ncols" or "nrows". */
export function isAsciiGrid(text: string): boolean {
  return /^\s*(ncols|nrows)\s+\d/i.test(text.slice(0, 200));
}

export function parseAsciiGrid(text: string): AsciiGridFile {
  // Header: lines of "name value" until the first line that starts with a number.
  const head: Record<string, number> = {};
  let pos = 0;
  for (;;) {
    let end = text.indexOf('\n', pos);
    if (end < 0) end = text.length;
    const line = text.slice(pos, end).trim();
    if (line !== '') {
      const parts = line.split(/\s+/);
      const key = parts[0].toLowerCase();
      if (!HEADER_KEYS.includes(key)) break;
      // Some programs write a decimal comma in the header.
      const value = Number((parts[1] ?? '').replace(',', '.'));
      if (!Number.isFinite(value)) throw new Error(`This grid file's header line "${line}" has no number.`);
      head[key] = value;
    }
    if (end >= text.length) { pos = text.length; break; }
    pos = end + 1;
  }
  const ncols = head.ncols, nrows = head.nrows;
  if (!(ncols >= 1) || !(nrows >= 1) || !Number.isInteger(ncols) || !Number.isInteger(nrows)) {
    throw new Error('This grid file does not say how many columns and rows it has (ncols and nrows).');
  }
  const cellX = head.dx ?? head.cellsize, cellY = head.dy ?? head.cellsize;
  if (!(cellX > 0) || !(cellY > 0)) throw new Error('This grid file does not give a cell size, so distances are unknown.');
  const west = head.xllcorner ?? (head.xllcenter !== undefined ? head.xllcenter - cellX / 2 : NaN);
  const south = head.yllcorner ?? (head.yllcenter !== undefined ? head.yllcenter - cellY / 2 : NaN);
  if (!Number.isFinite(west) || !Number.isFinite(south)) {
    throw new Error('This grid file does not say where its lower-left corner is (xllcorner and yllcorner).');
  }
  if (cellX < 0.01 && Math.abs(west) <= 180 && Math.abs(south) <= 90) {
    throw new Error('This grid is in latitude and longitude. Reproject it to a projected coordinate system (state plane or UTM) so distances are in feet or meters, then load it again.');
  }
  const nodata = head.nodata_value ?? -9999;

  // Large grids are averaged in blocks of k by k cells. Cells left over on the east and south edges are dropped.
  const k = ncols * nrows > MAX_CELLS ? Math.ceil(Math.sqrt((ncols * nrows) / MAX_CELLS)) : 1;
  const width = Math.floor(ncols / k), height = Math.floor(nrows / k);
  if (width < 1 || height < 1) throw new Error('This grid is too narrow to read at a size that fits in memory.');
  const sum = new Float64Array(width * height);
  const count = k > 1 ? new Uint16Array(width * height) : null;
  const data = new Float32Array(width * height).fill(NaN);

  // One pass over the numbers. Rows are counted by position, not by line breaks, which some writers wrap.
  const total = ncols * nrows;
  let read = 0;
  const len = text.length;
  let i = pos;
  while (i < len) {
    const ch = text.charCodeAt(i);
    if (ch === 32 || ch === 10 || ch === 13 || ch === 9) { i++; continue; }
    let j = i + 1;
    while (j < len) { const c2 = text.charCodeAt(j); if (c2 === 32 || c2 === 10 || c2 === 13 || c2 === 9) break; j++; }
    if (read < total) {
      const v = Number(text.slice(i, j));
      if (v !== v) throw new Error(`This grid file has something that is not a number where an elevation should be: "${text.slice(i, Math.min(j, i + 20))}".`);
      const col = Math.floor((read % ncols) / k), row = Math.floor(Math.floor(read / ncols) / k);
      if (col < width && row < height && v !== nodata && v > -1e30 && v < 1e30) {
        const o = row * width + col;
        if (count) { sum[o] += v; count[o]++; } else data[o] = v;
      }
    }
    read++;
    i = j;
  }
  if (read !== total) {
    throw new Error(`This grid file says it holds ${ncols.toLocaleString('en-US')} by ${nrows.toLocaleString('en-US')} cells, which is ${total.toLocaleString('en-US')} elevations, but ${read.toLocaleString('en-US')} were found. The file may be cut short or damaged.`);
  }
  let zMin = Infinity, zMax = -Infinity;
  for (let o = 0; o < data.length; o++) {
    if (count) { if (count[o]) data[o] = sum[o] / count[o]; }
    const v = data[o];
    if (v === v) { if (v < zMin) zMin = v; if (v > zMax) zMax = v; }
  }
  if (!(zMax >= zMin)) throw new Error('This grid file has no elevation values, only no-data.');
  const outCellX = cellX * k, outCellY = cellY * k;
  const originY = south + nrows * cellY;
  return {
    grid: {
      kind: 'grid', data, width, height, originX: west, originY, cellX: outCellX, cellY: outCellY,
      bbox: { minX: west, maxX: west + width * outCellX, maxY: originY, minY: originY - height * outCellY },
      zMin, zMax,
    },
    decimated: k > 1, fullWidth: ncols, fullHeight: nrows,
  };
}

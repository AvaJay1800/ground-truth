import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadSurface, loadSurfaceText } from '../src/estimator/load';
import { isAsciiGrid, parseAsciiGrid } from '../src/estimator/parse/asciiGrid';
import type { GridSurface } from '../src/estimator/surface';

const HEAD = 'ncols 4\nnrows 3\nxllcorner 1000\nyllcorner 2000\ncellsize 10\nNODATA_value -9999\n';
const ROWS = '101 102 103 104\n105 106 107 108\n109 110 111 112\n';

describe('Esri ASCII grid', () => {
  it('reads the header and puts the first row at the north edge', () => {
    const { grid: g, decimated } = parseAsciiGrid(HEAD + ROWS);
    expect([g.width, g.height, g.cellX, g.cellY]).toEqual([4, 3, 10, 10]);
    expect([g.originX, g.originY]).toEqual([1000, 2030]);   // top-left corner: 2000 + 3 rows of 10
    expect(g.bbox).toEqual({ minX: 1000, maxX: 1040, minY: 2000, maxY: 2030 });
    expect(Array.from(g.data)).toEqual([101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112]);
    expect([g.zMin, g.zMax]).toEqual([101, 112]);
    expect(decimated).toBe(false);
  });

  it('turns the no-data value into gaps, and uses -9999 when the header leaves it out', () => {
    const a = parseAsciiGrid(HEAD.replace('-9999', '-1') + ROWS.replace('106', '-1')).grid;
    expect(Number.isNaN(a.data[5])).toBe(true);
    expect(a.data[6]).toBe(107);
    const b = parseAsciiGrid(HEAD.replace('NODATA_value -9999\n', '') + ROWS.replace('101', '-9999')).grid;
    expect(Number.isNaN(b.data[0])).toBe(true);
    expect(b.zMin).toBe(102);
  });

  it('accepts cell centers, separate dx and dy, any letter case, Windows line ends and wrapped rows', () => {
    const centers = parseAsciiGrid(HEAD.replace('xllcorner 1000', 'XLLCENTER 1005').replace('yllcorner 2000', 'YLLCENTER 2005') + ROWS).grid;
    expect([centers.originX, centers.originY]).toEqual([1000, 2030]);
    const oblong = parseAsciiGrid(HEAD.replace('cellsize 10', 'dx 10\ndy 5') + ROWS).grid;
    expect([oblong.cellX, oblong.cellY, oblong.originY, oblong.bbox.minY]).toEqual([10, 5, 2015, 2000]);
    const wrapped = parseAsciiGrid((HEAD + '101 102\n103 104 105\n106 107 108 109 110\n111 112').replace(/\n/g, '\r\n')).grid;
    expect(Array.from(wrapped.data)).toEqual([101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112]);
  });

  it('refuses a file that is short, has no cell size, or is in latitude and longitude', () => {
    expect(() => parseAsciiGrid(HEAD + '101 102 103 104\n105 106 107 108\n')).toThrow(/12 elevations, but 8 were found/);
    expect(() => parseAsciiGrid(HEAD.replace('cellsize 10\n', '') + ROWS)).toThrow(/cell size/);
    expect(() => parseAsciiGrid('ncols 4\nnrows 3\nxllcorner -105.03\nyllcorner 39.82\ncellsize 0.00001\n' + ROWS)).toThrow(/latitude and longitude/);
    expect(() => parseAsciiGrid(HEAD + ROWS.replace('107', 'n/a'))).toThrow(/not a number/);
  });

  it('is told from a points file by its first line, whatever the file is called', () => {
    expect(isAsciiGrid(HEAD + ROWS)).toBe(true);
    expect(isAsciiGrid('1,5000.00,1000.00,101.5,TOPO')).toBe(false);
    expect(isAsciiGrid('Northing,Easting,Elevation\n10,20,1')).toBe(false);
    for (const name of ['dem.asc', 'dem.txt']) {
      const l = loadSurfaceText(name, 'Points', HEAD + ROWS, {}, 'm');
      expect(l.format).toBe('ASCII grid');
      expect(l.surface.kind).toBe('grid');
      expect(l.detail).toBe('Elevation grid, 4 by 3 cells');
      expect(l.unitsAssumed).toBe(true);
      expect(l.unitsNote).toContain('Meters were assumed');
    }
    // A .asc file that really is a list of points still goes to the points reader.
    const pts = loadSurfaceText('shots.asc', 'Points', '0 0 10\n100 0 10\n100 100 10\n0 100 10', {}, 'ft');
    expect(pts.format).toBe('Points');
  });

  it('refuses points that do not form a surface instead of loading an empty one', () => {
    expect(() => loadSurfaceText('line.xyz', 'Points', '0 0 1\n10 0 2\n20 0 3\n30 0 4', {}, 'ft')).toThrow(/do not form a surface/);
  });

  it('averages a very large grid in blocks', () => {
    // 3,000 by 2,500 cells, every cell of row r holding r: blocks of 2 by 2 average to r + 0.5 on even rows.
    const cols = 3000, rows = 2500;
    const lines: string[] = [`ncols ${cols}`, `nrows ${rows}`, 'xllcorner 0', 'yllcorner 0', 'cellsize 1'];
    for (let r = 0; r < rows; r++) lines.push(`${r} `.repeat(cols));
    const { grid: g, decimated, fullWidth } = parseAsciiGrid(lines.join('\n'));
    expect(decimated).toBe(true);
    expect([g.width, g.height, g.cellX, fullWidth]).toEqual([1500, 1250, 2, 3000]);
    expect(g.data[0]).toBe(0.5);
    expect(g.data[10 * 1500 + 7]).toBe(20.5);
    expect(g.bbox).toEqual({ minX: 0, maxX: 3000, minY: 0, maxY: 2500 });
  });
});

describe('an ASCII grid written by GDAL', () => {
  // tests/fixtures/westminster-2013-crop.asc: 40 by 30 cells cut from the 2013 Little Dry Creek lidar surface
  // (app/public/samples/westminster-2013-existing.tif, columns 400 to 439, rows 300 to 329) and written by GDAL 3.12's
  // AAIGrid driver with three decimals. The same cells read through the GeoTIFF reader must agree.
  const buf = (path: string) => { const b = readFileSync(resolve(__dirname, path)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
  it('matches the GeoTIFF it was cut from, cell for cell', async () => {
    const asc = await loadSurface('westminster-2013-crop.asc', buf('fixtures/westminster-2013-crop.asc'), { fallbackUnit: 'm' });
    const tif = await loadSurface('westminster-2013-existing.tif', buf('../public/samples/westminster-2013-existing.tif'));
    const a = asc.surface as GridSurface, t = tif.surface as GridSurface;
    expect(asc.format).toBe('ASCII grid');
    expect([a.width, a.height, a.cellX, a.cellY]).toEqual([40, 30, 1, 1]);
    expect([a.originX, a.originY]).toEqual([t.originX + 400, t.originY - 300]);
    let worst = 0;
    for (let r = 0; r < 30; r++) for (let c = 0; c < 40; c++) {
      worst = Math.max(worst, Math.abs(a.data[r * 40 + c] - t.data[(r + 300) * t.width + c + 400]));
    }
    expect(worst).toBeLessThan(0.001);   // the file keeps three decimals
  });
});

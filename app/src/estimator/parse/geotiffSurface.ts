// GeoTIFF elevation grids: drone photogrammetry and lidar DEMs.
import { fromArrayBuffer } from 'geotiff';
import type { GridSurface, LinearUnit } from '../surface';

export interface GeoTiffFile { grid: GridSurface; hUnit: LinearUnit | null; vUnit: LinearUnit | null; epsg: number | null; decimated: boolean; }

const MAX_CELLS = 6_000_000;

function unitFromCode(code: unknown): LinearUnit | null {
  return code === 9001 ? 'm' : code === 9002 ? 'ft' : code === 9003 ? 'usft' : null;
}

export async function parseGeoTiff(buffer: ArrayBuffer): Promise<GeoTiffFile> {
  const tiff = await fromArrayBuffer(buffer);
  const image = await tiff.getImage(0);
  const keys = (image.getGeoKeys() ?? {}) as Record<string, unknown>;
  if (keys.GTModelTypeGeoKey === 2) {
    throw new Error('This GeoTIFF is in latitude and longitude. Reproject it to a projected coordinate system (state plane or UTM) so distances are in feet or meters, then load it again.');
  }
  const fullW = image.getWidth(), fullH = image.getHeight();
  let origin: number[], res: number[];
  try { origin = image.getOrigin(); res = image.getResolution(); }
  catch { throw new Error('This TIFF has no georeferencing, so its cell size is unknown. Export the elevation model as a GeoTIFF.'); }
  let width = fullW, height = fullH, decimated = false;
  if (fullW * fullH > MAX_CELLS) {
    const k = Math.sqrt((fullW * fullH) / MAX_CELLS);
    width = Math.max(1, Math.floor(fullW / k)); height = Math.max(1, Math.floor(fullH / k));
    decimated = true;
  }
  const raster = await image.readRasters({ samples: [0], interleave: true, ...(decimated ? { width, height, resampleMethod: 'bilinear' } : {}) }) as unknown as ArrayLike<number>;
  const nodata = image.getGDALNoData();
  const data = new Float32Array(width * height);
  let zMin = Infinity, zMax = -Infinity;
  for (let i = 0; i < data.length; i++) {
    const v = raster[i];
    if (v === nodata || !(v > -1e30) || v > 1e30) { data[i] = NaN; continue; }
    data[i] = v;
    if (v < zMin) zMin = v; if (v > zMax) zMax = v;
  }
  if (!(zMax >= zMin)) throw new Error('This GeoTIFF has no elevation values, only no-data.');
  const cellX = Math.abs(res[0]) * (fullW / width), cellY = Math.abs(res[1]) * (fullH / height);
  const originX = origin[0], originY = origin[1];
  const hUnit = unitFromCode(keys.ProjLinearUnitsGeoKey);
  const epsg = typeof keys.ProjectedCSTypeGeoKey === 'number' && keys.ProjectedCSTypeGeoKey < 32767 ? keys.ProjectedCSTypeGeoKey : null;
  return {
    grid: {
      kind: 'grid', data, width, height, originX, originY, cellX, cellY,
      bbox: { minX: originX, maxX: originX + width * cellX, maxY: originY, minY: originY - height * cellY },
      zMin, zMax,
    },
    hUnit,
    vUnit: unitFromCode(keys.VerticalUnitsGeoKey),
    epsg,
    decimated,
  };
}

"""Build the sample project for the estimator: real terrain plus a made-up design.

Existing ground is REAL: a 1,200 by 900 ft window of USGS 3DEP bare-earth
elevation near Parker, Colorado (39.55 N, 104.70 W), requested from The National
Map image service in NAD83 / Colorado Central (US survey feet, EPSG:2232) at
2 ft cells, elevations converted from meters to US survey feet.

The design surface is SIMULATED: a 380 by 240 ft building pad, rotated 18
degrees, set at the median existing elevation under it, with 3:1 side slopes
that run out until they meet existing ground. It is not a real project. It is
written as a LandXML TIN, the format Civil 3D and Trimble Business Center
export, so the sample exercises the same path a real design file takes.

The script also computes cut and fill for the pair with plain NumPy on the 2 ft
grid and stores the result in sample.json. The app's own answer is tested
against it, so the sample doubles as an independent check.

Outputs (app/public/samples/):
  sample-existing-ground.tif   GeoTIFF, EPSG:2232, 2 ft cells, feet
  sample-design-grade.xml      LandXML 1.2 TIN, US survey feet
  sample.json                  provenance and the independent check

Usage:  python pipeline/make_estimator_sample.py
"""
from __future__ import annotations

import json
import sys
import time
from collections import deque
from datetime import date
from pathlib import Path

import numpy as np
import rasterio
import requests
from pyproj import Transformer
from rasterio.transform import from_origin

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw" / "estimator_sample"
OUT = ROOT / "app" / "public" / "samples"

SITE_LONLAT = (-104.700, 39.550)
EPSG = 2232                      # NAD83 / Colorado Central (ftUS)
WIDTH_FT, HEIGHT_FT, CELL_FT = 1200, 900, 2.0
M_TO_USFT = 3937.0 / 1200.0
SERVICE = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage"

PAD_HALF = (190.0, 120.0)        # ft, half-length and half-width
PAD_ROTATION_DEG = 18.0
PAD_OFFSET = (-40.0, 30.0)       # ft, pad center relative to the window center
SIDE_SLOPE = 3.0                 # horizontal : vertical
TIN_SPACING_CELLS = 2            # design TIN vertices every 4 ft


def fetch_existing() -> tuple[np.ndarray, rasterio.Affine]:
    RAW.mkdir(parents=True, exist_ok=True)
    cx, cy = Transformer.from_crs("EPSG:4326", f"EPSG:{EPSG}", always_xy=True).transform(*SITE_LONLAT)
    west, south = round(cx - WIDTH_FT / 2), round(cy - HEIGHT_FT / 2)
    bbox = (west, south, west + WIDTH_FT, south + HEIGHT_FT)
    raw = RAW / "site_3dep_m.tif"
    if not raw.exists():
        params = {
            "bbox": ",".join(str(v) for v in bbox), "bboxSR": EPSG, "imageSR": EPSG,
            "size": f"{int(WIDTH_FT / CELL_FT)},{int(HEIGHT_FT / CELL_FT)}",
            "format": "tiff", "pixelType": "F32", "noData": -9999,
            "interpolation": "RS_BilinearInterpolation", "f": "image"}
        content = b""
        for attempt in range(6):     # the service answers 502/504 now and then
            try:
                r = requests.get(SERVICE, params=params, timeout=300)
                if r.ok and r.content[:4] in (b"II*\x00", b"MM\x00*"):
                    content = r.content
                    break
                print(f"  attempt {attempt + 1}: HTTP {r.status_code}, retrying")
            except requests.RequestException as e:
                print(f"  attempt {attempt + 1}: {type(e).__name__}, retrying")
            time.sleep(5 * (attempt + 1))
        if not content:
            raise SystemExit("the USGS image service did not return a TIFF after six tries; run again later")
        raw.write_bytes(content)
    with rasterio.open(raw) as src:
        elev_ft = (src.read(1).astype(np.float64) * M_TO_USFT).astype(np.float32)
    transform = from_origin(bbox[0], bbox[3], CELL_FT, CELL_FT)
    return elev_ft, transform


def design_surface(existing: np.ndarray, transform: rasterio.Affine) -> tuple[np.ndarray, np.ndarray, float]:
    h, w = existing.shape
    cols, rows = np.meshgrid(np.arange(w) + 0.5, np.arange(h) + 0.5)
    x = transform.c + cols * transform.a
    y = transform.f + rows * transform.e
    cx = transform.c + w * CELL_FT / 2 + PAD_OFFSET[0]
    cy = transform.f - h * CELL_FT / 2 + PAD_OFFSET[1]
    th = np.radians(PAD_ROTATION_DEG)
    u = (x - cx) * np.cos(th) + (y - cy) * np.sin(th)
    v = -(x - cx) * np.sin(th) + (y - cy) * np.cos(th)
    d = np.hypot(np.maximum(np.abs(u) - PAD_HALF[0], 0), np.maximum(np.abs(v) - PAD_HALF[1], 0))
    pad = d == 0
    grade = round(float(np.median(existing[pad])) * 2) / 2      # nearest half foot
    up = np.minimum(existing, grade + d / SIDE_SLOPE)           # cut slope climbs to meet higher ground
    down = np.maximum(existing, grade - d / SIDE_SLOPE)         # fill slope falls to meet lower ground
    design = np.where(pad, grade, np.where(existing > grade, up, down)).astype(np.float32)
    changed = pad | (np.abs(design - existing) > 0.01)
    # Keep only the graded area connected to the pad.
    region = np.zeros_like(changed)
    q = deque(zip(*np.nonzero(pad)))
    region[pad] = True
    while q:
        r, c = q.popleft()
        for rr, cc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= rr < h and 0 <= cc < w and changed[rr, cc] and not region[rr, cc]:
                region[rr, cc] = True
                q.append((rr, cc))
    return design, region, grade


def write_landxml(path: Path, design: np.ndarray, region: np.ndarray, transform: rasterio.Affine, grade: float) -> tuple[int, int]:
    """A TIN with vertices on a regular lattice over the graded region, two triangles per lattice cell."""
    s = TIN_SPACING_CELLS
    h, w = design.shape
    rows = np.arange(0, h, s)
    cols = np.arange(0, w, s)
    inside = region[np.ix_(rows, cols)]
    # Grow by one lattice step so the TIN reaches the daylight line and ties into existing ground.
    grown = inside.copy()
    grown[1:, :] |= inside[:-1, :]; grown[:-1, :] |= inside[1:, :]
    grown[:, 1:] |= inside[:, :-1]; grown[:, :-1] |= inside[:, 1:]
    ids = -np.ones(grown.shape, dtype=np.int64)
    pts = []
    for i, r in enumerate(rows):
        for j, c in enumerate(cols):
            if grown[i, j]:
                ids[i, j] = len(pts) + 1
                e = transform.c + (c + 0.5) * transform.a
                n = transform.f + (r + 0.5) * transform.e
                pts.append((n, e, float(design[r, c])))
    faces = []
    for i in range(len(rows) - 1):
        for j in range(len(cols) - 1):
            a, b, c_, d = ids[i, j], ids[i, j + 1], ids[i + 1, j + 1], ids[i + 1, j]
            if min(a, b, c_, d) > 0:
                faces.append((a, b, c_))
                faces.append((a, c_, d))
    today = date.today().isoformat()
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n')
        f.write(f'<LandXML xmlns="http://www.landxml.org/schema/LandXML-1.2" version="1.2" date="{today}" language="English">\n')
        f.write('  <Units><Imperial areaUnit="squareFoot" linearUnit="USSurveyFoot" volumeUnit="cubicYard" temperatureUnit="fahrenheit" pressureUnit="inHG"/></Units>\n')
        f.write('  <Project name="Ground Truth sample site" desc="SIMULATED design for a demo. Not a real project."/>\n')
        f.write('  <Application name="Ground Truth sample generator" desc="pipeline/make_estimator_sample.py"/>\n')
        f.write('  <Surfaces>\n')
        f.write(f'    <Surface name="Building pad finished grade" desc="SIMULATED: pad at {grade:.1f} ft with {SIDE_SLOPE:g}:1 slopes">\n')
        f.write('      <Definition surfType="TIN">\n        <Pnts>\n')
        for k, (n, e, z) in enumerate(pts, start=1):
            f.write(f'          <P id="{k}">{n:.3f} {e:.3f} {z:.3f}</P>\n')
        f.write('        </Pnts>\n        <Faces>\n')
        for a, b, c_ in faces:
            f.write(f'          <F>{a} {b} {c_}</F>\n')
        f.write('        </Faces>\n      </Definition>\n    </Surface>\n  </Surfaces>\n</LandXML>\n')
    return len(pts), len(faces)


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    existing, transform = fetch_existing()
    design, region, grade = design_surface(existing, transform)
    h, w = existing.shape

    profile = {"driver": "GTiff", "dtype": "float32", "count": 1, "crs": f"EPSG:{EPSG}", "transform": transform,
               "width": w, "height": h, "nodata": -9999.0, "compress": "DEFLATE", "predictor": 3, "tiled": True,
               "blockxsize": 256, "blockysize": 256}
    with rasterio.open(OUT / "sample-existing-ground.tif", "w", **profile) as dst:
        dst.write(existing, 1)
    n_pts, n_faces = write_landxml(OUT / "sample-design-grade.xml", design, region, transform, grade)

    # Independent check on the 2 ft grid, over the graded region only.
    diff = (design - existing).astype(np.float64)
    cell_area = CELL_FT * CELL_FT
    cut_ft3 = float(-diff[region & (diff < 0)].sum() * cell_area)
    fill_ft3 = float(diff[region & (diff > 0)].sum() * cell_area)
    info = {
        "generated": date.today().isoformat(),
        "existing": {
            "file": "sample-existing-ground.tif", "real": True,
            "source": "USGS 3D Elevation Program (3DEP) bare-earth elevation, The National Map image service",
            "url": "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer",
            "place": "near Parker, Colorado", "lonlat": SITE_LONLAT,
            "crs": f"EPSG:{EPSG} NAD83 / Colorado Central (US survey feet)", "cell_ft": CELL_FT,
            "elevation_ft": [round(float(existing.min()), 1), round(float(existing.max()), 1)],
        },
        "design": {
            "file": "sample-design-grade.xml", "real": False,
            "what": f"SIMULATED building pad, {2 * PAD_HALF[0]:.0f} by {2 * PAD_HALF[1]:.0f} ft at {grade:.1f} ft, {SIDE_SLOPE:g}:1 side slopes to daylight",
            "points": n_pts, "triangles": n_faces,
        },
        "independent_check": {
            "method": "NumPy on the 2 ft grid, graded region only, no stripping",
            "cut_yd3": round(cut_ft3 / 27, 1), "fill_yd3": round(fill_ft3 / 27, 1),
            "graded_area_ft2": float(region.sum() * cell_area),
            "max_cut_ft": round(float(-diff[region].min()), 2), "max_fill_ft": round(float(diff[region].max()), 2),
        },
    }
    (OUT / "sample.json").write_text(json.dumps(info, indent=1))
    print(json.dumps(info["independent_check"], indent=1))
    print(f"pad grade {grade:.1f} ft; TIN {n_pts:,} points, {n_faces:,} triangles")
    for p in sorted(OUT.iterdir()):
        print(f"  {p.name}: {p.stat().st_size / 1e3:,.0f} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())

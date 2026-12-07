"""Build the real-world example for the estimator: Little Dry Creek at Westminster Station.

Both surfaces are REAL lidar, read straight from USGS 3DEP 1 m bare-earth
elevation models over Westminster, Colorado:

  Before    CO_SoPlatteRiver_Lot5_2013   collected 2013-10-25 to 2014-05-31
  As built  CO_DRCOG_2020_B20            collected 2020-05-26 to 2021-03-13

Between those flights the City of Westminster and the Mile High Flood District
rebuilt Little Dry Creek beside the commuter rail station: the creek was
realigned, a 2.3 acre pond was dug, and the floodplain was lowered by about
5 feet (City of Westminster, Little Dry Creek project fact sheet).

There is no public design surface for the project. The 2020 survey stands in
for one, so this example measures what was built, not what was planned.

What this script does to the data, and nothing else:
  1. Reads a window of each DEM (same grid, UTM 13N, meters; no resampling).
  2. Measures how the two surveys disagree on ground that did not move
     (gentle slopes, small differences, well away from the project) and
     subtracts that median bias from the 2020 surface.
  3. Clips the 2020 surface to a project area drawn by hand around the visible
     grading south of the rail line, between Lowell and Federal Boulevards.
     That outline is NOT the contract limit; it is where the change is.
  4. Writes both as GeoTIFFs for the app, and an independent NumPy check.

Outputs (app/public/samples/):
  westminster-2013-existing.tif, westminster-2020-asbuilt.tif, westminster.json

Usage:  python pipeline/make_westminster_sample.py
"""
from __future__ import annotations

import json
import sys
from datetime import date
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image, ImageDraw
from rasterio.features import geometry_mask
from rasterio.transform import from_origin
from rasterio.windows import from_bounds

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw" / "westminster"
OUT = ROOT / "app" / "public" / "samples"

BASE = "https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/"
SOURCES = {
    "before": {
        "project": "CO_SoPlatteRiver_Lot5_2013", "collected": "2013-10-25 to 2014-05-31",
        "url": BASE + "CO_SoPlatteRiver_Lot5_2013/TIFF/USGS_one_meter_x49y441_CO_SoPlatteRiver_Lot5_2013.tif",
        "metadata": "https://www.sciencebase.gov/catalog/item/5eaa4e0d82cefae35a22072b",
    },
    "after": {
        "project": "CO_DRCOG_2020_B20", "collected": "2020-05-26 to 2021-03-13",
        "url": BASE + "CO_DRCOG_2020_B20/TIFF/USGS_1M_13_x49y441_CO_DRCOG_2020_B20.tif",
        "metadata": "https://www.sciencebase.gov/catalog/item/620de524d34e6c7e83baa062",
    },
}
CRS = "EPSG:26913"   # NAD83 / UTM zone 13N, meters

# Sample window (west, south, east, north), UTM meters.
WINDOW = (496900, 4407700, 497860, 4408420)
# Project area, drawn by hand around the visible grading south of the rail line.
PROJECT_AREA = [
    (496965, 4408275), (497075, 4408355), (497400, 4408140), (497700, 4407940), (497795, 4407880),
    (497795, 4407790), (497730, 4407765), (497500, 4407765), (497480, 4407880), (497400, 4407975),
    (497240, 4407985), (497150, 4408040), (497040, 4408050), (497030, 4408170), (496965, 4408200),
]
# Stable-ground rules for the survey-to-survey check.
STABLE_MAX_SLOPE_DEG = 3.0
STABLE_MAX_ABS_DIFF_M = 0.5
STABLE_BUFFER_M = 60          # keep this far from the project area and from any change over 1 m


def read_window(key: str) -> np.ndarray:
    RAW.mkdir(parents=True, exist_ok=True)
    cache = RAW / f"ldc_{key}_window.tif"
    w, s, e, n = WINDOW
    if not cache.exists():
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif", GDAL_HTTP_MAX_RETRY="5"):
            with rasterio.open("/vsicurl/" + SOURCES[key]["url"]) as src:
                assert src.crs.to_epsg() == 26913 and abs(src.res[0] - 1) < 1e-6, "expected a 1 m UTM 13N grid"
                win = from_bounds(w, s, e, n, transform=src.transform).round_offsets().round_lengths()
                data = src.read(1, window=win, masked=True).astype("float32").filled(np.nan)
        write_tif(cache, data)
    with rasterio.open(cache) as src:
        return src.read(1, masked=True).astype("float32").filled(np.nan)


def write_tif(path: Path, data: np.ndarray) -> None:
    w, _, _, n = WINDOW
    out = np.where(np.isfinite(data), np.round(data, 3), -9999.0).astype("float32")
    profile = {"driver": "GTiff", "dtype": "float32", "count": 1, "crs": CRS, "transform": from_origin(w, n, 1.0, 1.0),
               "width": data.shape[1], "height": data.shape[0], "nodata": -9999.0, "compress": "DEFLATE", "predictor": 3,
               "zlevel": 9, "tiled": True, "blockxsize": 256, "blockysize": 256}
    with rasterio.open(path, "w", **profile) as dst:
        dst.write(out, 1)


def dilate(mask: np.ndarray, r: int) -> np.ndarray:
    out = mask.copy()
    for axis in (0, 1):
        acc = out.copy()
        for k in range(1, r + 1):
            acc |= np.roll(out, k, axis=axis) | np.roll(out, -k, axis=axis)
        out = acc
    return out


def slope_deg(z: np.ndarray) -> np.ndarray:
    gy, gx = np.gradient(z, 1.0)
    return np.degrees(np.arctan(np.hypot(gx, gy)))


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    before = read_window("before")
    after = read_window("after")
    h, wd = before.shape
    transform = from_origin(WINDOW[0], WINDOW[3], 1.0, 1.0)
    ring = [list(p) for p in PROJECT_AREA] + [list(PROJECT_AREA[0])]
    inside = geometry_mask([{"type": "Polygon", "coordinates": [ring]}], out_shape=(h, wd), transform=transform, invert=True)

    diff = after - before
    big = np.abs(np.nan_to_num(diff)) > 1.0
    stable = (np.isfinite(diff) & ~dilate(inside | big, STABLE_BUFFER_M)
              & (np.abs(diff) < STABLE_MAX_ABS_DIFF_M) & (slope_deg(before) < STABLE_MAX_SLOPE_DEG) & (slope_deg(after) < STABLE_MAX_SLOPE_DEG))
    sd = diff[stable]
    bias = float(np.median(sd))
    nmad = float(1.4826 * np.median(np.abs(sd - bias)))
    lod = 1.96 * nmad
    print(f"stable ground: {stable.sum():,} cells; 2020 minus 2013 median {bias:+.3f} m, NMAD {nmad:.3f} m, level of detection {lod:.3f} m")

    after_adj = after - np.float32(bias)
    asbuilt = np.where(inside, after_adj, np.nan).astype("float32")
    write_tif(OUT / "westminster-2013-existing.tif", before)
    write_tif(OUT / "westminster-2020-asbuilt.tif", asbuilt)

    d = (asbuilt - before).astype(np.float64)
    v = np.isfinite(d)

    def totals(tol: float) -> dict:
        cut, fill = v & (d < -tol), v & (d > tol)
        return {"tolerance_m": round(tol, 3), "cut_m3": round(float(-d[cut].sum()), 1), "fill_m3": round(float(d[fill].sum()), 1),
                "cut_area_m2": int(cut.sum()), "fill_area_m2": int(fill.sum())}

    lowered = d[v & (d < -lod)]
    info = {
        "generated": date.today().isoformat(),
        "name": "Little Dry Creek at Westminster Station",
        "place": "Westminster, Colorado, south of the rail line between Lowell and Federal Boulevards",
        "crs": "EPSG:26913 NAD83 / UTM zone 13N, meters; elevations in meters, NAVD88",
        "existing": {"file": "westminster-2013-existing.tif", "real": True, **SOURCES["before"],
                     "product": "USGS 3DEP 1 meter bare-earth DEM, tile x49y441"},
        "asbuilt": {"file": "westminster-2020-asbuilt.tif", "real": True, **SOURCES["after"],
                    "product": "USGS 3DEP 1 meter bare-earth DEM, tile x49y441",
                    "changes": [f"shifted by {-bias:+.3f} m so it matches the earlier survey on stable ground",
                                "clipped to the hand-drawn project area"]},
        "no_design_file": "No design surface is public for this project. The 2020 survey stands in for it, so the quantities are what was built.",
        "project_area": {"utm": PROJECT_AREA, "area_m2": int(inside.sum()),
                         "how": "drawn by hand around the visible grading; not the contract limit"},
        "survey_agreement": {"stable_cells": int(stable.sum()), "bias_removed_m": round(bias, 3), "nmad_m": round(nmad, 3),
                             "level_of_detection_m": round(lod, 3),
                             "rules": f"slope under {STABLE_MAX_SLOPE_DEG:g} degrees in both surveys, difference under {STABLE_MAX_ABS_DIFF_M} m, "
                                      f"at least {STABLE_BUFFER_M} m from the project area and from any change over 1 m"},
        "independent_check": {"method": "NumPy on the 1 m grid inside the project area", "all_differences": totals(0.0), "beyond_level_of_detection": totals(lod),
                              "median_lowering_m": round(float(-np.median(lowered)), 2), "deepest_cut_m": round(float(-d[v].min()), 2), "deepest_fill_m": round(float(d[v].max()), 2)},
        "public_description": {"text": "The project realigned Little Dry Creek, created a 2.3 acre pond and lowered the floodplain by 5 feet.",
                               "source": "City of Westminster, Little Dry Creek Project Fact Sheet (Mile High Flood District)",
                               "url": "https://www.westminsterco.gov/DocumentCenter/View/6307/Little-Dry-Creek-Project-Fact-Sheet---Mile-High-Flood-District"},
    }
    (OUT / "westminster.json").write_text(json.dumps(info, indent=1))
    print(json.dumps(info["independent_check"], indent=1))
    print(f"project area {inside.sum() / 1e4:.1f} ha; median lowering where cut {info['independent_check']['median_lowering_m']} m ({info['independent_check']['median_lowering_m'] / 0.3048:.1f} ft)")

    # Preview with the outline, to check the hand-drawn area against the change.
    img = np.full((h, wd, 3), 238, np.uint8)
    full = after_adj - before
    for lo, hi, c in [(-99, -3, (13, 79, 148)), (-3, -1.5, (58, 132, 196)), (-1.5, -lod, (160, 200, 233)), (lod, 1.5, (253, 205, 150)), (1.5, 3, (230, 131, 28)), (3, 99, (169, 84, 12))]:
        img[(full >= lo) & (full < hi)] = c
    im = Image.fromarray(img)
    ImageDraw.Draw(im).line([(x - WINDOW[0], WINDOW[3] - y) for x, y in PROJECT_AREA + [PROJECT_AREA[0]]], fill=(214, 21, 111), width=3)
    im.save(RAW / "ldc_project_area_preview.png")
    for p in sorted(OUT.glob("westminster*")):
        print(f"  {p.name}: {p.stat().st_size / 1e3:,.0f} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())

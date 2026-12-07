"""Aerial photos for the estimator's two built-in examples.

Cuts a picture out of USDA NAIP aerial photography for the exact footprint of each
example's existing-ground file, in that file's own coordinate system, so the app can
lay the photo under the cut and fill map without any map projection math of its own.

Source: USDA National Agriculture Imagery Program (NAIP), public domain, read from
Microsoft Planetary Computer's copy. Only the part of each photo that covers the
example is read, not the whole 6 by 6 km tile.

    .venv/Scripts/python pipeline/make_aerial_samples.py

Writes app/public/samples/aerial-*.jpg and app/public/samples/aerial.json.
"""
from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import numpy as np
import rasterio
import requests
from PIL import Image
from rasterio.transform import from_origin
from rasterio.warp import Resampling, reproject

ROOT = Path(__file__).resolve().parent.parent
SAMPLES = ROOT / "app" / "public" / "samples"
STAC = "https://planetarycomputer.microsoft.com/api/stac/v1/collections/naip/items/"
SIGN = "https://planetarycomputer.microsoft.com/api/sas/v1/sign"
AGENT = {"User-Agent": "pipeline-script"}

# Which photo stands on which side of the before-and-after line, and how fine to write it.
# "pixel" is in the units of the example's own coordinate system (meters or US survey feet).
EXAMPLES = {
    "westminster": {
        "ground": "westminster-2013-existing.tif",
        "unit_m": 1.0,
        "unit_word": "m",
        "before": {"item": "co_m_3910516_ne_13_1_20130716_20130917", "pixel": 1.0, "file": "aerial-westminster-2013.jpg"},
        "after": {"item": "co_m_3910516_ne_13_060_20210813", "pixel": 0.5, "file": "aerial-westminster-2021.jpg"},
    },
    "pad": {
        "ground": "sample-existing-ground.tif",
        "unit_m": 1200 / 3937,
        "unit_word": "US survey ft",
        "before": {"item": "co_m_3910427_sw_13_030_20230925_20240104", "pixel": 1.0, "file": "aerial-practice-2023.jpg"},
        "after": None,   # the pad is made up, so nothing was ever built to photograph
    },
}


def fetch_item(item_id: str) -> dict:
    r = requests.get(STAC + item_id, headers=AGENT, timeout=60)
    r.raise_for_status()
    return r.json()


def signed(href: str) -> str:
    r = requests.get(SIGN, params={"href": href}, headers=AGENT, timeout=60)
    r.raise_for_status()
    return r.json()["href"]


def cut_photo(item: dict, crs, bounds, pixel: float) -> np.ndarray:
    """Red, green and blue of the photo, resampled onto a north-up grid over `bounds` in `crs`."""
    west, south, east, north = bounds
    width, height = round((east - west) / pixel), round((north - south) / pixel)
    out = np.zeros((3, height, width), dtype=np.uint8)
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif"):
        with rasterio.open(signed(item["assets"]["image"]["href"])) as src:
            reproject(
                source=rasterio.band(src, [1, 2, 3]),
                destination=out,
                dst_transform=from_origin(west, north, pixel, pixel),
                dst_crs=crs,
                resampling=Resampling.bilinear,
            )
    return out


def main() -> None:
    record: dict = {
        "generated": date.today().isoformat(),
        "source": "USDA National Agriculture Imagery Program (NAIP), natural color",
        "license": "Public domain (US Department of Agriculture)",
        "read_from": "Microsoft Planetary Computer, collection naip",
        "how": "Each photo is resampled (bilinear) onto a north-up grid over the footprint of the example's existing-ground file, in that file's coordinate system.",
    }
    for name, ex in EXAMPLES.items():
        with rasterio.open(SAMPLES / ex["ground"]) as ground:
            crs, b = ground.crs, ground.bounds
        bounds = (b.left, b.bottom, b.right, b.top)
        entry: dict = {"crs": crs.to_string(), "unit_m": ex["unit_m"], "unit": ex["unit_word"], "bounds": [round(v, 3) for v in bounds], "before": None, "after": None}
        for side in ("before", "after"):
            want = ex[side]
            if not want:
                continue
            item = fetch_item(want["item"])
            rgb = cut_photo(item, crs, bounds, want["pixel"])
            if rgb.max() == 0:
                raise SystemExit(f"{want['item']} does not cover {name}")
            empty = float((rgb.sum(axis=0) == 0).mean())
            Image.fromarray(np.moveaxis(rgb, 0, -1)).save(SAMPLES / want["file"], quality=84, optimize=True, progressive=True)
            entry[side] = {
                "file": want["file"],
                "date": item["properties"]["datetime"][:10],
                "item": want["item"],
                "url": item["assets"]["image"]["href"],
                "native_pixel_m": item["properties"].get("gsd"),
                "pixel": want["pixel"],
                "width": rgb.shape[2],
                "height": rgb.shape[1],
            }
            size = (SAMPLES / want["file"]).stat().st_size
            print(f"{name} {side}: {want['file']} {rgb.shape[2]}x{rgb.shape[1]} px, {size / 1024:.0f} KB, photo of {entry[side]['date']}, {empty:.1%} of pixels empty")
        record[name] = entry
    (SAMPLES / "aerial.json").write_text(json.dumps(record, indent=1) + "\n", encoding="utf-8")
    print("wrote aerial.json")


if __name__ == "__main__":
    main()

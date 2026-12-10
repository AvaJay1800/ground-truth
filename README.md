# Ground Truth

**Seeing the invisible change.** A web demo that compares two bare-earth lidar surveys of the valley near Oso, Washington, one flown in the summer of 2013 and one flown on March 24, 2014, two days after the landslide, shows what moved and how much, explains it in plain language, and turns the change into an earthwork plan: trucks, haul routes, weeks, weather.

Forty-three people died at Oso on March 22, 2014. This project is about understanding the ground. It is built to be respectful and factual, and every number in it traces to a source or a stated assumption. See [DATA_SOURCES.md](DATA_SOURCES.md).

Live: `https://daviddonnell.com/demos/ground-truth/` (see Deploy, below).

## Ground Truth Estimator: cut and fill from your own surfaces

The second app in this repo, at `/estimator/`. Load the ground as it is and the ground as designed; get a cut and fill map, quantities with a plus-or-minus, a takeoff grid, a haul plan that shows which cut feeds which fill, a worksheet with every step of the arithmetic, and three reports you can hand to three different people. It runs entirely in the browser. Project files are read on your device and never uploaded.

![Cut and fill plan sheet for Little Dry Creek in Westminster, Colorado, measured from two USGS lidar surveys](docs/img/estimator-westminster.png)

| | |
|---|---|
| One screen, in job order | Seven numbered steps down the left, each with its own drawing: Surfaces, Topsoil and paving, Soil and rock, Balance, Haul, Trucks, Price. Two checks sit under them and can be opened at any point: Section, and Before and after. The open step sits on the right with its own inputs and results. Cut, fill, haul away, bring in, truckloads and cost stay on screen along the bottom. Checked on the practice site with every option on: no step scrolls at 1280 × 720 or larger. |
| Reads | LandXML surfaces (Civil 3D, Trimble Business Center, OpenRoads), GeoTIFF elevation models (drone, lidar), Esri ASCII grids (.asc, from GIS and lidar tools), DXF (3D faces, or points and contours with elevations), and survey point files (PNEZD, XYZ, CSV with headers). Feet, US survey feet or meters. The readers are tested on files made for this project and on one grid written by GDAL. No export from Civil 3D, Trimble Business Center, OpenRoads, drone software or a surveyor has been tried yet. |
| No design yet | Type an elevation and compare the site against a level pad. |
| Method | Both surfaces are sampled at the centers of one grid (1 ft by default on small sites) and the difference, design minus existing, is summed cell by cell. TINs are sampled exactly inside each triangle; grids are interpolated between cell centers. |
| Adjustments | Topsoil strip depth, pavement or slab section below finished grade, a tolerance to ignore, and a surface accuracy that sets the plus-or-minus on every volume. |
| Topsoil respread | A depth and an area for the topsoil that goes back on lawns and planting. The estimate shows stripped against respread, yard for yard, and says whether topsoil is left over or has to be bought. If the design is finished grade, the earthwork stops below the topsoil, so the target is lowered to leave room for it. |
| Over-excavation and rock | Unsuitable ground dug out below the design and replaced with fill, entered as a depth and an area. It adds to the fill to be made and to what leaves the site, so a site can import and export at once. A depth to rock, from the borings, splits the cut into common excavation and rock, each with its own price line. |
| Quantities | Cut, fill, net, graded area, deepest cut and fill in grade-stake notation (C 4.2, F 1.8); a section along any line; balance after compaction, truckloads and working days; cost in dollars from unit prices you enter per yd³ or m³ (none are assumed). |
| Balance the site | One button finds how far the whole design would have to rise or drop for the cut to make the fill after compaction, and shows the design as drawn beside the shifted one. On the practice pad, lowering the design 0.49 ft removes a 2,344 yd³ import. It is a what-if, labeled on the sheet, the reports and the exports, and a number to take to the engineer. |
| Takeoff grid | The site cut into lettered and numbered squares (25 to 1,000 ft, or 10 to 500 m), with cut and fill written in each one. Every counted cell lands in exactly one square, so the squares add up to the totals. |
| Haul plan | Arrows from squares with cut to spare to squares that are short, thicker for more volume, with dashes that travel in the direction of the haul. Each square uses its own cut first; the rest is paired to give the least total volume times distance. Place a gate and earth leaving or arriving is measured to it. |
| Haul by distance | The on-site moves grouped by how far they go (under 100 ft, 100 to 200 ft, and so on). Enter a free haul distance and the earth moved farther is reported as overhaul, in station yards (yd³ × 100 ft) or m³ × 100 m, with a price line if you want one. |
| Before and after | A line you slide across the sheet: existing ground on its left, the design on its right, both shaded and contoured the same way so only the shape of the ground changes. Drag it on the map, use the slider, or press "Sweep across" and it travels on its own. On the two built-in examples it can also be drawn from aerial photos: Little Dry Creek as photographed in July 2013 and August 2021, or the practice site in September 2023, with cut and fill laid over the after side. |
| Worksheet | The whole working on one page, in order: what was compared, cut and fill by depth, adjustments and the plus-or-minus, balance and trucks as numbered arithmetic, the square-by-square table, and the move list. |
| Take it with you | Three styles, each as a PDF, a PNG sheet and a CSV. **Bid summary** for whoever prices the job. **Takeoff worksheet** for whoever checks the numbers. **Haul plan** for whoever moves the earth. |
| Checked | 85 tests, including analytic cases (a pad cut into level ground, a tilted plane that splits into equal wedges), both example sites against an independent NumPy calculation on a different grid (within one percent), the haul plan against a brute-force search of every possible pairing on small cases, the balance against a closed-form answer on a ramp, hand-worked cases for respread, over-excavation, rock and overhaul, where an aerial photo lands on the grid, and an ASCII grid written by GDAL against the GeoTIFF it was cut from, cell for cell. |

![Haul plan for Little Dry Creek: arrows from cut to fill on site, and boxes for the earth that leaves](docs/img/estimator-westminster-haul.png)

Try it without files. Two examples open from the first screen, and the files behind each one can be downloaded there, so you can load them yourself the way you would load your own:

- **A real job: Little Dry Creek, Westminster, Colorado.** Two USGS lidar surveys, one flown before the city and the Mile High Flood District rebuilt the creek beside the commuter rail station and one flown after. No design file is public, so the later survey stands in for the design and the result is what was built: about 331,000 yd³ cut and 78,000 yd³ fill across 44.6 acres. The app labels it "As built" everywhere. How the two surveys were prepared, and what that number does and does not include, is in [DATA_SOURCES.md](DATA_SOURCES.md).
- **A practice site.** Real USGS terrain near Parker, Colorado, and a made-up building pad written as a LandXML TIN, to show a design file against a ground file. The app says on screen, in the report and in the export that the pad is simulated.

![The practice site: a simulated building pad on real terrain](docs/img/estimator-sheet.png)

![The practice site's haul plan: cut on the west side of the pad moves east to the fill](docs/img/estimator-practice-haul.png)

What it does not do yet: read DWG (export LandXML or DXF first), reproject between coordinate systems (both files must share one), honor breaklines in point files, or use a boundary other than where the two surfaces overlap. Haul distances are straight lines between the middle of the cut in one square and the middle of the fill in another; real haul roads are longer, and the plan knows nothing about grades, phasing or what order the work happens in. Estimates are for planning; have a qualified estimator or engineer check before pricing work.

Run it with `cd app && npm run dev`, then open `http://localhost:5173/estimator/`. The examples are rebuilt with `python pipeline/make_westminster_sample.py` and `python pipeline/make_estimator_sample.py`; their aerial photos with `python pipeline/make_aerial_samples.py`.

## Why I built it

I spent years designing software for civil and construction work. Cut and fill, haul cycles and weather days are the daily arithmetic of a job site. I wanted to feel the geospatial side of that arithmetic with my own hands, on real data, before an interview for a product built on photogrammetry, GIS and drone imagery, and to share the build in public. [BUILD_LOG.md](BUILD_LOG.md) has one dated entry per phase with what went wrong and what I learned.

## What it does

| Part | What you can do |
|---|---|
| Before / after | Swipe between the 2013 and 2014 hillshades. Hover for lat/long, both elevations and the change. |
| What changed | A classed change map, blue for loss and orange for gain, gray within the level of detection, hatched where a lake formed. Draw a polygon for cut, fill, net, area and an uncertainty range. |
| 3D | Terrain from either survey with the change colors draped on it. |
| Plan a cleanup | A what-if: clear the SR 530 corridor back to its 2013 grade. Balance, swell and shrink, truck loads, two permitted pits, real road routes, cycle time, fleet and days. Every factor editable, every default sourced. |
| Schedule | A calendar with weekends, shifts, daylight and thirty years of weather. A week chart, a finish date, what-ifs, a climate strip, and a timeline slider that moves the terrain. |
| About this data | Sources, dates, datums, accuracy and limitations in plain language. |

The headline, with the defaults: about 6.5 million cubic yards of hillside came down and about 6.0 million came to rest on the valley floor; clearing the highway corridor would take about 7,100 truckloads and, with eight articulated trucks on ten-hour days from April, finish in early August with about fifteen days lost to rain.

## Layout

```
pipeline/     Python. Fetch, inspect, align, difference, threshold, tile, haul, climate, projection, upload.
app/          Vite + Preact + TypeScript. MapLibre GL, Terra Draw, geotiff.js. Math in src/math, tested.
data/raw/     Downloads (gitignored). data/derived/ holds COGs, tiles, JSON (gitignored, uploaded to R2).
DATA_SOURCES.md   Datasets, dates, datums, units, accuracy, sites, trucks, climate, with citations.
BUILD_LOG.md      Dated build notes, one entry per phase.
```

## Run the pipeline

Windows, Python 3.12. The rasterio wheel bundles GDAL, so nothing else to install.

```bash
python -m venv .venv
.venv/Scripts/python -m pip install -r pipeline/requirements.txt
.venv/Scripts/python pipeline/fetch_data.py          # ~850 MB of DTM tiles from the Washington Lidar Portal
.venv/Scripts/python pipeline/inspect_dems.py        # step 1: CRS, units, resolution, nodata
.venv/Scripts/python pipeline/align_and_diff.py      # steps 2-5: one grid, meters, difference, LoD, lake, COGs, summary.json
.venv/Scripts/python pipeline/fetch_fallback_dem.py  # 10 m USGS grid for terrain edges outside both surveys (3D only)
.venv/Scripts/python pipeline/make_tiles.py          # step 6: terrain-RGB and change tiles, legend.json
.venv/Scripts/python pipeline/haul_prep.py           # what-if cleanup: corridor volumes, pits, routes (calls OSRM once)
.venv/Scripts/python pipeline/climate_prep.py --noaa-station USC00451992   # monthly climate normals, NOAA cross-check
.venv/Scripts/python pipeline/make_projection_tiles.py                      # terrain tiles for the timeline slider
.venv/Scripts/python -m pytest pipeline/tests        # math tests
```

Outputs land in `data/derived/`: three cloud-optimized GeoTIFFs in meters (before, after, difference), a water mask, `summary.json`, `legend.json`, `haul.json`, `climate.json`, and about 2,800 PNG tiles.

## Run the app

```bash
cd app
npm install
npm run dev
```

In development the Vite config serves `../data/derived` at `/data` with HTTP range support, so the browser reads the GeoTIFFs in pieces. Tests: `npx vitest run` (units, UTM, polygon volume, summary text, haul, schedule). Typecheck: `npx tsc -p tsconfig.app.json --noEmit`.

## Deploy

The app is a static build served under `daviddonnell.com/demos/ground-truth/`; the data lives in a Cloudflare R2 bucket.

1. Create an R2 bucket, enable public access (an `r2.dev` URL or a custom domain), and make an API token with object read and write. Copy `.env.example` to `.env` and fill it in.
2. `.venv/Scripts/python pipeline/upload_r2.py` uploads `data/derived` (about 160 MB). Re-runs only send changed files. It also tries to set CORS; an Object Read & Write token cannot, so in that case set this rule once in the dashboard (bucket, Settings, CORS Policy):

   ```json
   [{"AllowedOrigins": ["https://daviddonnell.com", "https://www.daviddonnell.com", "http://localhost:5173", "http://127.0.0.1:5173"],
     "AllowedMethods": ["GET", "HEAD"], "AllowedHeaders": ["Range", "Content-Type"],
     "ExposeHeaders": ["Content-Range", "Content-Length", "Accept-Ranges", "ETag"], "MaxAgeSeconds": 86400}]
   ```
3. `cd app && node scripts/publish.mjs --site <path to the daviddonnell-ai checkout> --data https://<bucket public host>/oso` builds with the production data URL and copies the build into that repo's `demos/ground-truth/`, adding cache and service-worker headers to its `_headers`.
4. Commit and push the site repo. Cloudflare Pages deploys from `main`.

The live app never holds a key: the summary text is a template over the pipeline's JSON, routes were fetched once by the pipeline, and the climate data is a static file.

## Assumptions and limitations, in short

- The level of detection is 0.162 m (0.53 ft), measured on stable ground, larger than the surveys' stated 0.054 m each because of forest and resampling. Smaller changes are shown as none.
- The lake that formed behind the debris is detected as a flat surface at one elevation and kept out of earth volumes. Lidar does not see the ground under it.
- Both surveys are NAVD88 but through different geoid models; a 3 cm bias was measured and removed.
- The cleanup is a teaching scenario. The real reconstruction raised SR 530 on the debris. Sites are the nearest permitted pits; nothing says they were used in 2014.
- Shrink factors, load and dump times, the highway truck's payload and the weather loss rules are assumptions, labeled as such in the app and editable.
- Climate counts come from reanalysis, which runs about 20 percent wetter than the Darrington gauge; the schedule is therefore cautious.
- The timeline interpolates the corridor surface uniformly between the 2014 ground and the 2013 grade. It is a projection, labeled as one.
- Drawing a polygon needs a pointer; everything else is keyboard-accessible. Change classes are also hatched or labeled so color is never the only cue.

Full detail in [DATA_SOURCES.md](DATA_SOURCES.md).

## Credits

Lidar: Puget Sound LiDAR Consortium (2013, flown by Watershed Sciences) and WSDOT (2014, flown by Quantum Spatial), both via the Washington State Department of Natural Resources Lidar Portal. Fallback terrain: USGS 3DEP. Roads: OpenStreetMap. Routing: OSRM. Pits: Washington DNR surface mine permits. Climate: Open-Meteo (ERA5) and NOAA NCEI normals. Basemap: OpenFreeMap. Imagery: USGS The National Map.

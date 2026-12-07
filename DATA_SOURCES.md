# Data sources

Every elevation number in Ground Truth traces back to one of the datasets below. Nothing here is simulated. Where a fact was read from a dataset's own technical report or from the files themselves, the line says so.

Verified 2026-10-19.

## The pair we difference

| | Before | After |
|---|---|---|
| Portal project | Tulalip 2013 | Snohoco Oso A 2014 |
| Flown | April 17 to July 31, 2013 (report, Table 1) | March 24, 2014, two days after the slide (report, Table 1; LAZ header created 2014-03-28, GPS week-seconds fall on a Monday afternoon Pacific time) |
| Collected by | Watershed Sciences, Inc. (WSI) for the Puget Sound LiDAR Consortium | Quantum Spatial, Inc. (QSI) for the Washington State Department of Transportation |
| Product used | Bare-earth DTM, 3 ft grid | Bare-earth DTM, 3 ft grid |
| Native projection (report) | Washington State Plane North, NAD83 (CORS96), US survey feet | Washington State Plane North, NAD83 (2011), US survey feet |
| Vertical datum (report) | NAVD88, GEOID03 | NAVD88, GEOID12A |
| As served by the portal | NAD83(HARN) / Washington South (ftUS), 3 ft cells, float32, LZW, nodata -3.4e38 | same |
| Vertical accuracy (report) | RMSE 0.028 m, 1.96 sigma = 0.054 m, 2,950 RTK check points, open flat ground | RMSE 0.028 m, FVA (1.96 x RMSE) = 0.054 m, 1,113 check points, whole project |
| Point density target | 8 pulses per square meter | 8 pulses per square meter |
| Portal dataset ids | DTM 43, metadata 241, point cloud 292 | DTM 32, point cloud 281 (no metadata file on the portal) |

Level of detection: the stated accuracies combined in quadrature give sqrt(0.054^2 + 0.054^2) = 0.076 m. The pipeline also measures the real disagreement between the two surfaces on 1.1 million cells of flat ground away from the slide: a median bias of +0.030 m (removed) and a robust spread (NMAD) of 0.083 m. 1.96 times that spread is 0.162 m, larger than the stated figure, so **0.162 m (0.53 ft) is the level of detection the app uses**. The extra noise comes mostly from forest floor classification and the portal's resampling, not from the instruments.

Lake: the debris dammed the North Fork Stillaguamish. The pipeline finds the pond as the one elevation (89.3 m NAVD88) that a large flat area of "gain" shares, masks it (133 ha), and reports its rise (3.7 million m³ of water) separately from earth volumes. Earth totals for the study area, above the level of detection: cut 5.00 million m³, fill 4.58 million m³, net -0.42 million m³. The shortfall is plausible: deposit hidden under the lake, bulking and compaction differences, and material carried off by the river between March 22 and 24.

## Other epochs on the portal, kept for later

| Portal project | Flown | What it is | Ids |
|---|---|---|---|
| Snohoco Oso B 2014 | April 2 to 9, 2014 (report) | A clip of the larger Oso Landslide / Stillaguamish River final acquisition. Same QSI report as Stillaguamish 2014. | DTM 595, metadata 599 |
| Snohoco Oso C 2014 | June 2014 (LAZ header created 2014-06-30; flown on a Saturday afternoon, consistent with the June 21, 2014 re-flight NV5 describes). No report on the portal. | Surface after three months of search and debris removal. | DTM 33, point cloud 282 |
| Stillaguamish 2014 | April 2 to 9, 2014 | Whole-river final acquisition for WSDOT, 36,932 acres. | DTM 38, metadata 236 |
| USGS 3DEP WA Western North 2016 | March 17, 2016 to June 6, 2017 | 1 m bare-earth DEM, UTM 10N meters, NAVD88 GEOID03. NVA 0.081 m at 95 percent. Shows the valley after cleanup and the rebuilt SR 530. | The National Map, tile x58y535 |

## Fallback terrain for the 3D view only

Neither lidar footprint fills the study box, and a terrain tile cannot be transparent. `pipeline/fetch_fallback_dem.py` pulls a 10 m grid from the USGS 3DEP image service (The National Map, public domain, current data: at Oso that is the 2016 post-cleanup lidar) and `make_tiles.py` uses it only where neither survey has data. It never enters a difference or a volume. The 2014 terrain additionally borrows the 2013 surface where the March 24 flight has no data; both cases are outside the slide.

## What-if cleanup (Phase 3)

Nothing in this section describes what happened in 2014. It is the scope, the sites and the roads for a teaching scenario.

| Item | Source | Notes |
|---|---|---|
| SR 530 centerline | OpenStreetMap ways tagged `ref=SR 530`, via the Overpass API, fetched 2026-10-19 | Current alignment; the rebuilt highway follows the pre-slide corridor closely. Buffered 30 m each side. |
| Corridor volumes | Phase 1 difference grid, bank measure, above the level of detection, lake excluded | 151,109 m³ of debris on the corridor, 6,369 m³ of ground lost, 35.4 ha |
| Disposal site (what-if) | Washington DNR Active Surface Mine Permit Sites, permit 13154, "PS-D-170 (Boulder Creek)", WSDOT, sand and gravel | Nearest permitted pit east of the slide and owned by the highway agency. No record it was used this way. |
| Borrow site (what-if) | Same register, permit 12814, "Oso Gravel", Green Crow Corp., sand and gravel, 400 acres | Nearest permitted commercial pit west of the slide. |
| Routes | OSRM demo server (router.project-osrm.org), car profile, OpenStreetMap roads, fetched once on 2026-10-19 by `pipeline/haul_prep.py` | 11.5 km / 15 min to disposal, 10.5 km / 17 min to borrow, each way. The app never calls OSRM. |
| Swell | Caterpillar, "Material Density Tables to Help Estimate Earthwork Volumes" (cat.com): loose and bank densities per material; swell = bank ÷ loose | Earth, wet excavated: 2020 / 1600 = 1.26 |
| Shrink | Assumed defaults (0.85 clay, 0.90 mixed earth, 0.95 sand and gravel), editable | Not in the Caterpillar table; marked as assumptions in the panel |
| Cat 745 | cat.com en_US product page: rated payload 41 t, heaped capacity SAE 2:1 26 m³ | |
| Highway dump body | Ox Bodies Stampede product page: 14 to 21 ft bodies, 13.6 to 28.9 yd³ | A 16 ft body with 54 in sides taken as 16 yd³; payload 16 t assumed under Washington axle limits (RCW 46.44) |
| Cycle defaults | Assumptions: 5 min load (2.5 for the highway truck), 2 min dump, 0.8 loaded speed factor, 10 h days, 0.83 efficiency | All editable in the panel |

## Climate (Phase 4)

| Item | Source | Notes |
|---|---|---|
| Daily weather 1991 to 2020 | Open-Meteo Historical Weather API (ERA5 reanalysis), grid point 48.26, -121.91, 141 m, fetched 2026-10-19 | Reanalysis on a roughly 9 km grid, not a gauge. Reduced to monthly means by `pipeline/climate_prep.py` |
| Thresholds | rain day ≥ 2.5 mm (0.1 in), heavy ≥ 12.7 mm (0.5 in), snow day ≥ 1 cm, freezing = daily high ≤ 0 °C | Conventional NWS-style thresholds |
| Cross-check | NOAA NCEI U.S. Climate Normals 1991 to 2020, monthly, Darrington RS (USC00451992), 18 km east in the same valley | Annual precipitation 83 in at the gauge against 100 in in the reanalysis; temperatures within 1 to 3 °C. The reanalysis is used for counts, so lost days lean cautious. |
| Projected terrain | `pipeline/make_projection_tiles.py`: inside the corridor, surface = 2014 + f × (2013 − 2014) at f = 0.2 to 1.0 | A projection for the timeline slider, labeled as such in the app. Never used for any measurement. |

## Estimator real example: Little Dry Creek, Westminster, Colorado

Both surfaces are real. Neither is a design. `pipeline/make_westminster_sample.py` reads them by HTTP range request from the USGS public bucket and writes everything below.

| Item | Source | Notes |
|---|---|---|
| Existing ground, `app/public/samples/westminster-2013-existing.tif` | USGS 3DEP 1 meter bare-earth DEM, project `CO_SoPlatteRiver_Lot5_2013`, tile x49y441. Collected 2013-10-25 to 2014-05-31. Metadata: https://www.sciencebase.gov/catalog/item/5eaa4e0d82cefae35a22072b | Real. A 960 by 720 m window, NAD83 / UTM zone 13N (EPSG:26913), meters, NAVD88. No resampling. |
| As-built surface, `app/public/samples/westminster-2020-asbuilt.tif` | USGS 3DEP 1 meter bare-earth DEM, project `CO_DRCOG_2020_B20`, tile x49y441. Collected 2020-05-26 to 2021-03-13. Metadata: https://www.sciencebase.gov/catalog/item/620de524d34e6c7e83baa062 | Real, with two changes: shifted up 0.085 m (see below) and clipped to the project area. Same grid as the 2013 tile. |
| What was built | City of Westminster, Little Dry Creek Project Fact Sheet (Mile High Flood District): https://www.westminsterco.gov/DocumentCenter/View/6307/Little-Dry-Creek-Project-Fact-Sheet---Mile-High-Flood-District | The city describes a realigned creek, a 2.3 acre pond and a flood plain lowered by 5 feet. Used for context only; no number in the app comes from it. |
| Project area | Drawn by hand, 15 vertices, around the grading visible in the difference south of the rail line between Lowell and Federal Boulevards. 18.0 hectares (44.6 acres). Coordinates are in the script and in `westminster.json`. | **Not the contract limit.** It is where the change is. A different outline gives different totals. |
| Survey agreement | Measured by the script on 100,107 cells of ground that did not move: slope under 3 degrees in both surveys, difference under 0.5 m, at least 60 m from the project area and from any change over 1 m. | The 2020 survey reads 0.085 m lower than the 2013 survey (median). That bias is removed. What is left scatters by 0.043 m (NMAD), so the level of detection at 95 percent is 0.084 m (0.28 ft). The app uses 0.084 m as both the tolerance and the surface accuracy for this example. |
| Independent check, `app/public/samples/westminster.json` | NumPy on the 1 m grid inside the project area, beyond the level of detection: 253,446 m³ cut (331,494 yd³) and 60,053 m³ fill (78,546 yd³). Counting every difference: 254,047 and 60,535 m³. | Calculated. The app reads 331,390 and 78,419 yd³ on its 2 ft grid, and is tested against the check to within 0.2 percent on the 1 m grid and one percent on the 2 ft grid. |

What this example cannot tell you:

- It is not design against existing. There is no public design surface, so there is nothing to say about how closely the work followed the plan.
- The seven years between the flights include everything that happened to this ground, not only the flood project: station-area construction, stockpiles, erosion and deposition in the channel.
- Lidar does not see below water. The pond is measured down to its water surface, so the excavation under it is undercounted.
- The stated vertical accuracy of each survey was not found in the product metadata. The agreement measured on stable ground stands in for it.
- The city's "lowered by 5 feet" is a design description of the flood plain. The median lowering across the cells this example counts as cut is 2.72 m (8.9 ft), because that figure includes the channel and the pond excavation. The two numbers describe different things and are not a check on each other.

## Estimator practice site

| Item | Source | Real or simulated |
|---|---|---|
| Existing ground, `app/public/samples/sample-existing-ground.tif` | USGS 3D Elevation Program bare-earth elevation from The National Map image service, a 1,200 by 900 ft window near Parker, Colorado (39.55 N, 104.70 W), requested in NAD83 / Colorado Central, US survey feet (EPSG:2232), at 2 ft cells; elevations converted from meters to US survey feet. Fetched 2026-12-06 by `pipeline/make_estimator_sample.py`. | Real |
| Design surface, `app/public/samples/sample-design-grade.xml` | Generated by the same script: a 380 by 240 ft pad rotated 18 degrees at 6,142.5 ft (the median existing elevation under it), with 3:1 side slopes run out to existing ground, written as a LandXML 1.2 TIN of 7,924 points and 15,392 triangles. | **Simulated.** Not a real project. Labeled as made up in the app, the report and the exported sheet. |
| Independent check, `app/public/samples/sample.json` | NumPy on the 2 ft grid over the graded region: 9,554.3 yd³ cut, 10,711.1 yd³ fill, 121,344 ft² graded. | Calculated. The app's own answer (9,553 and 10,707 yd³ on a 1 ft grid through the LandXML TIN) is tested against it to within one percent. |

Swell factors and truck figures in the estimator are the same cited values as the Oso cleanup (Caterpillar density tables, Cat 745 specifications, Ox Bodies Stampede range); shrink factors, load and dump times remain labeled assumptions. Unit prices are never assumed. They are entered in dollars per cubic yard or cubic meter (overhaul per station yard), and costs are shown in whole dollars. Nothing is converted between currencies.

## Estimator aerial photos

The before-and-after view can be drawn from aerial photos on the two built-in examples. All three photos are real. They come from the USDA National Agriculture Imagery Program (NAIP), natural color, which is in the public domain, read from Microsoft Planetary Computer's copy (collection `naip`). `pipeline/make_aerial_samples.py` reads only the part of each photo that covers the example and writes everything below. `app/public/samples/aerial.json` records the same facts for the app.

| File in `app/public/samples/` | NAIP photo | Flown | Pixel as flown | Pixel as written |
|---|---|---|---|---|
| `aerial-westminster-2013.jpg` | `co_m_3910516_ne_13_1_20130716_20130917` | 2013-07-16 | 1 m | 1 m, 960 by 720 pixels |
| `aerial-westminster-2021.jpg` | `co_m_3910516_ne_13_060_20210813` | 2021-08-13 | 0.6 m | 0.5 m, 1,920 by 1,440 pixels |
| `aerial-practice-2023.jpg` | `co_m_3910427_sw_13_030_20230925_20240104` | 2023-09-25 | 0.3 m | 1 US survey ft, 1,200 by 900 pixels |

What was done to them: each photo was resampled (bilinear) onto a north-up grid over the exact footprint of the example's existing-ground file, in that file's coordinate system (UTM zone 13N meters for Little Dry Creek, Colorado Central US survey feet for the practice site), then saved as a JPEG. Colors were not changed. Because the photo is already in the example's coordinates, the app places it with a subtraction and a division and does no map projection of its own.

What the photos are not:

- Not the same days as the lidar. At Little Dry Creek the 2013 photo was flown about three months before the first lidar survey began (October 2013), and the 2021 photo about five months after the second one ended (March 2021). The cut and fill drawn over the photo is measured from the lidar, never from the photos.
- Not a survey product. NAIP is made for mapping farm fields. A feature in the photo can sit a little off the lidar, and tall objects lean away from the camera. I did not measure the offset.
- Not an after photo on the practice site. The building pad is made up and was never built, so one photo stands on both sides of the line and the design's cut and fill is drawn over the right side. The app says so on the sheet and in the panel. The photo and the terrain model are from different flights.
- Not available for a visitor's own files. Those stay on the visitor's device, so the app has no location to fetch a photo for and does not try.

## Estimator test file: an ASCII grid written by GDAL

`app/tests/fixtures/westminster-2013-crop.asc` is a test file, not something the app shows. It is real data: 40 by 30 cells (1 m each) cut from the 2013 Little Dry Creek surface, `app/public/samples/westminster-2013-existing.tif`, columns 400 to 439 and rows 300 to 329, written by GDAL 3.12's AAIGrid driver with three decimals. A test reads it through the ASCII grid reader and reads the same cells through the GeoTIFF reader, and the two must agree within 0.001 m. It is there because GDAL writes most of the ASCII grids in the world, so the reader is checked against a file I did not format myself.

## Estimator takeoff grid and haul plan

Nothing here is a new data source. Both are calculated in the browser from the same cell-by-cell difference as the totals, by `app/src/estimator/takeoff.ts` and `app/src/estimator/movement.ts`.

| Item | How it is worked out | Assumption or limit |
|---|---|---|
| Takeoff squares | The compared area is cut into squares, rows lettered north to south and columns numbered west to east. Each counted cell belongs to exactly one square. | Tested: the squares sum to the map totals. Square size is a choice (25 to 1,000 ft or 10 to 500 m; the default aims for about ten squares along the long side). A different size gives a different plan, not different totals. |
| Cut and fill by depth | The same cells, grouped by the depth bands the map is colored by. | Tested: the bands sum to the totals. |
| Fill each square can make | Compacted fill = bank cut × shrink, with the shrink factor of the material selected in the panel. | Shrink factors are the labeled assumptions listed under the Oso cleanup above. One material for the whole site. |
| Moves within a square | A square with both cut and fill uses its own cut first. | Measured from the center of the cut to the center of the fill inside the square, so always shorter than one square. |
| Moves between squares | What is left is paired by solving a transportation problem: the plan with the least total of volume × distance. Solved exactly (successive shortest paths), not by a nearest-neighbor rule. | Tested against a brute-force search on small cases. Distance is a straight line from the centroid of the cut in one square to the centroid of the fill in the other. **Real haul roads are longer.** Grades, obstacles, phasing and equipment are not modeled. |
| Earth leaving or arriving | Whatever the site cannot use or supply itself. The total equals the balance in the panel. | Tested against the balance calculation. Which squares export is the solver's choice and is one of many plans with the same on-site haul. |
| Site gate | A point the user places. Off-site moves are measured to it. | The gate only breaks ties. It carries a small weight (0.001 of a real distance) so it never pulls cut across the site that a nearer fill could use. No gate, no off-site distance: none is assumed. |
| Balance the site | The shift s, added to every design elevation, at which cut × shrink = fill. Raising the design can only reduce cut and add fill, so the answer is found by halving the range between all cut and all fill (`balanceShift` in `app/src/estimator/cutfill.ts`). The result is rounded to 0.01 ft or 1 mm before it is applied, so a few yards can be left over; the app shows them. | Tested against the closed form on a ramp. **A what-if, not a design.** A uniform shift ignores everything a real regrade would change: slopes that tie into existing ground, drainage, utilities, building floor elevations. Uses the one shrink factor of the selected material. Not offered for the as-built example, which has no design to move. |
| Topsoil respread | Volume = respread depth × respread area. A blank area means the whole graded area, and the area can never be more than what was graded. Topsoil left over or to buy = stripped − respread. | Depth and area are the user's. Topsoil is compared yard for yard, with no shrink or swell applied. The app does not know where the landscaped areas are. |
| Earthwork below respread | When the design is finished grade (the default), the earthwork target is lowered everywhere by respread depth × respread area ÷ graded area, a site average. | Tested: on a level fill, earth plus topsoil adds back to the full volume. Because the lowering is spread evenly, the net is close and **the split between cut and fill is approximate** unless topsoil goes back everywhere. Untick the box if the design surface is already subgrade. |
| Over-excavation | Volume = depth × area, both typed in. It is added to the fill to be made (so more bank cut or import is needed, after shrink) and the same bank volume is added to what leaves the site. | Depth and area are the user's, normally from the geotechnical report. Counted as hauled away and replaced yard for yard. **Not located on the map**, so it is not in the takeoff squares or the haul plan, and the plan says so. Same shrink factor as the rest of the site. |
| Rock in the cut | For each cell in cut, the part of the cut deeper than the depth to rock below existing ground as surveyed (the strip depth is added back). Never more than the cut in that cell. | Depth to rock is the user's, normally from the borings. **Treated as one depth under the whole site.** Real rock surfaces are not level. Rock gets its own quantity and price line and is taken out of common excavation; the balance and the truck count still use the one selected material. |
| Haul by distance | On-site moves from the haul plan, grouped by straight-line distance. Band edges are 100, 200, 500, 1,000 and 2,000 ft, or 30, 60, 150, 300 and 600 m. | Tested: the bands sum to the volume reused on site. The band edges are round numbers chosen for reading, not a standard. No equipment is suggested for a band, because I have no source I would cite for the breakpoints. |
| Free haul and overhaul | Overhaul = the sum, over on-site moves longer than the free haul distance, of bank volume × (distance − free haul). Reported in station yards, one cubic yard moved one 100 ft station, or in m³ × 100 m. | The free haul distance is the user's, from the contract or their own pricing. None is assumed, and no overhaul is shown until one is entered. Distances are the same straight lines as the haul plan, so **real overhaul is larger**. Earth leaving or arriving is not included. |

For Little Dry Creek the plan reads: 70 squares of 200 ft, 87,132 yd³ reused on site (26,041 within squares, 61,091 between), average haul 205 ft, longest move 421 ft, 244,258 yd³ bank to haul away. By distance, 4,489 yd³ of that moves under 100 ft, 24,959 moves 100 to 200 ft and 57,684 moves 200 to 500 ft. These describe the two lidar surveys, not how the contractor moved the earth. No record of the real haul was used.

The built-in examples open with every adjustment cleared, so their published numbers do not change with settings left over from another job. On the practice pad, which is a made-up design, typing 2 ft of over-excavation over 30,000 ft² (my numbers, for testing) adds 2,222 yd³ to haul away and raises the import from 2,344 to 4,814 yd³ bank.

## Where the files come from

- Washington Lidar Portal, Washington State Department of Natural Resources: https://lidarportal.dnr.wa.gov. The portal's own page script calls three endpoints (`/project`, `/query`, `/download`); `pipeline/fetch_data.py` uses the same ones with a study-area polygon so only the tiles around the slide are pulled.
- 2013 Tulalip technical report (WSI, November 13, 2013): delivered by the portal as `ger_tulalip_2013_lidar_report.pdf` (dataset 241).
- 2014 Oso Landslide / Stillaguamish River technical report (QSI, May 28, 2014): delivered by the portal as `ger_snohoco_oso_b_2014_lidar_report.pdf` (dataset 599), also at https://pugetsoundlidar.ess.washington.edu/lidardata/proj_reports/Oso_Landslide_Stillaguamish_River_LiDAR_Report.pdf.
- The same 2013 survey is also on NOAA Digital Coast as "2013 PSLC Lidar: Tulalip" (ID 2614), already in UTM 10N meters with GEOID18, point cloud only: https://noaa-nos-coastal-lidar-pds.s3.amazonaws.com/laz/geoid18/2614/index.html. Not used, because the portal's DTM saves building one.
- USGS 1 m DEM and its project metadata: https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/WA_Western_North_2016/ and the `metadata/WA_Western_WA_QL1_LiDAR__2016__B16/` folder beside it.

## Limitations to carry into the app's "About this data" panel

1. **Two geoid models.** Both surveys are on NAVD88, but 2013 used GEOID03 and 2014 used GEOID12A. The models differ by a few centimeters in this part of Washington. The pipeline estimates any remaining systematic offset from stable ground (roads and fields well away from the slide) and reports it next to the level of detection, rather than pretending the two surfaces share a perfect zero.
2. **Resampled by the portal.** Both reports say the deliverables were 3 ft grids in State Plane North. The portal serves them in State Plane South, still at 3 ft. That is at least one resampling before our own. It smooths sharp edges slightly; it does not shift volumes in a measurable way at the scale of this slide, but it is why we do not quote changes below the level of detection.
3. **Bare earth, not surface.** Trees, houses and vehicles are removed by the vendors' ground classification. Under thick forest the ground is less certain than on open ground, so the quoted accuracy (measured on open flat ground) is a best case on the forested slope.
4. **March 24 accuracy was not assessed separately.** The 5.4 cm figure is for the combined March and April project. The March 24 flight was an emergency acquisition flown at 900 m; the report gives no separate check-point statistics for it.
5. **Water.** The debris dammed the North Fork Stillaguamish and formed a lake. Lidar does not return from water, so the difference over the pond is the pond surface, not the debris under it.

# Build log

Dated notes on what was built, what went wrong, what I learned, and one clip-worthy moment per phase.

## 2026-12-10 — A slideshow, three clips and a video for LinkedIn

David asked for things to post that show the estimator to people outside construction. Everything is in `docs/linkedin/` and uses one example, Little Dry Creek.

**Built**

- A ten-page slideshow for a LinkedIn document post, 1080 by 1350 px. `build.mjs` makes the PDF and lists any block of text that ends on a stray word.
- Three animated GIFs recorded from the app itself: the before-and-after line crossing the aerial photos, the five drawings, and the haul arrows with their dashes moving.
- A 19.8 second square video that joins the three, with the words on screen because the feed plays without sound.
- `slideshow-post.md` holds the post copy, the first comment, what is untested and where each number comes from.
- One wording rule across all of it and the app: soil, earth or earthwork. The word David does not want is gone from the app's Topsoil step, the README, the post drafts and this log.

**Problems hit**

- The first video froze for 2.6 seconds and then the line jumped. Edge's live recorder had dropped 78 frames as the sweep began. I had checked ten stills spread over the clip and called it good, and ten stills cannot show a freeze. David saw it on the first play.
- The fix was to stop recording in real time. `player.html` now hands each frame to the browser's H.264 encoder and waits for it, then writes a plain MP4 with every frame exactly 1/30 of a second long. `record.mjs` plays the result back and finds the line on every frame of the sweep.
- The first GIFs were 6 to 13 MB. One shared 255 color palette, and storing only the pixels that changed since the frame before, brought them to 0.6 to 3.4 MB.

**Learned**

- A check has to be able to fail on the fault you are worried about. For motion that means looking at every frame, not a sample.

**Not done**

- None of it has been uploaded to LinkedIn, so the previews there are unseen.
- The wording change in the app is in the source only. The live site keeps the old line until the next publish.

## 2026-12-07 — The estimator on a phone

David opened it on his phone and found three rough spots: the steps were a strip in the middle of the page with no sign that it scrolled, and the start-screen heading rode up into the top bar.

**Built**

- The steps are now a bar fixed to the bottom of the screen on a phone, icon over name, where a thumb reaches them. The open step is marked along its top edge and slides to the middle of the bar.
- A sign that the bar scrolls: a fade and an arrow on whichever side has more steps, and a step cut off at the edge. Tapping the arrow moves the bar along. The scrollbar itself is hidden.
- The panel for the open step now sits right under the drawing, with the totals after it. Before, the totals came between them, so with the steps at the bottom a tap would have changed something off screen.
- Tapping a step after scrolling down brings the drawing and the panel heading back on screen.
- The six layer tabs on the drawing are two rows of three on a phone. They were one row clipped at the edge, so "As built" and "Before / after" could not be reached from the tabs at all.

**Problems hit**

- The heading. The start screen was laid over the sheet and centered in it. On a phone its text is taller than the sheet, and centered text that does not fit spills out of the top as well as the bottom, so the heading landed on the top bar. On a phone the start screen now sets the height of its own box.
- My arrow buttons picked up the step buttons' styles, because `.rail button` outranks `.rail-more`. On the first try they sat at the top of the bar and, worse, would have shown on the desktop. Caught in the first screenshot.
- Legends made only of sentences were empty outlined boxes on a phone, because phone rules hide legend sentences to give the drawing room. Those legends are hidden there now. The same words are in the panel.

**Learned**

- Moving one thing on a phone moves the question of what sits next to it. Putting the steps at the bottom only works if what they change is in view.

**Not done**

- Checked at 390 by 844 and 360 by 640 in a desktop browser set to phone size, with touch on. Not on a real phone.
- On the smallest phones the legend still covers the lower edge of the drawing until you zoom or pan.
- The top bar is three rows on a phone once a job is loaded. Left alone.
- Published to daviddonnell.com the same day (site `f70a468`) and checked there at phone size in a desktop browser: the bar is fixed to the bottom, the heading sits below the top bar, the layer tabs are two rows, and there are no console errors. Still not seen on a real phone.

**Clip-worthy moment**

- None. This is the kind of fix nobody films.

## 2026-12-07 — Aerial photos and grid files go live; a tab icon of its own

**Built**

- Published the aerial photo view and the ASCII grid reader to daviddonnell.com (ground-truth `8943ad0`, site `3c2ad60`).
- Replaced the browser tab icon. It had been the purple lightning bolt from the Vite starter template since the first day. It is now a cross section, which was David's idea: a solid level line for design grade, a dashed line at 45 degrees for existing ground crossing it, a blue wedge where the ground is above grade (cut) and an orange wedge where it is below (fill), on a dark tile. My first try copied the home-screen icons, a blue block under a line and an orange block over it. The section says more: it is the drawing an estimator already knows.
- The home-screen icons redrawn as the same section, so a phone shows what the tab shows. The maskable ones are full squares with the drawing inside the middle 80 percent, and the iOS one is a full square too, because the phone cuts its own shape and paints transparency black.
- `pipeline/make_icons.py` draws every PNG icon. There was no script for them before.
- A 32-pixel PNG of the same drawing for browsers that do not take an SVG icon, and the home-screen icon link on the estimator page, which had been missing.

**Checked on the live site**

- Every new file answers with the right type and size: the script, the stylesheet, `aerial.json` and the three photos.
- Little Dry Creek, Before and after, Aerial photos: July 2013 on the left, August 2021 on the right, cut and fill over the pond and channel. No console errors.
- The live script contains the grid reader.

**Problems hit**

- None with the deploy. The new files were checked with throwaway query strings until six in a row came back right, then by their real addresses, so the home-page fallback was never cached under a new file name.

**Learned**

- A starter template leaves things behind that nobody chose. The tab icon is the first thing a visitor sees of the page and it was someone else's logo for seven weeks.

**Not done**

- The new icons went live later the same day with the phone layout (site `f70a468`).
- On the live site I did not drop a grid file onto the page, open the practice site's photo, or try the exports.
- At 16 pixels the dashes run together into a light diagonal edge. The line and the two wedges still read; the dashes show from 32 pixels up.
- The tab icon is an SVG drawn by hand and the PNGs come from the script. They match now, but a change to one has to be made in the other.
- Not seen on a real phone's home screen.
- Browsers keep tab icons for a long time. A visitor who has been to the page before may see the old one for a while after the new one is published.

**Clip-worthy moment**

- None today. The recording is the clip.

## 2026-12-07 — A grid that was read as three points

David asked whether every file type the estimator accepts had been tested. Checking turned up one that was accepted and read wrong.

**Built**

- A reader for Esri ASCII grids, the `.asc` file that GIS and lidar tools write: a six-line header, then elevations row by row. It handles corner or cell-center origins, separate `dx` and `dy`, a missing no-data line, rows wrapped across lines, and Windows line ends. Grids over 6 million cells are averaged in blocks to fit in memory, the same limit the GeoTIFF reader uses.
- The app tells a grid from a points file by its first line, not its name, so a grid saved as `.txt` works and a `.asc` file that really is a list of points still goes to the points reader.
- Clear refusals where there used to be a wrong answer: a grid cut short ("says it holds 12 elevations, but 8 were found"), a grid with no cell size, a grid in latitude and longitude, and points that do not form a surface.
- 8 new tests (125 in the app). One reads a grid written by GDAL, cut from the 2013 Little Dry Creek lidar, and compares it cell for cell with the GeoTIFF it came from.
- Checked in the running app: the whole 2013 surface written out as a 12.4 MB grid file loaded in about 0.13 seconds and gave the same cut, fill and graded area as the GeoTIFF, to the last digit.

**Problems hit**

- The bug itself. The file picker listed `.asc` and sent it to the points reader. A standard grid loaded with no error as "3 points, triangulated into 0 triangles", with a note that 5 lines were skipped. Nothing on screen said the surface was empty.
- My typecheck output was cut to its last five lines, which were all npm update notices, so for a while I could not say whether it was clean. It was. Now I keep the exit code.

**Learned**

- Listing a file type in the picker is a promise. Every extension on that list needs a test with a file of that kind, not just a test that the name is recognized.

**Not done**

- No file from Civil 3D, Trimble Business Center, OpenRoads, drone software or a surveyor has been through the readers. LandXML, DXF and point files are tested only on files written for this project. The README now says so.
- An ASCII grid does not state its units or its coordinate system. The app assumes the other surface's units and asks the user to check.
- A very large grid is held in memory as text while it is read. I did not test past 7.5 million cells.
- Not published. The live site still reads `.asc` the old way.

**Clip-worthy moment**

- The same patch of creek loaded twice, once from a GeoTIFF and once from a text file of numbers, and the yardage matching to the last digit.

## 2026-12-06 — Before and after, from the air

David asked whether Before and after could show aerial shots of the area with the earthwork over them. It can, for the two built-in examples.

**Built**

- "Drawn from: Shaded ground or Aerial photos" at the top of the Before and after panel. With photos on, the earlier photo is left of the line and the later one right of it, and cut and fill is drawn over the after side at 60 percent. A checkbox takes the cut and fill off so the two photos can be compared bare.
- Little Dry Creek: USDA NAIP photos of July 16, 2013 and August 13, 2021. The creek, the pond and the station plaza are plain to see on the right side and absent on the left.
- Practice site: one NAIP photo, September 25, 2023. The pad is made up and was never built, so the same photo is on both sides and the design is drawn over the right. The sheet and the panel both say so.
- `pipeline/make_aerial_samples.py` cuts each photo to the example's footprint in the example's own coordinate system, reading only that window from the public copy. The three JPEGs come to about 0.9 MB together and load only when the photo view is first opened.
- 8 new tests (117 in the app): where a photo lands on the grid when it matches the grid, when it is larger and in feet, and at a known point; how a photo date is written; and that the overlay is clear outside the graded area and on grade, blue for cut, orange for fill, darker when deeper.

**Problems hit**

- On the practice site the compared grid covers only where the two surfaces overlap, which is smaller than the terrain file the photo was cut to. The photo therefore starts off the grid. Placement works in grid cells from real coordinates, so it comes out with negative offsets and the photo simply shows more of the field than the shaded view does.
- The first version put the "Loading the photos" line and the note for a visitor's own files inside a field, where short screens hide help text until the field has focus. They are plain paragraphs now.
- At Little Dry Creek the drawing still sits small on the sheet when fitted, because the legend and title block take the bottom of the frame. That was already true; a photo makes it more noticeable. Not fixed here. Scroll to zoom.

**Learned**

- Putting the photo into the example's coordinate system in the pipeline, once, keeps projection math out of the browser. The app's whole share is `(west - originX) / cell`.

**Not done**

- The photo view is on screen only. The PNG, the PDF reports and the CSV do not include it.
- Not published. The live site still has the build from earlier today.

**Clip-worthy moment**

- "Sweep across" on Little Dry Creek with photos on: a weedy lot and a ditch in 2013, then the line passes and there is a creek with a pond, with the blue of the cut sitting exactly in the new channel.

## 2026-12-06 — The estimator goes live

David asked for the estimator on daviddonnell.com. It is at `https://daviddonnell.com/demos/ground-truth/estimator/`, built from the `estimator` branch at `ce2bc81` with `app/scripts/publish.mjs` and pushed to the site's repository (`8734c7e`, then `5836d42`). The Oso case study was rebuilt in the same publish and now links to the estimator from its About panel.

**Checked on the live site**

- The estimator opens Little Dry Creek with the same totals as the local build: cut 331,390 yd³, fill 78,419 yd³, 44.6 acres. No console errors.
- All six sample files and the estimator's scripts and stylesheet are served with the right content types.
- The Oso page loads and draws its map.

**Problems hit**

- The site answers a missing file with its home page and a 200, and `_headers` marks everything under `/demos/ground-truth/assets/` as cacheable for a year. I requested the new main script while the deploy was still rolling out, so Cloudflare cached the home page under that script's address and the Oso page could not start. The fix was a second push that renames the script (`main-BRCq8Vea-2.js`), which gives it an address the cache had never seen. The rename is by hand in the site's repository; the next publish replaces it.

**Added after the first publish**

- Link preview images, 1200 × 630, so a pasted link shows a picture. The estimator's is the Little Dry Creek plan sheet beside the product name (`app/public/og-estimator.jpg`), made from `docs/img/estimator-westminster.png`. The Oso page's is a screenshot of the live page (`app/public/og-oso.jpg`).
- Each page's script now builds to a name ending in `-b`, set in `vite.config.ts`. A script that has not changed would otherwise build to the address the cache had already spoiled.
- A Ground Truth Estimator card on the site's home and work pages, in the place of the Contractor Quote Builder card. The quote builder page itself is still at its address.

**Learned**

- After a push, do not request a new asset's real address until the deploy has finished. Check with a throwaway query string first (`?probe=1`), which the cache stores separately, and only then load the page.

## 2026-12-06 — One screen, in job order

Three features in one afternoon made the left panel a long scroll. David asked whether everything could fit on one screen, with tools on the left or top and a contextual window on the right, and wanted to sort it by grouping first. We did a card sort: 49 cards, each marked as something you set, read or click. He chose job order for the tools so a new user can follow it.

**Built**

- A rail of seven steps down the left, numbered in the order the work is done: Surfaces, Topsoil and paving, Soil and rock, Balance, Haul, Trucks, Price. A section check sits under them. Each step shows one line of what is set there now.
- One contextual panel on the right: only the open step's inputs, with that step's own results under them, and Back and Next at the bottom.
- A totals strip along the bottom that never leaves the screen: cut, fill, net, haul away, bring in, truckloads, cost, graded area, deepest cut and fill.
- Examples and Export moved to menus in the top bar.
- Opening Haul puts the haul plan on the sheet. Leaving it for an earlier step goes back to cut and fill.
- On a phone the order is sheet, totals, steps as a row of tabs, then the open step.
- Dollar signs on Price. David asked whether the bare numbers were USD, and what "Excavate rock" was priced against. Each price box now reads "$ ... per yd³" (or per m³), overhaul reads "per sta. yd", and every cost on the panel, the totals strip, the worksheet and the reports carries a dollar sign. One formatter writes all of them. 1 new test (109 in the app).
- A drawing for each step, in ink only, where the circled number used to be. The number now sits beside the step's name, in the rail and in the panel heading. The rail went from 164 to 190 px so "2 Topsoil and paving" stays on one line.

- Before and after, added the same day at David's request, first as step 8. He then moved it under Section: both are checks you can open at any point, not steps of the estimate, so neither has a number. It is a line you slide across the sheet with existing ground on its left and the design on its right. It can be dragged on the map, moved with a slider, or sent across on its own with "Sweep across". 4 new tests (108 in the app).

**Problems hit**

- The first before-and-after would have used the app's two existing relief drawings. They are styled differently on purpose (cool gray, and a warmer washed-out sheet for the design), so sliding the line would have changed the tone of ground that never moved. Both sides now use one style, and a test checks that pixels outside the graded area are identical on both.
- The draft from the card sort had six tools. Two things broke it when I sized the panels. "Trucks and price" was about 1,000 px tall, so it became two steps. And the material's shrink factor was sitting in step six while Balance, in step four, depends on it. Material moved to a step of its own with the other things that come from the geotechnical report: over-excavation and depth to rock.
- With every option on, five of the eight steps overflowed a 1366 × 768 screen by 35 to 200 px. The help text under each field was most of it. On short screens the help for a field now shows while you are in that field, and the long notes fold behind a one-line summary. Tall screens still show all of it.
- Jumping from Price back to Topsoil left the haul plan on the sheet, because the rule only looked at the step being left. It now looks at what is on the sheet.

**Learned**

- The panel was scrolling because it held three kinds of things in one column: what you set, what you read, and what you export. Separating those was the fix. Shrinking type would not have been.
- Job order is also a dependency order. Every step uses only what the steps above it decided, which is why the material had to move up.
- Measure the fit; do not eyeball it. A script opened each step at three screen sizes and compared the content height with the room. That found the five overflows in a few seconds.

**Clip-worthy moment**

Type 2 ft of over-excavation in step three and never look away from the bottom of the screen: haul away goes from 0 to 2,222, bring in from 2,344 to 4,814, truckloads from 227 to 680, all at once, while the map above does not change.

**Assumed**

- "One screen" was checked at 1440 × 900, 1366 × 768 and 1280 × 720 on the practice site with every option on. A file whose units had to be guessed adds a warning to Surfaces, and that case can still scroll on the smallest of the three.
- Phones scroll. The request was for the web version.
- Before and after shows shape, not amount. The cut and fill colors are on the other layers; this one is two shaded surfaces and nothing else.

## 2026-12-06 — Topsoil respread, over-excavation and rock, haul by distance

David picked three more gaps from the same list: topsoil that goes back on, haul grouped by distance with free haul and overhaul, and over-excavation and rock as their own lines. The paid takeoff tools all have them. I did not find numbers on how much estimators value each one, only that they are standard and that the estimating guides warn about leaving them out.

**Built**

- Topsoil respread: a depth and an area. The estimate shows stripped against respread and says whether topsoil is left over or has to be bought. With "the design is finished grade" ticked, the earthwork target drops to leave room for the topsoil.
- Over-excavation: a depth and an area of unsuitable ground dug out below the design and replaced. It adds to the fill to be made and to what leaves the site.
- Depth to rock: splits the cut into common excavation and rock, with a price line for each.
- Haul by distance: the on-site moves in bands, a free haul distance, and overhaul in station yards or m³ × 100 m, with an optional price.
- All of it on the panel, the worksheet, the three reports and the summary CSV.
- 18 new tests (104 in the app, 64 of them for the estimator).

**Problems hit**

- The typecheck command I had been running, `tsc -p .`, checks nothing in this project. The root config only points at two other configs. It printed nothing and exited clean while a missing import sat in `actions.ts`, and the first click on "Open the practice site" threw. The real check is `tsc -b`, which the build already runs.
- A site with over-excavation hauls away and brings in at once. The panel was written to show one or the other, so one of the two figures was hidden until the summary was reworked.
- The haul plan said "Brought in: 3,977" while the balance said 6,446. Both were right: the plan only knows about earth it can place on the map, and over-excavation has no location. The plan now carries a line for what is not on it.
- Opening Little Dry Creek after working on another job kept that job's strip depth and rock depth, so the example no longer showed its published 331,390 yd³. The built-in examples now clear every adjustment when they open.
- After several edits the worksheet still showed the old balance table. The dev server had kept stale modules. Reload before trusting the screen.

**Learned**

- Respread is a question about which surface the engineer drew. If it is finished grade, the earthwork stops below the topsoil. If it is subgrade, respread is only a quantity to buy or stockpile. The app has to ask, so it is a checkbox with the plain reason next to it.
- Without knowing where the lawns are, the honest way to lower the target is a site average. That gets the net right and the cut and fill split only roughly, and the panel says so.
- Station yards are yards times stations of 100 ft. Overhaul only means something once someone states the free haul, so the app shows none until a distance is typed.
- I left out "use a dozer under 300 ft, scrapers beyond" hints. Every source gives different breakpoints and I could not cite one.

**Clip-worthy moment**

Practice site, 2,344 yards to bring in and nothing leaving. Type 2 ft of over-excavation over 30,000 ft² under the pad. The summary now reads haul away 2,222 and bring in 4,814, and the truck count goes from 227 loads to 680. Bad ground under a pad triples the trucking, and the cut and fill map did not change at all.

**Assumed**

- Topsoil is compared yard for yard, with no shrink or swell.
- The lowering for respread is the same everywhere on the site.
- Over-excavated ground all leaves the site and is replaced with the same material as the rest of the fill. It is not on the map.
- Rock lies at one depth below existing ground under the whole site. It is priced separately but trucked and balanced as the selected material.
- Overhaul uses straight-line distances between squares and leaves out earth that crosses the gate.
- The depths, areas and free haul used in the checks above are mine, for testing on a made-up pad. They are not from a real job.

## 2026-12-06 — Balance the site

After the haul plan I looked at what the paid takeoff tools offer that this one did not, and asked David which gap to close first. He picked the smallest: tell me how far to move the design so the earthwork balances.

**Built**

- `balanceShift` in `cutfill.ts`: the amount to raise or lower the whole design so that cut times shrink equals fill.
- A "Balance the site" section in the panel: one button, a box to type your own shift, and a table with the design as drawn beside the shifted one.
- The shift is carried everywhere as a what-if: the title block, all three reports, the worksheet, the summary CSV, and the exported file names.
- For a level pad it also gives the pad elevation that balances.
- 8 new tests (86 in the app), including a ramp where the answer has a closed form.

**Problems hit**

- The first version added the shift to the gridded design, which is stored as 32-bit numbers. At an elevation of 6,140 ft those numbers step by about 0.0004 ft, so the shift landed slightly off and the "as drawn" column read 9,552 where the panel had said 9,553 a moment before. One yard, and nobody would lose money on it, but two numbers for the same thing on one screen is how you lose a reader. The shift now goes into the subtraction in full precision.
- A level difference (design a constant distance from the ground everywhere) returned zero. The search range collapses to a point in that case, and the point is the answer.
- A balanced site hauls two truckloads, and the report said "about 0.0 working days."

**Learned**

- The search is simple because the problem is one-directional: raise the design and cut can only go down, fill can only go up. No calculus, just halving a range a few dozen times.
- Rounding the answer to a hundredth of a foot leaves 17 yd³ on the practice pad. The app shows the 17 and says why, which is better than showing a tidy zero for a shift nobody could stake.
- The paid tools carry the same warning this one does. Trimble's help says a raised pad means redesigning what ties to it.

**Clip-worthy moment**

Practice site, haul plan on. Dashed boxes in the corner add up to 2,344 yards that have to come in by truck. Click "Find the balance." The pad drops 0.49 ft, the boxes disappear, and every arrow on the sheet is soil that was already on site.

**Assumed**

- Every design elevation moves by the same amount. Tie-in slopes, drainage and utilities are not redesigned.
- One shrink factor for the whole site, the one for the material selected.
- Balance means the cut makes the fill. It says nothing about whether the cut is suitable to use as fill.

## 2026-12-06 — Where the soil goes: takeoff grid, haul plan, worksheet, three reports

A cut and fill total tells you how much. It does not tell you where it goes. David asked for a map of earth moving across the site, the whole working on screen, and three ways to hand the estimate over, the way a contractor would want to read it.

**Built**

- `takeoff.ts`: the compared area cut into lettered and numbered squares, with cut, fill and the centroid of each inside every square. Squares sum to the map totals.
- `movement.ts`: the haul plan. Each square uses its own cut first. What is left is a transportation problem, cut squares to fill squares, solved exactly for the least total volume times distance. One off-site node takes the surplus or supplies the shortfall.
- Two new layers on the sheet, "Takeoff grid" and "Haul plan." The haul arrows are thicker for more volume and carry dashes that travel in the direction of the haul (off when the system asks for reduced motion).
- A site gate you place by clicking. Earth leaving or arriving is drawn to it and measured to it.
- A "Worksheet" view: six numbered steps from the two files to the trucks, including the balance as line-by-line arithmetic, the square-by-square table and the move list.
- "Take it with you": bid summary, takeoff worksheet and haul plan, each as a PDF, a PNG sheet and a CSV. The squares CSV carries the center of each square in the file's own coordinates.
- Download links for the example files on the first screen, so anyone can load them the way they would load their own.
- 17 new tests (78 in the app).

**Problems hit**

- "Longest move NaN ft." I was turning a formatted string back into a number, and `Number("1,240")` is not a number. It worked on every test site under 1,000 ft. Fixed with a function that returns the number before it is formatted, and a test above 1,000.
- The first gate made the plan worse. With a gate in the southeast corner, the solver sent cut from the far end of the site to fill near the gate, because that shortened the export trips, and the average on-site haul went from 205 to 382 ft. A contractor balances the site first and exports what is left. The gate now only breaks ties, and a test holds the on-site haul fixed whether or not a gate is placed.
- My first solver draft had no proper end node and would have picked the wrong fill square on some inputs. I caught it reading the code, before it ran. The test that guards it now is a brute-force search of every pairing on small random sites.
- On a site that mostly exports, the lines to the gate buried the on-site moves. They are now thin, dashed and drawn underneath.
- The exported takeoff sheet came out with empty squares: the lettering threshold was tuned for the screen and just missed at export scale.

**Learned**

- Nearest-pair matching is not the least-haul plan. One of the tests is a small trap where taking the closest pair first costs more overall. The exact method costs nothing noticeable at 70 squares.
- A number that leaves the app in a CSV needs its units in the header, including the coordinates. "Easting" alone does not say feet or meters.
- Three readers want three documents. The estimator wants the range and the cost, the checker wants every square, the superintendent wants a map with arrows and a short list. Same numbers, different first page.

**Clip-worthy moment**

Open the practice site and click "Haul plan." The west half of the pad is blue, the east half is orange, and a field of arrows runs west to east with dashes sliding along them. Then open Little Dry Creek: short arrows where the creek's own cut built the embankments beside it, and a line of boxes down the corridor marking 244,258 cubic yards with nowhere on site to go.

**Assumed**

- Haul distance is a straight line between the centroid of the cut in one square and the centroid of the fill in another. Real haul roads are longer.
- One material, so one shrink factor, across the whole site.
- The plan is the cheapest pairing for the finished job. It knows nothing about phasing, grades or what is dug first.
- For Little Dry Creek the plan describes the two surveys. It is not a record of how the earth was moved.

## 2026-12-06 — A real job for the estimator: Little Dry Creek, Westminster

The practice site has a pad I made up. David asked for something real and local. Little Dry Creek beside Westminster Station was regraded between two public lidar flights, so the before and after are both on the USGS shelf.

**Built**

- `pipeline/make_westminster_sample.py`: reads a 960 by 720 m window of two USGS 3DEP 1 m DEMs (flown 2013 to 2014 and 2020 to 2021) straight from the public bucket by range request, measures how the surveys disagree on ground that did not move, removes that bias, clips the later survey to a hand-drawn project area, and writes both as GeoTIFFs with an independent NumPy check.
- A second entry on the estimator's first screen, "Open a real job: Little Dry Creek." It loads the two surveys, sets the tolerance and the surface accuracy to the measured level of detection, and renames "Design" to "As built" in the panel, the title block, the section chart and the report.
- One new test (61 in the app): the app's totals against the independent check, on the native 1 m grid and on the 2 ft grid a US user gets.

**Problems hit**

- The first window I cut missed most of the project and reported 66,000 yd³ of cut. Looking at the difference image, not the number, showed the grading running off the edge. The bounded project area gives about 331,000 yd³.
- Differencing the whole window counts every roof edge, parking lot and tree the two bare-earth models disagree on. The project area exists to keep that noise out, and it is drawn by hand, so it is documented as a choice and not a boundary of record.
- The two surveys sit 0.085 m apart on flat, unchanged ground. Across 18 hectares that offset alone is about 15,000 m³ of earth that never moved.

**Learned**

- Before comparing two surveys, compare them where nothing happened. The bias and the scatter on stable ground are the real accuracy figures, and they came from the data when the metadata did not give them.
- A public before-and-after pair is not a design and an as-built. Calling the second surface "As built" in every label keeps the example honest about what kind of number it is.
- The city says the flood plain was lowered by 5 feet. The median lowering across the cells counted as cut is 8.9 ft, because that includes the channel and the pond. Those describe different things, so the app shows the measurement and the docs give the city's sentence as context, not as a check.

**Clip-worthy moment**

Click "Open a real job" and a creek corridor appears in blue where the flood plain was dug out, with the new embankments in orange beside it, and 331,390 cubic yards in the title block. A section line across the valley shows the 2013 ground as a dashed line sitting up to 17.7 ft above the 2020 ground.

**Assumed**

- The hand-drawn project area, 18.0 ha, is where the project's grading is. It is not the contract limit.
- The 2020 survey is shifted by a single constant. Any tilt between the surveys is not modeled.
- Level of detection is 1.96 times the NMAD on stable ground (0.084 m), applied the same everywhere, including slopes where lidar is less certain.
- The pond counts only to its water surface.

## 2026-12-06 — Ground Truth Estimator: bring your own surfaces

The Oso demo answers "what changed here." The question a contractor asks is "what changes on my site." This entry turns the engine into a tool: load an existing-ground file and a design file, get the cut and fill map.

**Built**

- A second page in the same Vite app, `/estimator/`, sharing the units, haul and soil modules with the Oso demo.
- Readers for the four ways surfaces actually travel: LandXML TINs (string-scanned, not DOM-parsed, so large files do not triple in memory), GeoTIFF grids, ASCII DXF (3D faces, or points and contours triangulated), and survey point files with column-order detection. A level pad at a typed elevation stands in when there is no design yet.
- One comparison grid in meters. TINs are sampled with barycentric weights at cell centers; DEMs bilinearly. Units are converted per file on the way in, with the US survey foot kept distinct from the international foot.
- Quantities with a plus-or-minus from a stated surface accuracy, topsoil stripping, a slab or pavement section, grade-stake notation for depths, a cross-section tool, balance after compaction, truckloads, working days, and cost from unit prices the user enters.
- A plan sheet as the interface: drawing border, legend, title block with scale bar and north arrow. The same sheet exports as a PNG and leads the printed report.
- A sample site so anyone can try it: real USGS terrain near Parker, Colorado, and a simulated building pad written as LandXML.
- 20 new tests (60 in the app now). Analytic cases plus the sample, which agrees within one percent with an independent NumPy calculation on a different grid.

**Problems hit**

- The USGS image service answers 502 and 504 now and then; the sample script retries.
- DXF reading started one line late, so every code and value were swapped. Two tests caught it before the UI existed.
- The legend and title block sat on top of the drawing in a small window. The fit now measures them and keeps the drawing clear, and a phone-width sheet drops the title block.
- A points file matched by its header row described itself with the wrong column order. Found by loading one in the browser, not by a test; there is a test now.

**Learned**

- Formats are the product. The math is a subtraction; the work is LandXML's northing-first points, faces flagged invisible, DXF contours that carry elevation in group 38, GeoTIFFs that state horizontal units but not vertical ones.
- Bank net and what you truck are different numbers. The sample is short 1,155 yd³ in bank measure but needs 2,344 yd³ imported once fill is compacted at 0.90. Showing both, with the reason, is the useful part.
- Say what was assumed at the moment it matters. A file with no stated units gets a highlighted selector and a sentence, and the no-overlap error prints both extents and names the two likely causes.

**Clip-worthy moment**

Drop a LandXML design on top of a drone surface and in about a second there is a plan sheet: blue where the pad cuts in, orange where it fills, 9,553 and 10,707 cubic yards in the title block, and a section line you can drag across it. Nothing left the browser.

**Assumed**

- Both files share one coordinate system; the tool does not reproject.
- The comparison boundary is where the two surfaces overlap, which for a design TIN is its grading limit.
- Default surface accuracy is 0.1 ft, a typical drone or RTK figure, shown and editable.
- Truck capacity and payload are typical published values, shown beside the result so they can be checked against a real fleet.

## 2026-10-20 — Onboarding, after the first real test

David's first look found two things: he could not find how to draw, and the timeline did not seem to work. Drawing worked; it was three steps away with no cue on the map. The timeline worked; it hid the change colors while scrubbing and the flat deposit's hillshade barely moved, so the map looked broken. Both were feedback problems, and both are the kind a first-time user hits before anything else.

**Built**

- A map toolbar on the left edge: Draw, Clear, Help. Tools that act on the map live on the map.
- In-draw guidance: crosshair cursor, a pill that follows the pointer and says what the next click does ("Click to place the first corner", then "Click to add a corner, or click the first corner to finish", always "Esc cancels"), Escape to cancel, and the Measure results opening when the shape closes.
- A help toggle. Numbered coach marks on the swipe handle, the view switch, the draw tool, the tabs and the timeline. On by default for a first visit, remembered per device, and the "?" turns them off and on. Tooltips on every control.
- A first-visit card, "Three things to try", with "Show me with hints", "Jump to drawing" and "Just explore". Reopenable from About this data.
- Timeline feedback: `make_projection_tiles.py` now also cuts a change map per step, so the orange thins inside the corridor as the slider moves instead of disappearing; a play button runs the weeks over eight seconds; a "Projection" tag sits over the map with the week and date while scrubbing.

**Problems hit**

- My first attempt to reproduce the draw bug failed because the browser pane's emulated viewport scaled pointer events; in a native viewport it drew fine. Reproduce in the real thing before concluding.
- Windows' application control policy started blocking the native DLL in shapely mid-session. The projection script only used it to project one polygon, so it now does that with pyproj on plain GeoJSON. `haul_prep.py` still needs shapely for the corridor buffer; its output is already saved.

**Also built, same day: naming and progressive disclosure**

- Tabs are tasks now: Measure, Plan, Schedule, Sources. The schedule's controls are "Work variables" and the comparison table is "Compare changes", which was David's own note on the screenshot.
- Plan leads with three numbers (debris to remove, truckloads, working days) and one sentence; the six steps became folds whose summary line shows the choice in use ("Cat 745 articulated haul truck, 25.6 m³ a load"). Schedule leads with the finish date and the chart; work variables and weather rules fold away the same way; the climate strip stays visible because it is the explanation, and its sourcing folds.

**Learned**

- When a projection hides the measured thing, the user reads it as a bug. Show the projected version of the same layer instead.
- Coach marks have to live in the component they describe, or they end up under a panel.
- A fold that shows its current value when closed is the whole trick: the expert sees every assumption at a glance, the non-expert never has to open one.

## 2026-10-19 — Phase 5: polish and publish

**Built**

- Field view on phones: opens on the change map with the summary at the top and the details sheet tucked to a handle; the legend sits over the map; 3D is a tap away but not the default. The sheet carries the four tabs.
- Accessibility: every control is a real button, input or select with a label; the swipe handle is a keyboard slider; tabs are a tab list; hover readouts are live regions; the water class is hatched and every legend class is labeled, so color is never the only cue; focus rings on everything; reduced-motion shortens the camera moves; forced-colors keeps the swatches. Drawing a polygon still needs a pointer, and the README says so.
- Performance: Terra Draw and geotiff.js now load on first use, which takes them and the raster decoders out of the first paint. The first load is MapLibre, Preact and the app, about 360 KB gzipped, plus the basemap and terrain tiles in view. No raster is ever loaded whole.
- PWA: a web manifest, generated icons, and a small hand-written service worker that caches the app shell and never touches data or range requests. No plugin added.
- README rewritten: what, why, how to run the pipeline and the app, deploy steps, assumptions and limitations, credits.
- Deploy tooling: `pipeline/upload_r2.py` (boto3 against R2's S3 API, incremental, sets CORS) and `app/scripts/publish.mjs` (production build with the R2 data URL, copied into the live site's repo with cache and service-worker headers).

**Problems hit**

- A mobile CSS rule I added landed before the one it was meant to replace, so the legend kept its old place. Cascade order, not specificity.
- The desktop app's preview launcher still points at the old portfolio project; Vite was run directly for verification throughout.

**Learned**

- Code splitting by intent works better than by size: nobody needs the TIFF decoders until they hover or draw, so that is when they arrive.
- A service worker for a demo should cache the shell and nothing else. Caching tiles or GeoTIFF ranges would make the numbers stale the first time the pipeline reruns.

**Clip-worthy moment**

On a phone, the first screen is the sentence, the change map and a legend. Everything a superintendent needs in the field, and the whole spreadsheet is one tap down.

**Assumed and pending**

- Hosting: an R2 bucket with public access and an API token are needed to upload the 160 MB of data; the live site repo deploys on push to main via Cloudflare Pages. Both steps wait on credentials and a final go-ahead.

## 2026-10-19 — Phase 4: timeline, scheduling and climate

**Built**

- `pipeline/climate_prep.py`: thirty years (1991 to 2020) of daily weather for the site from Open-Meteo's historical API (ERA5 reanalysis, free, no key), reduced to monthly means: precipitation, rain days, heavy-rain days, snow days, freezing days, high and low temperature, daylight hours. NOAA's 1991 to 2020 normals for Darrington Ranger Station, 18 km up the valley, stored beside them as a cross-check.
- `app/src/math/schedule.ts`: a day-by-day simulation with weekends, an optional Saturday, a second shift, a daylight cap, and expected weather losses per month, summed into week rows with a finish date. Eight vitest cases.
- `pipeline/make_projection_tiles.py`: five full terrain tile sets (20 to 100 percent cleared) where the corridor surface is interpolated between the March 24, 2014 ground and the 2013 grade. 2,095 tiles, 66 MB.
- Schedule tab: start month and year, shift length, days per week, second shift, daylight only, weather on or off, four editable loss rules, a single-series week chart with hover and a table view, a what-if table (more trucks, Saturdays, second shift, later start, no weather) with one-click apply, and a twelve-month climate strip with the scheduled months highlighted.
- Timeline slider under the map: percent cleared maps to the schedule's calendar and swaps the 2014 terrain source for the nearest projected step, so the hillshade and the 3D view both move. Labeled as a projection while scrubbing; the change colors hide so they cannot contradict the surface.
- Shared `haulModel` and `scheduleModel` so the cleanup panel, the schedule and the slider all compute from one set of inputs.

**Problems hit**

- My first NOAA station id was Davenport in eastern Washington. The NCEI search endpoint found the right one, Darrington RS (USC00451992).
- The reanalysis runs about 20 percent wetter than the Darrington gauge (100 in a year against 83). The strip says so and the lost-day counts are described as cautious. NOAA's rain-day counts came back empty in metric units, so the cross-check is on totals and temperatures.
- A dataviz skill run before the chart: single series, 24 px cap, rounded tips, hairline grid, text in ink tokens, hover tooltip plus a table view, no legend for one series.

**Learned**

- Weather is a fraction, not a switch. Spreading expected lost days across a month makes every November week slower rather than deleting random days, which is both easier to explain and closer to how estimators think.
- The what-ifs show the real levers. With the defaults, a second shift and four more trucks each save about five weeks; starting in July instead of April costs thirteen, because the job runs into the wet season.
- Swapping a raster-dem source's tile URLs is enough to animate terrain in MapLibre; no second map, no custom layers.

**Clip-worthy moment**

Drag the slider and the debris apron on SR 530 sinks back to the 2013 grade week by week, with the finish date on the panel: August 6, 2014, with eight trucks and ten-hour days, fifteen of those days lost to rain. Move the start to July and the date jumps to November, the chart's bars thinning as the rain returns.

**Assumed**

- Weather loss rules: a heavy-rain day (≥ 0.5 in) and a freezing or snow day lose the whole day; an ordinary rain day loses a quarter. Editable.
- Daylight only: productive hours capped at daylight minus one. A second shift under that cap gains nothing, which the math makes visible.
- The timeline interpolates the corridor surface uniformly. A real job clears from one end; the slider's percent cleared is the volume fraction, not a place.

## 2026-10-19 — Phase 3: earthwork logistics (mass haul)

**Built**

- `pipeline/haul_prep.py`: the what-if scope (SR 530, 30 m either side of the OpenStreetMap centerline, through the slide), its bank volumes from the Phase 1 difference grid, two candidate sites from Washington DNR's public register of permitted pits, and four road routes fetched once from the public OSRM demo server and stored in `haul.json`. The live app never calls OSRM.
- `app/src/math/haul.ts`: balance (reuse first, surplus to disposal, deficit from borrow, with compaction applied), swell and shrink, payload-or-volume truck loads, cycle time, loader-saturation fleet size, and a day planner that is honest about whether the loader or the fleet is the bottleneck. Ten vitest cases.
- "Plan a cleanup" tab: six numbered steps, every factor shown and editable, every default with its source line underneath. Corridor, routes and pits drawn on the map; opening the tab frames them.
- `app/src/content/haulDefaults.ts`: Caterpillar's loose and bank densities (so swell is a ratio of two cited numbers), Cat 745 payload and heaped capacity from cat.com, an Ox Bodies Stampede 16 ft body for the highway truck. Shrink factors, payload for the highway truck, load and dump times, the speed factor and the 50-minute hour are labeled as assumptions.

**Problems hit**

- cat.com refuses plain HTTP clients; the density table was read through the browser pane and transcribed. Ox Bodies publishes a capacity range per body line, not a per-length table on the page, so the 16 ft figure is stated as an interpretation of that range.
- Shrink (compacted ÷ bank) is not in the Caterpillar table. Rather than cite a number I could not verify, the defaults are marked "assumed" in the UI and here. An Iowa DOT shrinkage report from 1969 exists but its scan did not yield a clean figure.
- MapLibre's `isStyleLoaded()` is false during any pending style change, which silently skipped adding the haul layers. The gate is now "does the terrain source exist."
- Zero volumes printed as "0.0" in the balance; fixed in the formatter with a test.

**Learned**

- Balance first, then trucks. Reusing debris to restore lost ground is tiny here (about 9,000 yd³ of 198,000) because a landslide deposit is almost all surplus; a highway cut-and-fill job is the opposite.
- Loaded trucks are limited by weight before volume for wet earth in a Cat 745: 41 t at 1.6 t/m³ is 25.6 m³, just under the 26 m³ body. The panel says which limit bit.
- Every pace number has a loader behind it. With eight trucks the fleet is the limit; past nine, trucks queue and the only way to go faster is a second loader.

**Clip-worthy moment**

The corridor holds about 198,000 cubic yards of debris. In a Cat 745 that is 7,100 truckloads, each a 41-minute round trip to the nearest permitted pit. Eight trucks, ten-hour days: 73 working days. Twenty trucks: 30 days. The numbers are a what-if, but every input is on screen with its source, and you can change any of them.

**Assumed**

- The scope is a 100 ft corridor cleared back to the 2013 grade. The real reconstruction raised the highway on the debris instead; this is a teaching scenario and the panel says so.
- Site choice: nearest permitted pits east and west of the slide. Neither is known to have been used in 2014.
- Routes are car routes on today's roads; trucks are slowed by a 0.8 factor (0.9 for highway trucks). Empty return at car speed.

## 2026-10-19 — Phase 2: 3D and the plain-English summary

**Built**

- 3D mode: MapLibre terrain on the "after" map, built from either survey (a hidden copy of the 2013 terrain source rides along on the same map), with the change colors draped on the surface, a vertical exaggeration choice (1, 1.3, 2) and a sky so the tilted view has a horizon. Entering 3D tilts the camera; leaving it flattens the map again.
- Plain-English summary at the top of the page, with a "More, and how we know" fold. It is a template over `summary.json` in `app/src/content/summaryText.ts`, unit tested word for word. No language model, no API key, nothing server-side. The numbers change only when the pipeline runs, and a template can be checked by a reviewer in a way a generated sentence cannot.
- `pipeline/fetch_fallback_dem.py`: a 10 m USGS 3DEP grid for the study box, used by the tile step only where neither lidar survey has data.

**Problems hit**

- Terrain tiles cannot be transparent, and neither survey fills the study box, so the first 3D view had the ground falling to sea level outside the lidar, a 300-foot cliff around a parallelogram. The fallback grid fixes the edges; it is current USGS data and never touches a difference or a volume. Documented in DATA_SOURCES.md.
- Tiles were skipped where neither survey had data, so MapLibre got 404s at the edges. Every tile inside the advertised bounds is now written.

**Learned**

- MapLibre drapes any raster layer over terrain for free, so the classed change tiles from Phase 1 became the 3D skin with no new data.
- A terrain source cannot be swapped on a layer; the clean way to offer two surfaces is two sources and two hillshade layers with visibility toggled.

**Clip-worthy moment**

Tilt the map, switch between "2013 surface" and "March 24, 2014" and watch the hillside's upper third disappear and reappear as a fan across the valley. The change colors stay put, so the orange apron sits exactly where the ground now is.

**Assumed**

- Vertical exaggeration defaults to 1.3; the control shows the factor so nobody mistakes it for true scale.
- The USGS fallback is acceptable for edges outside both surveys. If not, those tiles could fall back to the 2013 surface alone where it exists and sea level elsewhere.

## 2026-10-19 — Phase 1: core change viewer

**Built**

- `pipeline/align_and_diff.py`: both DEMs warped onto one 1 m grid in UTM 10N, feet to meters with the US survey foot, clipped to the study area and the 2014 footprint, differenced, checked against each other on stable ground, lake detected and masked, written as cloud-optimized GeoTIFFs plus `summary.json`. Runs in about 45 seconds.
- `pipeline/lod.py`: level of detection, volume totals and lake detection as plain functions with nine pytest cases.
- `pipeline/make_tiles.py`: terrain-RGB tiles for both epochs, classed change tiles with hatched water, `legend.json` so the app's legend reads the same breaks the tiles were painted with. 683 PNGs, 15 MB.
- App: two synced MapLibre maps with a swipe; hillshade from the terrain tiles; change layer; polygon volume tool (Terra Draw plus geotiff.js reading the difference COG and the water mask by HTTP range); cursor readout of lat/long, both elevations and the change; About panel; light and dark; units toggle. Eighteen vitest cases for units, UTM and polygon volume.

**Problems hit**

- Net change came out +3.2 million m³ on the first run. A landslide should roughly balance. The map showed why: the river backed up behind the debris and lidar read the new lake surface as several meters of "gain" over 150 ha. The pipeline now finds the pond as the one elevation a large flat area of gain shares, masks it, hatches it on the map and reports water separately. Earth totals then balance within 10 percent.
- The lake mask first shrank to 67 ha because per-cell noise makes flat water look like it tilts a degree. Slope is now measured on a 5 m block average.
- Stable ground disagreed by 8 cm NMAD, more than the vendors' 5 cm. So the level of detection is 16 cm, not the 7.6 cm the reports imply. Using the measured figure is the honest choice and the About panel says so.
- Vite pre-bundling broke MapLibre's web worker (excluded from optimizeDeps); MapLibre's own CSS sets `position: relative` on the map container, which zeroed the map height until the rule was made more specific; Vite's SPA fallback was answering missing tiles with index.html, which MapLibre tried to decode as PNGs.
- The desktop app's preview launcher kept starting the old portfolio dev server instead of this project's launch config, so the Vite server was started directly for verification.

**Learned**

- "Change" on a difference map is not all earth. Water, snow and vegetation classification differences all show up as elevation change. A pipeline has to say what it counted.
- A measured level of detection beats a quoted one. Stable ground is the control group.
- Terrain-RGB cannot be transparent, so missing after-survey cells at the edges are filled with the 2013 surface; this is outside the slide and is documented.

**Clip-worthy moment**

The first difference map had a bright orange tongue stretching two kilometers east of the slide. It looked like debris. It was the lake: the river had been dammed for two days when the plane flew, and the water surface, flat at 89.3 m, read as 2.8 m of "fill" across 133 hectares. One histogram spike found it. That is the whole point of looking at the map before trusting the number.

**Assumed**

- Basemaps: OpenFreeMap Positron (vector, no key) and USGS National Map imagery (public domain, no key). Both are free for this use; confirm you are happy with them.
- Lake detection rules: flat means under 0.3 degrees on a 5 m block average; the pool is the modal elevation in 0.2 m bins; mask within 0.4 m of it and under 1 degree.
- Volume uncertainty is the level of detection summed linearly over counted cells, the cautious convention.

## 2026-10-19 — Phase 0: data, environment, scaffold

**Built**

- Repo skeleton: `pipeline/` (Python), `app/` (Vite + Preact + TypeScript, with MapLibre GL, Terra Draw, geotiff.js, Preact signals and vitest installed), `data/raw` and `data/derived` (gitignored), `docs/`.
- `pipeline/fetch_data.py`: re-runnable download of the Oso-area tiles from the Washington Lidar Portal, using the same three endpoints the portal's own map uses.
- `pipeline/inspect_dems.py`: step 1 of the data-quality pipeline, prints CRS, units, resolution, nodata and sample elevations for every raw DEM.
- `DATA_SOURCES.md` with every dataset name, date, datum, unit and accuracy figure, each tied to the report or file it came from.

**Problems hit**

- The portal is a JavaScript app with no documented API. Reading its page script showed `GET /project`, `POST /query` and `GET /download`, and that downloads 403 without a session cookie from the home page.
- The portal's metadata downloads for Oso A and Oso C are empty zips. The 2014 report arrived attached to Oso B instead, and it covers the March 24 flight too. Oso C has no report anywhere I could find, so its date is inferred from the LAZ file header (created 2014-06-30) and GPS week-seconds (a Saturday afternoon), consistent with the June 21, 2014 re-flight NV5 describes publicly. It is kept as an optional third epoch, labeled as inferred.
- The USGS 1 m DEM for this area is "WA Western North 2016", flown after the cleanup. Good fallback, wrong moment for the story.
- pdf text extraction choked on Windows cp1252 output. Fixed by reconfiguring stdout to UTF-8, not by stripping the characters.

**Learned**

- Both vendor reports say State Plane North in US survey feet, but the portal serves everything in State Plane South. Always inspect the file, not just the report. The two agree on units (feet) and vertical datum (NAVD88), which is what matters for subtraction, but they used different geoid models (GEOID03 in 2013, GEOID12A in 2014), so a few centimeters of systematic offset is possible and must be checked on stable ground.
- LAS files store GPS time as seconds of the GPS week unless a header flag says otherwise. Alone it gives the weekday and time, not the date. Paired with the file creation date and the report's delivery note it was enough to pin the March 24 flight to Oso A.
- Level of detection for this pair: sqrt(0.054^2 + 0.054^2) = 7.6 cm (about 3 inches). Anything smaller than that is noise and the app will say so.

**Clip-worthy moment**

The vendor's 2014 report says "Initial LiDAR data were acquired on Monday, March 24th" and "delivered on March 28th." The portal didn't say which of its three Oso projects that was. The answer was sitting in the point cloud itself: the file header says created 2014-03-28, and the GPS week-seconds land on a Monday afternoon. Data forensics with a two-line Python script.

**Assumed**

- The study area polygon (lon -121.90 to -121.80, lat 48.25 to 48.31) is wide enough for the slide, the SR 530 corridor and enough stable ground to check the two surfaces against each other. Adjust in `pipeline/fetch_data.py` if not.
- The portal's reprojection to State Plane South did not change vertical units. Sample elevations (about 290 to 440 ft on the valley floor and lower slopes) agree with USGS topo values for the Oso valley.

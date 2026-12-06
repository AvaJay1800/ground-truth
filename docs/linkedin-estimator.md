# LinkedIn: Ground Truth Estimator

Draft for David to edit. Voice rules applied: American spelling, no em dashes, no self-praise words, plain and specific.

## Where to show it

1. **Live demo** at `daviddonnell.com/demos/ground-truth/estimator/`. This is the link in the post. People click "Try the sample site" and have a cut and fill map in two seconds.
2. **GitHub repo** `AvaJay1800/ground-truth`, linked in the first comment. The README now leads with the estimator, the plan sheet image, and how it was checked.
3. **LinkedIn** carries the image and the story. A 20 to 30 second screen recording does better than a still: load the sample, switch layers, draw a section line, open the report.

## Post

Most earthwork takeoff starts the same way: someone has the ground as it is, someone else has the ground as designed, and the two files do not open in the same program.

I built a small tool for that gap. Drop in an existing-ground surface and a design surface and it draws the cut and fill map and adds up the yards.

What it reads: LandXML from Civil 3D or Trimble Business Center, GeoTIFF from a drone or lidar flight, DXF, or a plain survey points file. Feet or meters.

What you get: cut, fill and net with a plus-or-minus, the deepest cut and fill written the way they go on a grade stake, a cross-section along any line you draw, truckloads and working days, and a one-page report.

Two things I cared about as a designer:

It runs in the browser. Your project files are read on your own machine and never uploaded. For a contractor with a bid on the table, that matters more than any feature.

It says what it assumed. If a file does not state its units, the tool tells you what it guessed and asks you to confirm. If the two surfaces do not line up, it shows you both extents and the two usual reasons.

I checked the numbers against an independent calculation on the sample site. They agree within one percent.

The sample is real USGS terrain near Parker, Colorado, with a building pad I made up. Try it, then try your own files. I would like to hear where it breaks.

[link to the live demo]

If you estimate or manage earthwork and want something like this shaped around your own workflow, send me a message.

## First comment

Code, tests and the build log: https://github.com/AvaJay1800/ground-truth

It grew out of an earlier project that measured the 2014 Oso landslide from two lidar surveys: [link to the Oso demo]

## Image

`docs/img/estimator-sheet.png`: the exported plan sheet for the sample site.

Alt text: A plan sheet titled "Sample site: building pad." A rotated rectangular pad is colored in blue bands on the left, where the design cuts into the hillside, and orange bands on the right, where it fills. A pink section line runs from A to B. The title block reads cut 9,553 cubic yards, fill 10,707 cubic yards, net shortfall 1,155 cubic yards.

## Screen recording, shot list

1. Empty sheet with the headline. Click "Try the sample site."
2. The map appears. Move the pointer across it so the readout shows existing, design and the stake value.
3. Switch Cut and fill, Existing, Design.
4. Click "Draw a section line," click two points, show the chart.
5. Open "Material, haul and cost," type a unit price, show the total.
6. Click "Print or save a PDF report," show the first page.

## Before posting

- Publish the estimator (it is on the `estimator` branch and not live yet).
- Replace the two link placeholders.
- Decide whether to name the target audience more narrowly (site contractors, civil estimators, owners' reps).

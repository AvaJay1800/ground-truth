# LinkedIn: Ground Truth Estimator

Draft for David to edit. Voice rules applied: American spelling, no em dashes, no self-praise words, plain and specific.

## Where to show it

1. **Live demo** at `daviddonnell.com/demos/ground-truth/estimator/`. This is the link in the post. People click "Open a real job: Little Dry Creek" and have a cut and fill map in a few seconds.
2. **GitHub repo** `AvaJay1800/ground-truth`, linked in the first comment. The README leads with the estimator, the Little Dry Creek plan sheet, and how it was checked.
3. **LinkedIn** carries the image and the story. A 20 to 30 second screen recording does better than a still: open the real job, switch layers, draw a section line, open the report.

## Post

Between 2013 and 2020, about 331,000 cubic yards of earth came out of a creek corridor in Westminster, Colorado. I measured it from my browser.

The place is Little Dry Creek, beside the commuter rail station. The city and the Mile High Flood District rebuilt the creek and lowered the flood plain. USGS flew lidar over it before the work and again after, and both surveys are public.

I built a small tool that takes two ground surfaces and draws the cut and fill map between them. For this one I gave it the 2013 survey and the 2020 survey. Blue is where ground came out. Orange is where it went in.

It is meant for the everyday version of that problem. Someone has the ground as it is, someone else has the ground as designed, and the two files do not open in the same program.

What it reads: LandXML from Civil 3D or Trimble Business Center, GeoTIFF from a drone or lidar flight, DXF, or a plain survey points file. Feet or meters.

What you get: cut, fill and net with a plus-or-minus, the deepest cut and fill written the way they go on a grade stake, a cross-section along any line you draw, truckloads and working days, and a one-page report.

Two things I cared about as a designer:

It runs in the browser. Your project files are read on your own machine and never uploaded. For a contractor with a bid on the table, that matters.

It says what it assumed. The Westminster number is as built, not a design, and the tool says so on the map, in the report and on the exported sheet. The two surveys disagreed by about three inches on ground that never moved, so the tool removes that offset and ignores anything smaller than what the surveys can resolve.

I checked the totals against a separate calculation. They agree within one percent.

Open the real job, then try your own files. I would like to hear where it breaks.

[link to the live demo]

If you estimate or manage earthwork and want something like this shaped around your own workflow, send me a message.

## First comment

Code, tests, data sources and the build log: https://github.com/AvaJay1800/ground-truth

It grew out of an earlier project that measured the 2014 Oso landslide from two lidar surveys: [link to the Oso demo]

## Image

Lead image: `docs/img/estimator-westminster.png`, the exported plan sheet for Little Dry Creek.

Alt text: A plan sheet titled "Little Dry Creek, Westminster CO." A gray shaded-relief map of city blocks with a creek corridor running from upper left to lower right. The corridor is colored in bands of blue where the ground was lowered, darkest along the channel and a pond at the lower right, with orange patches of fill along its edges. A pink section line runs from A to B across the valley. The title block reads cut 331,390 cubic yards, fill 78,419 cubic yards, net surplus 252,971 cubic yards, 44.6 acres graded, real USGS lidar 2013 and 2020, as built, not a design.

Second image, if you want a carousel: `docs/img/estimator-sheet.png`, the practice site with a made-up building pad (cut 9,553, fill 10,707 cubic yards). It shows the design-file case. Say in the caption that the pad is simulated.

## Screen recording, shot list

1. Empty sheet with the headline. Click "Open a real job: Little Dry Creek."
2. The map appears. Move the pointer down the channel so the readout shows 2013, 2020 and the stake value.
3. Switch Cut and fill, Existing, As built. The creek visibly moves.
4. Click "Draw a section line," click one point on each side of the valley, show the chart.
5. Open "Material, haul and cost," type a unit price, show the total.
6. Click "Print or save a PDF report," show the first page.

## Before posting

- Publish the estimator (it is on the `estimator` branch and not live yet).
- Replace the two link placeholders.
- The opening has no personal line. If the site is close to home, say so in your own words ("ten minutes from my house" or whatever is true); a local detail will carry the post.
- The post says "about three inches." The measured offset is 0.085 m, which is 3.3 inches.
- Keep the wording "came out of a creek corridor between 2013 and 2020." The number covers everything that changed inside a hand-drawn area between the two flights. It is not the flood project's contract quantity, and the post should not say it is.
- Decide whether to name the target audience more narrowly (site contractors, civil estimators, owners' reps).

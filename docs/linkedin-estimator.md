# LinkedIn: Ground Truth Estimator

Three drafts for David to edit, written for people who bid and build earthwork. Voice rules applied: American spelling, no em dashes, no self-praise words, plain and specific. Trade terms are used the way an estimator uses them: bank, loose and compacted yards, shrink and swell, import and export, topo, finished grade, subgrade.

One thing only you can settle: the posts say "I design software for people who do this work. I am not an estimator." Keep that line or rewrite it in your own words, but do not drop the idea. It is what makes the invitation to correct you believable.

## Where each file came from

The facts the posts lean on, in one place, so an edit does not drift from them. Full detail and links are in `DATA_SOURCES.md`.

**On a real job**

| File | Who makes it | What it usually arrives as |
|---|---|---|
| Existing ground (the topo) | A surveyor's field shots, a drone flight processed into a surface, or public lidar when nobody has been on site yet | A points file (PNEZD), a LandXML surface, a GeoTIFF elevation model from the drone software, or contours in a DXF |
| Design grade | The civil engineer, in Civil 3D or OpenRoads. When the bid set is PDF only, someone on the contractor's side rebuilds it from the contours and spot elevations in takeoff software | A LandXML surface or a DXF. It is finished grade, so the earthwork stops lower, at subgrade |

**Little Dry Creek, Westminster, Colorado (real, as built)**

| File | Source |
|---|---|
| Existing ground | USGS 3D Elevation Program, 1 meter bare-earth lidar model, project `CO_SoPlatteRiver_Lot5_2013`, flown October 2013 to May 2014, before the work |
| Design | None. The design surface for the job is not public |
| Stand-in for design | The next USGS flight, project `CO_DRCOG_2020_B20`, flown May 2020 to March 2021, after the work. So the result is an as-built quantity |
| What I did to them | Cut the same 960 by 720 m window from each. Raised the 2020 survey 3.3 inches (0.085 m) to match the 2013 survey on ground that did not move. Outlined the grading by hand: 44.6 acres. Ignored differences under 0.28 ft |
| What it is not | Not the contract limit, not a pay quantity. Seven years of change inside the outline, and the pond only down to its water surface |

**Practice site (simulated design)**

| File | Source |
|---|---|
| Existing ground | USGS 3D Elevation Program terrain near Parker, Colorado, a 1,200 by 900 ft window in Colorado Central state plane, US survey feet. Real |
| Design | A building pad I made up: 380 by 240 ft at elevation 6,142.5, 3:1 side slopes run out to existing ground, written as a LandXML surface the way Civil 3D would export one. Not a real project |

## Post 1: the two files

Every earthwork number starts with two files. Most of the trouble starts there too.

The first is existing ground, the topo. It comes from a surveyor's field shots, from a drone flight, or from public lidar when you are sizing up a site before anyone has walked it.

The second is design grade. The civil engineer builds it in Civil 3D or OpenRoads. On a good day you get the surface as a LandXML file. On most days you get PDF plans, and someone on your side rebuilds it from the contours and spot elevations.

Cut and fill is one surface minus the other. I built a tool that does that subtraction where you can see it: drop in both files and get the cut and fill map, the quantities, and a plus-or-minus that comes from how accurate the surfaces are.

To try it on real ground I used Little Dry Creek in Westminster, Colorado, beside the commuter rail station. The city and the Mile High Flood District regraded the creek and lowered the flood plain.

Where my two files came from:

Existing ground is USGS 3DEP lidar, the 1 meter bare-earth model, flown between October 2013 and May 2014. Before the work.

Design: I do not have one. The design surface for that job is not public. So I used the next USGS flight, May 2020 to March 2021, after the work. That makes this an as-built quantity and not a bid quantity, and the tool says "As built" on the map, in the report and in every export.

Before trusting the difference, I compared the two flights on ground that never moved. They sat 3.3 inches apart. Across 44.6 acres, that offset alone is about 20,000 cubic yards of earth that does not exist. The tool takes it out, then ignores anything under 0.28 ft, which is as fine as these two surveys can tell apart.

What is left: about 331,000 cubic yards of cut and 78,000 of fill inside the area I outlined. I drew that outline around the grading I could see. It is not the contract limit and this is not the job's pay quantity.

What it reads: LandXML from Civil 3D or Trimble Business Center, GeoTIFF from a drone or lidar flight, DXF, or a surveyor's points file. Feet, US survey feet or meters. It handles topsoil strip and the pavement or slab section, because the engineer's surface is finished grade and the earthwork stops at subgrade.

It runs in the browser. Your files are read on your own machine and never uploaded. With a bid on the table, that matters.

I design software for people who do this work. I am not an estimator. Both Little Dry Creek files are on the first screen to download and load yourself. If a term or a step is wrong, tell me.

[link to the live demo]

## Post 2: where the soil goes

A cut and fill total tells you how much earth moves. It does not tell you where it goes.

Here is a building pad on a hillside. The ground is real USGS terrain near Parker, Colorado. The pad is one I made up to practice on: 380 by 240 ft, 3:1 slopes.

Cut 9,553 yards. Fill 10,707. On paper the site is 1,155 yards short.

It is short by more than that. Bank yards shrink when you compact them. At a shrink of 0.90, that fill takes 11,897 bank yards to build, so the import is 2,344 yards. Twice what the raw numbers say. Shrink is a setting, by material, and the tool shows the arithmetic line by line so you can check it.

So I added a button for the question that comes next: how far would the pad have to move to balance? Lower it 0.49 ft and the import is gone. That is a number to take to the engineer, not one to build from, because everything tied to the pad moves with it.

Then the part I wanted to see. The tool cuts the site into 50 ft squares, lettered and numbered like a takeoff grid. Each square uses its own cut first. What is left over gets paired, cut squares to fill squares, for the least total haul: yards times distance, added up across the site.

The picture is the result. Blue is cut, orange is fill, and every arrow is soil moving from one square to another. Thicker arrows carry more. On screen, dashes travel along them in the direction of the haul. Average haul on this pad: 263 ft.

Same view on Little Dry Creek, a real creek job in Westminster measured from two USGS lidar flights: about 87,000 yards stays on site and about 244,000 bank yards has nowhere to go. That is 308,000 loose yards at a swell of 1.26, and roughly 23,600 tri-axle loads. Those figures describe the two surveys. They are not a record of how the contractor ran the job.

What it does not know: haul roads, grades, phasing, or what you dig first. Distances are straight lines from the middle of the cut to the middle of the fill. Treat it as a first look at the mass haul, not a plan of operations.

Place the site gate where the trucks come in, and the import and export get measured to it.

[link to the live demo]

## Post 3: three people, three pages

One takeoff gets read by three people, and each of them wants a different first page.

The person pricing the job wants cut, fill, net, the range on each, the balance after shrink, truckloads and a cost built from their own unit prices.

The person checking the takeoff wants every square: cut and fill in each one, rows and columns that add up to the total, and the volumes broken out by depth.

The person moving the earth wants a map with arrows and a short list: this much from C4 to D6, how far, and what leaves the site.

So the tool exports all three. Bid summary, takeoff worksheet, haul plan. Each one prints as a PDF, saves as a plan sheet, and comes out as a CSV. The squares CSV carries the center of each square in the job's own coordinates, so it lines up with the plans.

There is also a worksheet on screen with every step in order, from the two files to the trucks. Nothing is rounded before it is added. If you do not believe a number, you can follow it back.

No unit prices are built in. No project files leave your machine.

If you bid or run earthwork and want something like this shaped around how your shop works, send me a message.

[link to the live demo]

## First comment (any of the three)

Code, tests, data sources and the build log: https://github.com/AvaJay1800/ground-truth

Where the Little Dry Creek surveys came from and how they were prepared is in DATA_SOURCES.md in that repo. The tool grew out of an earlier project that measured the 2014 Oso landslide from two lidar surveys: [link to the Oso demo]

## Added since these drafts

Three features went in after the posts above were written. None of the posts mention them yet. Facts to draw on when the posts are revised after the demo recording:

| Feature | What it does | Practice pad figure (my test settings, made-up pad) |
|---|---|---|
| Topsoil respread | Stripped against respread, yard for yard, and whether topsoil is left over or bought. Lowers the earthwork target when the design is finished grade | 0.5 ft stripped everywhere, 0.5 ft back over 40,000 ft²: 2,280 stripped, 741 respread, 1,540 left over |
| Over-excavation and rock | Unsuitable ground under the pad dug out and replaced; rock in the cut on its own price line | 2 ft over 30,000 ft²: haul away goes from 0 to 2,222 yd³, import from 2,344 to 4,814, truckloads from 227 to 680 |
| Haul by distance | On-site moves in distance bands; free haul and overhaul in station yards | As drawn: 31 yd³ under 100 ft, 1,436 at 100 to 200 ft, 8,085 at 200 to 500 ft. With 200 ft free haul, 6,884 station yards of overhaul |
| Aerial photos on Before and after | The built-in examples can be drawn from USDA NAIP aerial photos, with cut and fill over the after side | Little Dry Creek: photos of July 16, 2013 and August 13, 2021. Practice site: one photo, September 25, 2023, on both sides, because the pad was never built |
| Esri ASCII grids | Reads the `.asc` elevation grid that GIS and lidar tools write, alongside LandXML, GeoTIFF, DXF and point files | Checked against a grid written by GDAL from the Little Dry Creek lidar: same cells as the GeoTIFF within 0.001 m |

Limits to keep in any post that uses them: over-excavation is not on the map, rock is one depth under the whole site, and overhaul is on straight lines.

## Images

**Post 1.** `docs/img/estimator-westminster.png`, the cut and fill sheet for Little Dry Creek.

Alt text: A plan sheet titled "Little Dry Creek, Westminster CO." A gray shaded-relief map of city blocks with a creek corridor running from upper left to lower right. The corridor is colored in bands of blue where the ground was lowered, darkest along the channel and a pond at the lower right, with orange patches of fill along its edges. A pink section line runs from A to B across the valley. The title block reads cut 331,390 cubic yards, fill 78,419 cubic yards, net surplus 252,971 cubic yards, 44.6 acres graded, real USGS lidar 2013 and 2020, as built, not a design.

**Post 2.** Lead with `docs/img/estimator-practice-haul.png`. Say in the post or the caption that the pad is made up. Second image: `docs/img/estimator-practice-balanced.png`, the same pad lowered 0.49 ft with the import gone. Third: `docs/img/estimator-westminster-haul.png`.

Alt text, practice site: A plan sheet titled "Practice site: building pad." A rotated rectangular pad on a hillside, blue on its west half where ground is cut and orange on its east half where it is filled, under a grid of 50 foot squares lettered A to I and numbered 1 to 10. Dozens of black arrows of different thickness sweep from the blue side to the orange side. Dashed boxes at the northeast corner read In 545, In 843, In 313 and In 515. The title block reads moved on site 9,553 cubic yards bank, bring in 2,344 cubic yards bank, average haul 263 feet, and notes that the pad design is made up.

Alt text, Little Dry Creek: The same creek corridor under a grid of 200 foot squares. Short black arrows run from blue cut to orange fill at the west end and around the pond at the east end. A line of boxes down the corridor reads Out 15,992, Out 21,644, Out 22,412 and so on. The title block reads moved on site 87,132 cubic yards bank, haul away 244,258 cubic yards bank, average haul 205 feet, as built, not a design.

**Post 3.** `docs/img/estimator-westminster-takeoff.png`, then a screenshot of the worksheet's "Balance, trucks and cost" table, then `docs/img/estimator-westminster-haul-gate.png`.

Alt text, takeoff: The Little Dry Creek cut and fill map under a grid of 200 foot squares, rows A to J and columns 1 to 14. Each square has its cut written in blue and its fill in orange, in cubic yards.

## Screen recording, shot list

For post 2, which is the one that moves:

1. Empty sheet. Click "Open the practice site."
2. Cut and fill appears. Hold a second on 9,553 and 10,707.
3. Click "Takeoff grid." Numbers land in the squares.
4. Click "Haul plan." Let the dashes run for three or four seconds.
5. Click "Worksheet," scroll to step 4, stop on the shrink line and the import.
6. Back to the plan, "Open a real job: Little Dry Creek," haul plan, place the gate.

## Before posting

- The estimator is live as of 2026-12-06 at `https://daviddonnell.com/demos/ground-truth/estimator/`. The Oso demo is at `https://daviddonnell.com/demos/ground-truth/`.
- Replace the link placeholders with those two addresses.
- Read every trade term out loud as if to a superintendent. I checked them against how the tool uses them, not against your experience. Change anything that sounds like software talking.
- The truck count in post 2 (about 23,600 loads) uses the tool's default tri-axle and a swell of 1.26 for wet mixed earth. Both are settings. If you change either before recording, change the post.
- Shrink 0.90 is the tool's default for that material and a labeled assumption, not a tested value for either site.
- Keep "inside the area I outlined" and "not the job's pay quantity" in post 1. The number covers everything that changed inside a hand-drawn area between two flights.
- A local line would help post 1 if one is true ("ten minutes from my house," or whatever fits).
- Space the three posts a few days apart. Post 2 has the strongest picture; if you only publish one, publish that one with the provenance paragraph from post 1 folded in.

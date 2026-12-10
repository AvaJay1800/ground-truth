# LinkedIn slideshow: 3.3 inches is 20,000 cubic yards

A document post: ten pages, 1080 by 1350 px. Every page uses one example, Little Dry Creek. Upload `ground-truth-estimator-slideshow.pdf` with "Add a document". Links inside a document post cannot be clicked, so the link goes in the caption.

To change a page, edit `slideshow.html` and run `node build.mjs` in this folder. It rewrites the PDF and lists any block of text that ends on a stray word.

## Animated clips

Three GIFs in `clips/`, each 800 by 800 px and recorded from the app itself, Little Dry Creek only.

| File | What moves | Length | Size |
|---|---|---|---|
| `clips/sweep.gif` | The before-and-after line crosses the aerial photos, July 2013 to August 2021, with cut and fill on the 2021 side | 7.2 s | 1.8 MB |
| `clips/layers.gif` | "From two surveys to a haul plan." Five drawings of the same ground: 2013 survey, 2020 survey, cut and fill, takeoff grid, haul plan | 9.0 s | 3.4 MB |
| `clips/haul.gif` | Dashes run along the haul arrows at the west end of the creek | 3.2 s | 0.6 MB |

A PDF cannot play a GIF, so these do not go inside the slideshow. Post one as the picture on its own post. `sweep.gif` is the one to lead with. I have not uploaded any of them to LinkedIn, so check that the GIF plays in the post preview before you publish.

Caption for the sweep clip:

One creek, eight years apart. Blue is what was dug out. Orange is what was filled.

I built a tool that measures this from two public surveys. It runs in the browser:
https://daviddonnell.com/demos/ground-truth/estimator/

To record them again: start the dev server, then `node clips/capture.mjs <framesDir>` and `python clips/make.py <framesDir>`.

## Video

`ground-truth-estimator.mp4` joins the three clips into one: 1080 by 1080 px, 19.8 seconds, 30 frames a second, 17.8 MB, no sound. Upload it with "Add media" as a video post. LinkedIn plays video without sound in the feed, so the words are on the screen.

| Seconds | What is on screen |
|---|---|
| 0 to 5 | The before-and-after line crosses the aerial photos once, 2013 to 2021 |
| 5 to 13 | The five drawings, one after another |
| 13 to 17 | The haul arrows at the west end of the creek, dashes moving |
| 17 to 20 | "Try it on your next job." and the link |

Post copy for the video:

How much soil does it take to rebuild a creek?

I am a UX and UI designer. For seven years I have designed software for people who answer questions like that, including takeoff and estimating workflows. This time I built the tool myself.

It compares two public surveys of Little Dry Creek in Westminster, Colorado, flown before and after the work: about 331,000 cubic yards cut, 78,000 filled and 23,578 truckloads left over. That is what the surveys show, not the contractor's pay quantity.

I designed it and built it with AI coding tools. There is no AI inside the tool itself, just tested math you can check on a worksheet.

This is the work I want to do for your company as a forward-deployed designer, engineer and AI operator: sit with the people doing the job, learn their workflow and build the tool that fits it.

If a job in your office still runs on spreadsheets and retyping, tell me about it: hello@daviddonnell.com

Try it on your next job. It runs in the browser and your files stay on your device:
https://daviddonnell.com/demos/ground-truth/estimator/

First comment for the video, posted by you right after it goes up:

How it was built, for anyone who wants to look under the hood.

Code, tests and the build log are public: https://github.com/AvaJay1800/ground-truth

The surveys are USGS lidar and the photos are USDA NAIP. Sources are in DATA_SOURCES.md in that repo.

I worked the way I would inside your team: start from the real files, show every step and label anything that is an assumption. An earlier project measured the 2014 Oso landslide the same way: https://daviddonnell.com/demos/ground-truth/

The video is encoded one frame at a time by Edge and written as a plain MP4, so every frame lasts exactly 1/30 of a second. `record.mjs` plays it back afterward and checks that the line moves a little on every frame of the sweep. I have not uploaded it to LinkedIn, so watch the preview once before you publish.

To make it again: start the dev server, then `node clips/capture.mjs <framesDir> --video` and `node clips/record.mjs <framesDir> <checkDir>`.

## Document title

3.3 inches is 20,000 cubic yards

## Caption

Two surveys of the same ground, flown seven years apart, sat 3.3 inches apart on ground that never moved.

Across 44.6 acres, that is about 20,000 cubic yards of earth that does not exist.

I ran into it while building an earthwork estimator: two surface files in, cut, fill, trucks and a price out. I tried it on Little Dry Creek in Westminster, Colorado, using public USGS lidar flown before and after the job.

The slides walk through it, including what it does not do.

It runs in the browser and your files stay on your own machine. Try it on your next job:
https://daviddonnell.com/demos/ground-truth/estimator/

I design software for people who do this work. I am not an estimator. If a term or a step is wrong, tell me.

## First comment

The one in `docs/linkedin-estimator.md` under "First comment" works as written. Check that the GitHub repo is public first.

## Yours to settle before posting

- [ ] Sheet 8 says "AI is how one person built it." Keep it only if you are comfortable saying it in public.
- [ ] Sheet 9 and the caption say "I am not an estimator." Keep the line or reword it, but keep the idea.
- [ ] Sheet 7 uses the tool's default truck (tri-axle, about 13 yd³ loose a load) and a swell of 1.26. If you change either before recording, the 23,578 and the 308,376 change.
- [ ] Read the trade terms out loud as if to a superintendent.

## Where each number comes from

| Sheet | Number | Source |
|---|---|---|
| 1, 4 | 3.3 inches, 44.6 acres, about 20,000 yd³ | `docs/linkedin-estimator.md`, Little Dry Creek table. The 2020 survey was raised 0.085 m to match 2013. 44.6 acres times 0.085 m is about 20,000 yd³ |
| 3 | July 2013, August 2021 | USDA NAIP photo dates shown in the app's Before and after step |
| 4 | 0.28 ft | The smallest difference the tool counts on this job |
| 5 | 331,390 ± 10,528 and 78,419 ± 5,555 yd³ | The app's totals for Little Dry Creek. As built, inside a hand-drawn outline |
| 6 | 87,132 yd³, 205 ft, 200 ft squares | Haul step for Little Dry Creek |
| 7 | 23,578 truckloads, 244,258 yd³ bank, 308,376 yd³ loose | Trucks step for Little Dry Creek, default settings, read from the app on 2026-12-08 |

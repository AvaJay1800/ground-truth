// Records the three clips from the estimator running on the local dev server, one PNG per frame.
// Nothing is faked: each frame is the app's own drawing of Little Dry Creek, with the app's before-and-after
// line or its clock moved a step at a time so the motion comes out even.
// Usage: start the dev server (npm run dev in app/), then  node capture.mjs <framesDir> [url]
// Add --titles to save only the still cards from titles.html, which needs no dev server.
// Add --video for the frames record.mjs wants: 30 a second, the sweep one way only, and cards 1080 px square.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const framesDir = process.argv[2];
const titlesOnly = process.argv.includes('--titles');
const video = process.argv.includes('--video');
const URL_ = process.argv.slice(3).find((a) => a.startsWith('http')) || 'http://localhost:5173/estimator/';
const PORT = 9339;
const EDGE = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

const child = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'clips-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 60 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page'); } catch { /* not up yet */ } }
if (!target) { child.kill(); throw new Error('Edge did not start'); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let seq = 0; const waiting = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } });
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; waiting.set(id, (m) => (m.error ? rej(new Error(method + ': ' + m.error.message)) : res(m.result))); ws.send(JSON.stringify({ id, method, params })); });
const PRE = `const E = window.__est, S = E.state, A = E.actions; const wait = (ms) => new Promise(r => setTimeout(r, ms)); const paint = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));`;
const run = async (body) => {
  const r = await send('Runtime.evaluate', { expression: `(async () => { ${PRE} ${body} })()`, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'page script failed');
  return r.result.value;
};
const ease = (k) => k * k * (3 - 2 * k);

// The still card for each clip: a heading and a strip around an empty gap.
async function saveTitles() {
  await send('Emulation.setDeviceMetricsOverride', { width: 800, height: 800, deviceScaleFactor: video ? 1.35 : 1, mobile: false });
  await send('Page.navigate', { url: pathToFileURL(join(import.meta.dirname, 'titles.html')).href });
  await sleep(1500);
  const r = await send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `document.fonts.ready.then(() => [...document.querySelectorAll('.card')].map((c) => ({ id: c.id, y: c.getBoundingClientRect().top + scrollY, wide: [...c.querySelectorAll('h1, .sub')].filter((e) => e.scrollWidth > 728).length })))` });
  const dir = join(framesDir, 'titles'); mkdirSync(dir, { recursive: true });
  for (const c of r.result.value) {
    if (c.wide) console.log('too wide on card ' + c.id);
    const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: c.y, width: 800, height: 800, scale: 1 }, captureBeyondViewport: true });
    writeFileSync(join(dir, c.id + '.png'), Buffer.from(shot.data, 'base64'));
  }
  console.log('titles: ' + r.result.value.length + ' cards');
}

try {
  await send('Page.enable');
  if (titlesOnly) { await saveTitles(); process.exitCode = 0; throw null; }
  await send('Emulation.setDeviceMetricsOverride', { width: 1680, height: 1010, deviceScaleFactor: 1.6, mobile: false });
  // Before the app starts: take the tools, readout, legend and title block off the sheet so the drawing fills it,
  // and give the page a clock this script can step, for the dashes on the haul arrows.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    (() => { let T = null; const real = performance.now.bind(performance); window.__clock = (t) => { T = t; }; performance.now = () => (T === null ? real() : T); })();
    document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '.sheet-tools, .readout, .legend, .titleblock { display: none !important; }'; document.head.appendChild(st); });
  ` });
  await send('Page.navigate', { url: URL_ });
  await sleep(3500);
  await run(`A.pickTool('surfaces'); await A.loadWestminster(); await wait(4000); window.dispatchEvent(new Event('resize')); await wait(600);`);

  // Where the drawing sits on the screen, from the same arithmetic the sheet uses to fit it.
  const rect = await run(`
    const cv = document.querySelector('.sheet-frame canvas'), box = cv.getBoundingClientRect(), g = S.comparison.value.grid;
    const frame = document.querySelector('.sheet-frame'), w = frame.clientWidth, h = frame.clientHeight;
    const scale = Math.min((w - 72) / g.width, (h - 12 - 36) / g.height);
    const tx = (w - g.width * scale) / 2, ty = 12 + (h - 12 - 36 - g.height * scale) / 2;
    return { x: box.left + tx, y: box.top + ty, width: g.width * scale, height: g.height * scale, sheet: [w, h], grid: [g.width, g.height], scale };`);
  console.log('drawing at', JSON.stringify(rect));
  const clip = { x: rect.x, y: rect.y, width: rect.width, height: rect.height, scale: 1 };
  const frame = async (clipName, n) => {
    const dir = join(framesDir, clipName); mkdirSync(dir, { recursive: true });
    const shot = await send('Page.captureScreenshot', { format: 'png', clip });
    writeFileSync(join(dir, String(n).padStart(3, '0') + '.png'), Buffer.from(shot.data, 'base64'));
  };

  // Clip 1, layers: the two surveys, then what the tool makes of them.
  const layers = [['existing', `S.layer.value = 'existing';`], ['asbuilt', `S.layer.value = 'design';`], ['cutfill', `S.layer.value = 'cutfill';`], ['takeoff', `S.layer.value = 'takeoff';`], ['haul', `A.pickTool('haul'); window.__clock(0);`]];
  for (let i = 0; i < layers.length; i++) { await run(`${layers[i][1]} await wait(1200); await paint();`); await frame('layers', i); }
  console.log('layers: ' + layers.length + ' frames');

  // Clip 2, haul: the same clock the app uses for the dashes, stepped 80 ms a frame. The sheet is zoomed
  // 1.9 times onto the west end of the creek with the app's own scroll-to-zoom, then zoomed back out.
  const zoom = (dy) => `document.querySelector('.sheet-frame canvas').dispatchEvent(new WheelEvent('wheel', { clientX: ${rect.x + rect.width * 0.2256}, clientY: ${rect.y + rect.height * 0.2467}, deltaY: ${dy}, bubbles: true, cancelable: true }));`;
  const dy = Math.log(1.9) / 0.0015;
  await run(`${zoom(-dy)} await wait(500); await paint();`);
  const haulFrames = video ? 105 : 40, haulStep = video ? 1000 / 30 : 80;
  for (let i = 0; i < haulFrames; i++) { await run(`window.__clock(${(i * haulStep).toFixed(2)}); await paint(); await paint();`); await frame('haul', i); }
  console.log('haul: ' + haulFrames + ' frames');
  await run(`window.__clock(null); ${zoom(dy)} await wait(500); await paint();`);

  // Clip 3, sweep: the before-and-after line carried across the aerial photos. 1 is all 2013, 0 is all 2021.
  await run(`A.pickTool('compare'); await wait(300); await A.showAerial(true); await wait(3000); S.swipe.value = 0.985; await paint();`);
  const path = [];
  const across = video ? 84 : 40;
  for (let i = 0; i <= across; i++) path.push(0.985 - 0.97 * ease(i / across));
  if (!video) for (let i = 1; i <= 26; i++) path.push(0.015 + 0.97 * ease(i / 26));
  for (let i = 0; i < path.length; i++) { await run(`S.swipe.value = ${path[i].toFixed(5)}; await paint();`); await frame('sweep', i); }
  console.log('sweep: ' + path.length + ' frames, the line is furthest left on frame ' + across);
  console.log(await run(`return JSON.stringify({ photos: !!S.aerialShown.value, before: S.aerial.value.site.before.date, after: S.aerial.value.site.after.date, totals: [...document.querySelectorAll('.totals .t')].map(t => t.innerText.replace(/\\n/g, ' ')).join(' | ') });`));
  await saveTitles();
} catch (e) { if (e) throw e; } finally { ws.close(); child.kill(); }

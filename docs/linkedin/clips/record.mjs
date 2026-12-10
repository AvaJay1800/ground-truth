// Makes the video: Microsoft Edge encodes the frames from capture.mjs --video one at a time (player.html) and
// this saves the MP4. No other software is needed.
// Usage:  node record.mjs <framesDir> [checkDir] [--check-only]
// With checkDir it also opens the finished video, prints its length and size, and saves a few stills from it.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, normalize, resolve } from 'node:path';

const framesDir = resolve(process.argv[2]);
const checkDir = process.argv[3];
const checkOnly = process.argv.includes('--check-only');   // look at the file already made, without recording again
const here = import.meta.dirname;
const OUT = join(here, '..', 'ground-truth-estimator.mp4');
const WEB = 8791, DEBUG = 9342;
const EDGE = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const count = (clip) => readdirSync(join(framesDir, clip)).filter((f) => f.endsWith('.png')).length;

// A local server for the player page, the frames and the finished file. It listens on this computer only.
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'POST' && url.pathname === '/save') {
    const parts = []; req.on('data', (d) => parts.push(d));
    req.on('end', () => { writeFileSync(OUT, Buffer.concat(parts)); res.end('saved'); });
    return;
  }
  const send = (body, type) => { res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }); res.end(body); };
  if (url.pathname === '/player.html') return send(readFileSync(join(here, 'player.html')), 'text/html');
  if (url.pathname === '/manifest.json') return send(JSON.stringify({ sweep: count('sweep'), layers: count('layers'), haul: count('haul') }), 'application/json');
  if (url.pathname === '/video.mp4' && existsSync(OUT)) {
    // Served in ranges, the way a file on disk is read, so the check can jump to any second.
    const file = readFileSync(OUT), m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
    if (!m) { res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': file.length, 'accept-ranges': 'bytes' }); return res.end(file); }
    const from = m[1] ? Number(m[1]) : file.length - Number(m[2]), to = m[1] && m[2] ? Math.min(Number(m[2]), file.length - 1) : file.length - 1;
    res.writeHead(206, { 'content-type': 'video/mp4', 'content-length': to - from + 1, 'content-range': `bytes ${from}-${to}/${file.length}`, 'accept-ranges': 'bytes' });
    return res.end(file.subarray(from, to + 1));
  }
  if (url.pathname === '/check.html') return send('<!doctype html><body style="margin:0;background:#000"><video id="v" src="/video.mp4" muted playsinline style="display:block;width:540px;height:540px"></video></body>', 'text/html');
  if (url.pathname.startsWith('/frames/')) {
    const file = normalize(join(framesDir, decodeURIComponent(url.pathname.slice('/frames/'.length))));
    if (file.startsWith(framesDir) && existsSync(file)) return send(readFileSync(file), 'image/png');
  }
  res.writeHead(404); res.end('not found');
});
await new Promise((r) => server.listen(WEB, '127.0.0.1', r));

const child = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'record-'))}`, '--no-first-run',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 60 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${DEBUG}/json/list`)).json()).find((t) => t.type === 'page'); } catch { /* not up yet */ } }
if (!target) { child.kill(); server.close(); throw new Error('Edge did not start'); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let seq = 0; const waiting = new Map(); const problems = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
});
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; waiting.set(id, (m) => (m.error ? rej(new Error(method + ': ' + m.error.message)) : res(m.result))); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;

try {
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1080, height: 1080, deviceScaleFactor: 1, mobile: false });
  let d = { seconds: 19.8 };
  if (!checkOnly) {
    await send('Page.navigate', { url: `http://127.0.0.1:${WEB}/player.html` });
    let done;
    for (let i = 0; i < 240 && !done; i++) { await sleep(500); if (problems.length) throw new Error(problems[0]); done = await evaluate('window.__done ? JSON.stringify(window.__done) : null'); }
    if (!done) throw new Error('The encoding did not finish in two minutes');
    d = JSON.parse(done);
    console.log(`Encoded ${d.frames} frames (${d.keyframes} keyframes, ${d.codec}), ${d.seconds.toFixed(1)} s, ${(statSync(OUT).size / 1e6).toFixed(1)} MB`);
    console.log('Wrote ' + OUT);
  }

  if (checkDir) {
    mkdirSync(checkDir, { recursive: true });
    await send('Emulation.setDeviceMetricsOverride', { width: 540, height: 540, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `http://127.0.0.1:${WEB}/check.html` });
    await sleep(800);
    const info = JSON.parse(await evaluate(`new Promise((r) => { const v = document.getElementById('v'); v.preload = 'auto'; let tries = 0;
      const look = () => { const read = v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0;
        if (v.duration > 4 || ++tries > 20 || v.error) r(JSON.stringify({ seconds: v.duration, read, width: v.videoWidth, height: v.videoHeight, error: v.error && v.error.message })); else setTimeout(look, 250); };
      look(); })`));
    console.log('The file plays back as', JSON.stringify(info));
    const length = Math.max(Number.isFinite(info.seconds) ? info.seconds : 0, info.read || 0) || d.seconds;
    for (const share of [0.02, 0.14, 0.26, 0.36, 0.5, 0.6, 0.7, 0.8, 0.9, 0.97]) {
      const t = length * share;
      await evaluate(`new Promise((r) => { const v = document.getElementById('v'); v.onseeked = () => requestAnimationFrame(() => requestAnimationFrame(r)); v.currentTime = ${t.toFixed(3)}; })`);
      const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
      writeFileSync(join(checkDir, `at-${t.toFixed(1).padStart(4, '0')}s.jpg`), Buffer.from(shot.data, 'base64'));
    }
    // Steps through the sweep a frame at a time and finds the before-and-after line in each, to show it moves evenly.
    const line = JSON.parse(await evaluate(`(async () => { const v = document.getElementById('v'), c = new OffscreenCanvas(1080, 200), x = c.getContext('2d', { willReadFrequently: true });
      const at = (n) => new Promise((r) => { v.onseeked = () => requestAnimationFrame(() => requestAnimationFrame(() => { x.drawImage(v, 0, 200, 1080, 200, 0, 0, 1080, 200); r(x.getImageData(0, 0, 1080, 200).data); })); v.currentTime = (n + 0.5) / 30; });
      const end = (await at(150)).slice(), out = [];
      for (let n = 20; n <= 118; n++) { const d = await at(n); let edge = 0;
        for (let col = 1079; col >= 0 && !edge; col--) { let sum = 0; for (let row = 0; row < 200; row++) { const i = (row * 1080 + col) * 4; sum += Math.abs(d[i + 1] - end[i + 1]); } if (sum / 200 > 6) edge = col; }
        out.push(edge); }
      return JSON.stringify(out); })()`));
    const steps = line.slice(1).map((x, i) => line[i] - x);
    console.log('Line position, frames 20 to 118:', line.join(' '));
    console.log(`Largest move between two frames: ${Math.max(...steps)} px. Frames where it moved backward: ${steps.filter((x) => x < 0).length}`);
  }
} finally { ws.close(); child.kill(); server.close(); }

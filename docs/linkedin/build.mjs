// Turns slideshow.html into the PDF that LinkedIn takes as a document post, one 1080 by 1350 px page per sheet.
// Usage, from this folder:  node build.mjs [previewDir]
// With previewDir it also saves one PNG per page there and prints how much room each page has left.
// Needs Microsoft Edge and a network connection (the typefaces come from Google Fonts).
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const here = import.meta.dirname;
const previewDir = process.argv[2];
const W = 1080, H = 1350, PORT = 9337;
const EDGE = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

const child = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'slideshow-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 60 && !target; i++) {
  await sleep(250);
  try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page'); } catch { /* not up yet */ }
}
if (!target) { child.kill(); throw new Error('Edge did not start'); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let seq = 0; const waiting = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } });
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; waiting.set(id, (m) => (m.error ? rej(new Error(method + ': ' + m.error.message)) : res(m.result))); ws.send(JSON.stringify({ id, method, params })); });

// Runs inside the page. Measures where every word sits, groups the words into lines, and lists the blocks
// that end badly.
function findStrayLines() {
  const out = [];
  document.querySelectorAll('.page').forEach((page, i) => {
    for (const el of page.querySelectorAll('h1, h2, p:not(.link)')) {
      const lines = [];
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (const m of node.data.matchAll(/\S+/g)) {
          const r = document.createRange(); r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length);
          const b = r.getBoundingClientRect();
          const line = lines.find((l) => Math.abs(l.top - b.top) < 8);
          if (line) { line.words++; line.left = Math.min(line.left, b.left); line.right = Math.max(line.right, b.right); }
          else lines.push({ top: b.top, words: 1, left: b.left, right: b.right });
        }
      }
      if (lines.length < 2) continue;
      lines.sort((a, b) => a.top - b.top);
      const widths = lines.map((l) => l.right - l.left), last = lines.at(-1), share = widths.at(-1) / Math.max(...widths);
      if (last.words < 2 || share < 0.4) out.push('Sheet ' + (i + 1) + ': "' + el.textContent.slice(0, 44) + '" ends on ' + last.words + ' word(s), ' + Math.round(share * 100) + '% of its longest line');
    }
  });
  return out;
}

try {
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: pathToFileURL(join(here, 'slideshow.html')).href });
  await sleep(1500);
  await send('Runtime.evaluate', { awaitPromise: true, expression: 'document.fonts.ready.then(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))))' });

  // Room on each page, in px. The last block is pushed down to sit above the title strip.
  const check = await send('Runtime.evaluate', { returnByValue: true, expression: `[...document.querySelectorAll('.page')].map((p, i) => {
    const top = p.getBoundingClientRect().top; let bottom = 0;
    for (const c of p.children) if (!c.classList.contains('strip')) bottom = Math.max(bottom, c.getBoundingClientRect().bottom - top);
    let wide = 0; for (const e of p.querySelectorAll('*')) if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && getComputedStyle(e).display !== 'inline') wide++;
    const kids = [...p.children].filter((c) => !c.classList.contains('strip'));
    const last = kids.at(-1), prev = kids.at(-2);
    const spare = Math.round(last.getBoundingClientRect().top - prev.getBoundingClientRect().bottom);
    return 'Sheet ' + (i + 1) + ': ' + Math.round(${H} - 128 - bottom) + ' px past the last line (negative is too full), ' + spare + ' px above the last block, ' + wide + ' boxes too wide';
  }).concat('Typefaces loaded: ' + (document.fonts.check('600 96px "Barlow Condensed"') && document.fonts.check('400 38px "Barlow"')))` });
  console.log(check.result.value.join('\n'));

  // Orphans and widows: any block of text whose last line is one word, or under 40% of its longest line.
  const strays = await send('Runtime.evaluate', { returnByValue: true, expression: `(${findStrayLines.toString()})()` });
  console.log(strays.result.value.length ? 'Short last lines:\n' + strays.result.value.join('\n') : 'No short last lines.');

  const count = (await send('Runtime.evaluate', { returnByValue: true, expression: "document.querySelectorAll('.page').length" })).result.value;
  if (previewDir) {
    mkdirSync(previewDir, { recursive: true });
    for (let i = 0; i < count; i++) {
      const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: i * H, width: W, height: H, scale: 1 }, captureBeyondViewport: true });
      writeFileSync(join(previewDir, 'sheet-' + String(i + 1).padStart(2, '0') + '.png'), Buffer.from(shot.data, 'base64'));
    }
  }
  const pdf = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, paperWidth: W / 96, paperHeight: H / 96, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 });
  const out = join(here, 'ground-truth-estimator-slideshow.pdf');
  writeFileSync(out, Buffer.from(pdf.data, 'base64'));
  console.log('Wrote ' + out + ' (' + count + ' pages)');
} finally {
  ws.close(); child.kill();
}

import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { createReadStream, statSync, existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join, extname } from 'node:path';

// In development the pipeline outputs under ../data/derived are served at /data with
// HTTP Range support, which geotiff.js needs to read only the parts of a COG it wants.
// In production the app reads the same files from Cloudflare R2 (VITE_DATA_BASE).
function serveDerivedData(): Plugin {
  const root = resolve(import.meta.dirname, '..', 'data', 'derived');
  const types: Record<string, string> = {
    '.tif': 'image/tiff', '.png': 'image/png', '.json': 'application/json',
  };
  return {
    name: 'serve-derived-data',
    configureServer(server) {
      server.middlewares.use('/data', (req, res, next) => {
        const url = (req.url ?? '/').split('?')[0];
        const file = join(root, decodeURIComponent(url));
        if (!file.startsWith(root)) return next();
        if (!existsSync(file) || !statSync(file).isFile()) {
          // A real 404, not Vite's index.html fallback: MapLibre treats a 404 tile as empty.
          res.statusCode = 404;
          res.end();
          return;
        }
        const size = statSync(file).size;
        res.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream');
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', 'no-cache');
        const range = req.headers.range;
        if (range) {
          const m = /bytes=(\d*)-(\d*)/.exec(range);
          const start = m && m[1] ? Number(m[1]) : 0;
          const end = m && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
          res.statusCode = 206;
          res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
          res.setHeader('Content-Length', end - start + 1);
          createReadStream(file, { start, end }).pipe(res);
        } else {
          res.setHeader('Content-Length', size);
          createReadStream(file).pipe(res);
        }
      });
    },
  };
}

// MapLibre 6 loads its worker with new URL('./maplibre-gl-worker.mjs', import.meta.url),
// which the bundle resolves to /assets/maplibre-gl-worker.mjs. The bundler does not emit
// that file, so without this the production map never starts (the request falls through
// to the site's index.html). Copy the worker, which is self-contained, next to the bundle.
function copyMaplibreWorker(): Plugin {
  return {
    name: 'copy-maplibre-worker',
    apply: 'build',
    generateBundle() {
      const dist = resolve(import.meta.dirname, 'node_modules', 'maplibre-gl', 'dist');
      for (const name of ['maplibre-gl-worker.mjs']) {
        const file = join(dist, name);
        if (existsSync(file)) this.emitFile({ type: 'asset', fileName: `assets/${name}`, source: readFileSync(file) });
      }
    },
  };
}

// Development only: POST a PNG to /__save/<name>.png and it lands in ../docs/img/.
// Used to capture the exported sheet for the README. Not part of the build.
function devSaveImage(): Plugin {
  return {
    name: 'dev-save-image',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__save', (req, res) => {
        const name = (req.url ?? '').replace(/^\//, '').split('?')[0];
        if (req.method !== 'POST' || !/^[a-z0-9-]+\.png$/.test(name)) { res.statusCode = 400; res.end('bad request'); return; }
        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => chunks.push(c));
        req.on('end', () => {
          const dir = resolve(import.meta.dirname, '..', 'docs', 'img');
          mkdirSync(dir, { recursive: true });
          writeFileSync(join(dir, name), Buffer.concat(chunks));
          res.end('saved');
        });
      });
    },
  };
}

export default defineConfig(({ command }) => ({
  // Deployed under daviddonnell.com/demos/ground-truth/; dev serves at the root.
  base: command === 'build' ? '/demos/ground-truth/' : '/',
  plugins: [preact(), serveDerivedData(), copyMaplibreWorker(), devSaveImage()],
  // MapLibre loads its worker with new URL(..., import.meta.url); pre-bundling breaks that path.
  optimizeDeps: { exclude: ['maplibre-gl'] },
  // Two pages: the Oso case study at the root and the estimator at /estimator/.
  build: {
    rollupOptions: {
      input: { main: resolve(import.meta.dirname, 'index.html'), estimator: resolve(import.meta.dirname, 'estimator', 'index.html') },
      // The "-b" keeps each page's script off the address it had on 2026-12-06. That day
      // Cloudflare cached the site's home page under the first main script's address for a
      // year, and a script that has not changed would otherwise build to the same name.
      output: { entryFileNames: 'assets/[name]-[hash]-b.js' },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
}));

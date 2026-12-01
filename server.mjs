// A small static server for local play. The game itself is plain files, so any
// static host (GitHub Pages, for example) can serve it without this script.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', wav: 'audio/wav', mp3: 'audio/mpeg', md: 'text/plain; charset=utf-8' };
const ALLOWED = new Set(['/index.html', '/style.css']);
// Development only. Pages copies index.html, style.css and src/, never this lab.
const LAB = new Set(['index.html', 'lab.css', 'lab.js', 'model.js', 'audio.js', 'voices.js', 'coyote.js', 'coyote-model.js',
  'assets/coyote-local/idle.wav', 'assets/coyote-local/mid.wav', 'assets/coyote-local/load.wav',
  'assets/coyote-local/high.wav', 'assets/coyote-local/incar-reference.wav',
  'assets/engine-low.wav', 'assets/engine-high.wav', 'assets/tire-foley.mp3', 'assets/busted-voice.wav', 'assets/ATTRIBUTION.md']
  .map((file) => `/audio-lab/${file}`));
const SOURCE = /^\/src\/[a-z]+(-[a-z]+)*\.js$/;
const RADIO = /^\/radio\/(ATTRIBUTION\.md|[a-z0-9-]+\/[a-z0-9-]+\.(wav|mp3))$/;
const DEV_VEHICLES = process.env.DEV_VEHICLES === '1';
const DEV_VEHICLE_BAR = '/dev/r2b-vehicle-bar.js';
const port = process.env.PORT !== undefined && process.env.PORT !== '' ? Number(process.env.PORT) : 4190;

// The page asks for the Coyote recordings because of this tag. COYOTE_LOCAL=off removes
// it, to hear the synthesized fallback engine that plays if the recordings can't load.
const COYOTE_TAG = /\s*<meta name="mini-drifters-engine" content="coyote-local">/;

const server = http.createServer(async (req, res) => {
  let path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/audio-lab' && ['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(308, { Location: '/audio-lab/' }); res.end(); return;
  }
  if (path === '/audio-lab/') path = '/audio-lab/index.html';
  if (path === '/') path = '/index.html';
  const allowedDev = DEV_VEHICLES && path === DEV_VEHICLE_BAR;
  if (!['GET', 'HEAD'].includes(req.method) || !(ALLOWED.has(path) || SOURCE.test(path) || RADIO.test(path) || LAB.has(path) || allowedDev)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  try {
    let bytes = await readFile(fileURLToPath(new URL(`.${path}`, import.meta.url)));
    if (path === '/index.html') {
      let html = bytes.toString('utf8');
      if (process.env.COYOTE_LOCAL === 'off') html = html.replace(COYOTE_TAG, '');
      if (DEV_VEHICLES) {
        html = html.replace('</body>', `  <script type="module" src="${DEV_VEHICLE_BAR}"></script>\n</body>`);
      }
      bytes = Buffer.from(html);
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.split('.').pop()], 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : bytes);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${port} is already in use, so the game may already be running.`);
    console.error(`Try http://127.0.0.1:${port}`);
  } else {
    console.error(error);
  }
  process.exitCode = 1;
});

server.listen(port, '127.0.0.1', () => {
  const boundPort = server.address().port;
  console.log(`Mini Drifters: http://127.0.0.1:${boundPort}`);
  console.log('Leave this window open while you play. Close it to stop the game.');
});

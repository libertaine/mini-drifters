// Bounded startup and cleanup helpers for browser and unit tests:
// - startLocalServer(): spawns server.mjs on an ephemeral port (PORT=0) with health check
//   and strict child-only termination.
// - publishedSiteFiles() / startPagesServer(): per-invocation strict GitHub Pages fixture
//   serving only the published runtime allowlist on an ephemeral port with zero shared state.
import { spawn } from 'node:child_process';
import http from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RADIO_FILES } from '../../src/radio-stations.js';

const DEFAULT_ROOT = new URL('../../', import.meta.url);
const DEFAULT_SCRIPT = fileURLToPath(new URL('../../server.mjs', import.meta.url));
const LISTEN_BANNER = /^Mini Drifters: (http:\/\/127\.0\.0\.1:(\d+))$/;

export const PUBLISHED_AUDIO_FILES = Object.freeze([
  'audio-lab/assets/tire-foley.mp3',
  'audio-lab/assets/busted-voice.wav',
  'audio-lab/assets/ATTRIBUTION.md',
  ...['idle', 'mid', 'load', 'high'].map((key) => `audio-lab/assets/coyote-local/${key}.wav`),
]);

const PAGES_MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.md': 'text/plain; charset=utf-8',
});

/** Exact static file allowlist published to GitHub Pages (plus optional test-only extraFiles). */
export async function publishedSiteFiles({ root = DEFAULT_ROOT, extraFiles = [] } = {}) {
  const srcFiles = (await readdir(new URL('src/', root)))
    .filter((name) => name.endsWith('.js'))
    .sort()
    .map((name) => `src/${name}`);
  return [
    'index.html',
    'style.css',
    ...PUBLISHED_AUDIO_FILES,
    ...RADIO_FILES,
    ...srcFiles,
    ...extraFiles,
  ];
}

/**
 * Starts an isolated, ephemeral-port HTTP server serving only allowlisted GitHub Pages assets
 * under `prefix` (default `/mini-drifters/`). Everything outside the allowlist returns 404.
 */
export async function startPagesServer({
  root = DEFAULT_ROOT,
  prefix = '/mini-drifters/',
  extraFiles = [],
  files = null,
  onRequest = null,
} = {}) {
  if (!prefix.startsWith('/') || !prefix.endsWith('/')) {
    throw new RangeError(`Pages server prefix must start and end with "/": ${prefix}`);
  }
  const allowlist = files ? [...files] : await publishedSiteFiles({ root, extraFiles });
  const allowed = new Set(allowlist);

  const server = http.createServer(async (req, res) => {
    try {
      const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
      if (!pathname.startsWith(prefix)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const rel = pathname === prefix ? 'index.html' : pathname.slice(prefix.length);
      if (rel.includes('..') || !allowed.has(rel)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      if (onRequest) onRequest(rel, req);
      const data = await readFile(new URL(rel, root));
      res.writeHead(200, { 'Content-Type': PAGES_MIME_TYPES[extname(rel)] ?? 'application/octet-stream' });
      res.end(data);
    } catch {
      if (!res.headersSent) res.writeHead(404);
      res.end('Not found');
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });

  const { port } = server.address();
  const origin = `http://127.0.0.1:${port}`;
  const url = `${origin}${prefix}`;
  let stopped = false;
  return {
    server,
    port,
    origin,
    url,
    base: url,
    files: Object.freeze([...allowlist]),
    stop: async () => {
      if (stopped) return;
      stopped = true;
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

function stopChild(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, 2000);
    timer.unref?.();
    child.once('exit', () => { clearTimeout(timer); resolve(); });
    try { child.kill(); } catch { clearTimeout(timer); resolve(); }
  });
}

async function verifyServer(url, child) {
  let response;
  try {
    response = await fetch(url);
  } catch (error) {
    throw new Error(`Health check failed for ${url}: ${error.message}`);
  }
  if (child.exitCode !== null || child.signalCode !== null) {
    throw new Error(`Spawned server exited (code=${child.exitCode}, signal=${child.signalCode}) during health check for ${url}`);
  }
  const type = response.headers.get('content-type') ?? '';
  const body = await response.text();
  if (response.status !== 200 || !type.includes('text/html') || !body.includes('<title>Mini Drifters') || !body.includes('src/main.js')) {
    throw new Error(`Unexpected response from ${url} (status=${response.status}, content-type=${type})`);
  }
}

export async function startLocalServer({
  script = DEFAULT_SCRIPT,
  port = 0,
  env = {},
  timeoutMs = 8000,
} = {}) {
  const requestedPort = Number(port);
  if (!Number.isInteger(requestedPort) || requestedPort < 0 || requestedPort > 65535) {
    throw new RangeError(`Invalid port: ${port}`);
  }
  const child = spawn(process.execPath, [script], {
    env: { ...process.env, ...env, PORT: String(requestedPort) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stdout = '';
  let stderr = '';
  let pendingLine = '';

  const banner = await new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    const timer = setTimeout(() => {
      finish(reject, new Error(`Timed out waiting for local server on port ${requestedPort} (${timeoutMs} ms). stdout=${JSON.stringify(stdout)} stderr=${JSON.stringify(stderr)}`));
    }, timeoutMs);
    timer.unref?.();

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      pendingLine += chunk;
      const lines = pendingLine.split(/\r?\n/);
      pendingLine = lines.pop() ?? '';
      for (const line of lines) {
        const match = LISTEN_BANNER.exec(line.trim());
        if (match) {
          const boundPort = Number(match[2]);
          if (requestedPort !== 0 && boundPort !== requestedPort) {
            finish(reject, new Error(`Local server bound port ${boundPort}, expected ${requestedPort}`));
            return;
          }
          finish(resolve, { base: match[1], url: `${match[1]}/`, port: boundPort });
          return;
        }
      }
    });
    child.once('error', (error) => finish(reject, error));
    child.once('exit', (code, signal) => {
      finish(reject, new Error(`Local server failed to start on port ${requestedPort} (code=${code}, signal=${signal}). stdout=${JSON.stringify(stdout.trim())} stderr=${JSON.stringify(stderr.trim())}`));
    });
  }).catch(async (error) => {
    await stopChild(child);
    throw error;
  });

  try {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`Local server exited immediately after startup banner (code=${child.exitCode}, signal=${child.signalCode})`);
    }
    await verifyServer(banner.url, child);
  } catch (error) {
    await stopChild(child);
    throw error;
  }

  let stopped = false;
  return {
    base: banner.base,
    url: banner.url,
    port: banner.port,
    child,
    stop: async () => {
      if (stopped) return;
      stopped = true;
      await stopChild(child);
    },
  };
}

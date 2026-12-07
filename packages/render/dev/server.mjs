/**
 * Demo Server (port 4600-4609, or 6600-6699 for parallel worktrees via EMFORMS_DEMO_PORT)
 *
 * Builds the demo pages and the client bundle with tsdown, then serves them with fake public routes
 * (token, submit, upload, events) that record what the browser sends. No EmDash.
 */

/**
 * External Dependencies
 */
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'tsdown';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, 'dev', '.out', 'demo');
const port = Number(process.env.EMFORMS_DEMO_PORT ?? 4600);
const allowed = (port >= 4600 && port <= 4609) || (port >= 6600 && port <= 6699);
if (!allowed) throw new Error('Demo ports are 4600-4609 or 6600-6699 only.');

/** Builds the page renderer (Node) and the client (browser). */
async function bundle() {
  const common = {
    cwd: root,
    format: 'esm',
    dts: false,
    logLevel: 'error',
    config: false,
    deps: { alwaysBundle: [/./] },
  };
  await build({
    ...common,
    entry: { pages: 'dev/pages.ts' },
    outDir: join(out, 'node'),
    platform: 'node',
    clean: true,
  });
  await build({
    ...common,
    entry: { demo: 'dev/demo-entry.ts' },
    outDir: join(out, 'client'),
    platform: 'browser',
    clean: true,
  });
}

await bundle();
const { renderPage } = await import(pathToFileURL(join(out, 'node', 'pages.mjs')).href);

/** Requests the fake routes saw. */
let log = { token: 0, submits: [], uploads: [], events: [], nojs: [] };
let uploads = 0;

/** Reads a request body. */
function body(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

/** Sends JSON. */
function json(res, status, data) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(data));
}

/** Fake `submit`: JSON path validates the email like the server would; no-JS path answers 303. */
async function submit(req, res) {
  const raw = await body(req);
  if ((req.headers['content-type'] ?? '').startsWith('application/json')) {
    const data = JSON.parse(raw.toString('utf8'));
    log.submits.push({ headers: { 'x-emdash-request': req.headers['x-emdash-request'] }, body: data });
    if (String(data.answers?.q_email ?? '').endsWith('@reject.example.test')) {
      return json(res, 422, { ok: false, errors: [{ fieldId: 'q_email', code: 'INVALID_EMAIL' }] });
    }
    return json(res, 200, { ok: true });
  }
  const text = raw.toString('latin1');
  const back = /name="_back"\r\n\r\n([^\r]*)/.exec(text)?.[1] ?? '/';
  log.nojs.push({ bytes: raw.length, hasToken: text.includes('name="_token"'), back });
  res.writeHead(303, { location: `${back}?emf=ok&nojs=1` });
  res.end();
}

/** Static files from a folder. */
function file(res, path) {
  const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' };
  try {
    const data = readFileSync(path);
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
  const api = '/_emdash/api/plugins/emforms/';
  if (req.method === 'POST' && url.pathname === `${api}token`) {
    log.token += 1;
    await body(req);
    return json(res, 200, { token: 'tok_fresh' });
  }
  if (req.method === 'POST' && url.pathname === `${api}submit`) return submit(req, res);
  if (req.method === 'POST' && url.pathname === `${api}upload`) {
    const data = await body(req);
    uploads += 1;
    log.uploads.push({
      bytes: data.length,
      query: url.search,
      name: req.headers['x-emforms-filename'],
      token: req.headers['x-emforms-token'],
    });
    return json(res, 200, { uploadId: `upl_${uploads}` });
  }
  if (req.method === 'POST' && url.pathname === `${api}events`) {
    log.events.push(JSON.parse((await body(req)).toString('utf8')));
    return json(res, 200, { ok: true });
  }
  if (url.pathname === '/__log') return json(res, 200, log);
  if (url.pathname === '/__reset') {
    log = { token: 0, submits: [], uploads: [], events: [], nojs: [] };
    uploads = 0;
    return json(res, 200, { ok: true });
  }
  if (url.pathname.startsWith('/img/')) {
    // demo card pictures: a tinted square with the card number
    const n = url.pathname.replace(/\D/g, '') || '0';
    const hue = (Number(n) * 70) % 360;
    res.writeHead(200, { 'content-type': 'image/svg+xml' });
    return res.end(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><rect width="4" height="3" fill="hsl(${hue} 60% 80%)"/><circle cx="2" cy="1.5" r=".7" fill="hsl(${hue} 50% 55%)"/></svg>`,
    );
  }
  if (url.pathname.startsWith('/client/')) return file(res, join(out, 'client', url.pathname.slice(8)));
  if (url.pathname.startsWith('/themes/')) return file(res, join(root, 'src', 'themes', url.pathname.slice(8)));
  const html = renderPage(url);
  if (!html) {
    res.writeHead(404);
    return res.end('not found');
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(html);
}).listen(port, '127.0.0.1', () => process.stdout.write(`emforms demo on http://127.0.0.1:${port}/\n`));

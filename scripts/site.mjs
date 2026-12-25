// Dependency-free helper for this site. Needs Node 18+ and Chrome, Chromium or Edge.
//
//   node scripts/site.mjs check           verify pages/, pages.json and thumbs/ agree
//   node scripts/site.mjs thumb <path>    screenshot a page, e.g. pages/foo.html
//                         [--wait <ms>]   time to let the page render (default 5000)
//   node scripts/site.mjs serve [port]    preview the site locally (default 8000)
//
// Set CHROME_PATH if the browser is not found automatically.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm',
};

function fail(message) {
  console.error(message);
  process.exit(1);
}

function serve(port) {
  const server = createServer((req, res) => {
    try {
      if (req.url.startsWith('/__frame?')) {
        // Headless Chrome lays pages out in a smaller viewport, then resizes for the screenshot.
        // A fixed-size frame gives the page a true 1280x800 viewport from the start.
        const src = '/' + req.url.slice('/__frame?'.length).replace(/["<>]/g, '');
        res.writeHead(200, { 'content-type': types['.html'] });
        res.end(`<!DOCTYPE html><style>body{margin:0;overflow:hidden;background:#fff}iframe{display:block;border:0}</style>
<iframe src="${src}" width="1280" height="800"></iframe>`);
        return;
      }
      let file = resolve(root, '.' + decodeURIComponent(req.url.split('?')[0]));
      if (file !== root && !file.startsWith(root + sep)) throw new Error('outside root');
      if (statSync(file).isDirectory()) file = join(file, 'index.html');
      const body = readFileSync(file);
      res.writeHead(200, { 'content-type': types[extname(file).toLowerCase()] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end('Not found');
    }
  });
  return new Promise((ok, no) => server.once('error', no).listen(port, '127.0.0.1', () => ok(server)));
}

function findBrowser() {
  const { CHROME_PATH, PATH = '', PROGRAMFILES, LOCALAPPDATA } = process.env;
  if (CHROME_PATH) return CHROME_PATH;
  const windows = ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe'];
  const candidates = [
    ...[PROGRAMFILES, process.env['PROGRAMFILES(X86)'], LOCALAPPDATA]
      .filter(Boolean).flatMap((dir) => windows.map((exe) => join(dir, exe))),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    ...PATH.split(':').flatMap((dir) =>
      ['google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge'].map((exe) => join(dir, exe))),
  ];
  return candidates.find((file) => existsSync(file)) ?? fail('No Chrome or Edge found. Set CHROME_PATH.');
}

// pages/foo.html -> thumbs/foo.png, pages/foo/index.html -> thumbs/foo.png
const thumbFor = (page) =>
  page.replace(/^pages\//, 'thumbs/').replace(/\/index\.html$/i, '').replace(/\.html$/i, '') + '.png';

async function thumb(arg, wait) {
  const page = arg?.replaceAll('\\', '/').replace(/^\.\//, '');
  if (!page || !/^pages\/.+\.html$/i.test(page)) fail('Usage: thumb pages/<name>.html [--wait <ms>]');
  if (!existsSync(join(root, page))) fail(`${page} does not exist`);
  if (!(wait > 0)) fail('--wait needs a positive number of milliseconds');

  const out = join(root, thumbFor(page));
  const browser = findBrowser();
  mkdirSync(dirname(out), { recursive: true });
  rmSync(out, { force: true });
  const profile = mkdtempSync(join(tmpdir(), 'slop-thumb-'));
  const server = await serve(0);
  const url = `http://127.0.0.1:${server.address().port}/__frame?${page.split('/').map(encodeURIComponent).join('/')}`;

  const child = spawn(browser, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--mute-audio',
    `--user-data-dir=${profile}`, '--window-size=1280,800', `--virtual-time-budget=${wait}`,
    `--screenshot=${out}`, url,
  ], { stdio: 'ignore' });
  const timer = setTimeout(() => child.kill(), wait + 30000);
  await new Promise((done) => child.once('close', done).once('error', done));
  clearTimeout(timer);
  server.closeAllConnections();
  server.close();
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch { /* a leftover temp profile is harmless */ }

  if (!existsSync(out)) fail('The browser did not produce a screenshot.');
  console.log(`Wrote ${thumbFor(page)}`);
}

function check() {
  const problems = [];
  const files = (dir, ext) => !existsSync(join(root, dir)) ? [] :
    readdirSync(join(root, dir), { recursive: true })
      .map((file) => `${dir}/${file.replaceAll('\\', '/')}`)
      .filter((file) => file.toLowerCase().endsWith(ext));
  const entries = JSON.parse(readFileSync(join(root, 'pages.json'), 'utf8'));
  const pages = files('pages', '.html');
  const paths = entries.map((entry) => entry.path);
  // Files next to an index.html belong to that page and need no entry of their own.
  const owned = (page) => pages.some((other) =>
    other !== page && other.endsWith('/index.html') && page.startsWith(other.slice(0, -'index.html'.length)));

  for (const page of pages) {
    if (!paths.includes(page) && !owned(page)) problems.push(`${page}: not listed in pages.json`);
  }
  entries.forEach((entry, i) => {
    const name = entry.path ?? `entry ${i}`;
    for (const key of ['path', 'title', 'description', 'thumb', 'added']) {
      if (typeof entry[key] !== 'string' || !entry[key]) problems.push(`${name}: missing "${key}"`);
    }
    if (entry.added && !/^\d{4}-\d{2}-\d{2}$/.test(entry.added)) problems.push(`${name}: "added" must be YYYY-MM-DD`);
    if (paths.indexOf(entry.path) !== i) problems.push(`${name}: listed more than once`);
    if (entry.path && !pages.includes(entry.path)) problems.push(`${name}: page file does not exist`);
    if (entry.thumb && !existsSync(join(root, entry.thumb))) problems.push(`${name}: ${entry.thumb} does not exist`);
  });
  const used = new Set(entries.map((entry) => entry.thumb));
  for (const file of files('thumbs', '.png')) {
    if (!used.has(file)) problems.push(`${file}: not used by any page`);
  }

  if (problems.length) fail(problems.join('\n'));
  console.log(`OK: ${entries.length} page(s)`);
}

const [command, ...args] = process.argv.slice(2);
if (command === 'check') {
  check();
} else if (command === 'thumb') {
  const flag = args.indexOf('--wait');
  const wait = flag < 0 ? 5000 : Number(args.splice(flag, 2)[1]);
  await thumb(args[0], wait);
} else if (command === 'serve') {
  const server = await serve(Number(args[0] ?? 8000));
  console.log(`http://localhost:${server.address().port}/`);
} else {
  fail('Usage: node scripts/site.mjs check | thumb <path> [--wait <ms>] | serve [port]');
}

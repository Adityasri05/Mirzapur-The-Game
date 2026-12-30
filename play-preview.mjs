import { spawn } from 'node:child_process';
import { createReadStream, existsSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./dist/', import.meta.url));
const host = '127.0.0.1';
const port = Number(process.env.MIRZAPUR_PREVIEW_PORT ?? 4175);
const address = `http://${host}:${port}/`;
const types = {
  '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.html': 'text/html; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.wasm': 'application/wasm',
};

if (!existsSync(join(root, 'index.html'))) {
  console.error('Preview files are missing. Extract the whole playtest ZIP or run npm run build.');
  process.exit(1);
}

const files = new Map();
function indexFiles(directory, route) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    const url = `${route}/${encodeURIComponent(entry.name)}`;
    if (entry.isDirectory()) indexFiles(path, url);
    if (entry.isFile()) files.set(url, path);
  }
}
indexFiles(root, '');
files.set('/', files.get('/index.html'));

const server = createServer((request, response) => {
  const route = request.url.split('?')[0];
  // Vite replaces hashed assets on rebuild. Refresh the allowlist with the HTML.
  if ((route === '/' || route === '/index.html') && existsSync(join(root, 'index.html'))) {
    files.clear();
    indexFiles(root, '');
    files.set('/', files.get('/index.html'));
  }
  const path = files.get(route);
  if (!path) {
    response.writeHead(404).end('File not found');
    return;
  }
  response.setHeader('Content-Type', types[extname(path)] ?? 'application/octet-stream');
  createReadStream(path).on('error', () => response.destroy()).pipe(response);
});

server.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE'
    ? `Port ${port} is in use. Open ${address} if Mirzapur is already running.`
    : error.message);
  process.exitCode = 1;
});
server.listen(port, host, () => {
  console.log(`Mirzapur preview is running at ${address}\nKeep this window open while you play.`);
  if (process.argv.includes('--open') && process.platform === 'win32') {
    spawn('rundll32.exe', ['url.dll,FileProtocolHandler', address], { stdio: 'ignore' })
      .on('error', () => console.log(`Open ${address} in your browser.`));
  }
});

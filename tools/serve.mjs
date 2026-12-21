// Minimal static server for previewing dist/ locally: deno run -A tools/serve.mjs [port]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localConfig, relay } from './guide-relay.mjs';
import { spawn } from 'node:child_process';

const ROOT = fileURLToPath(new URL('../dist/', import.meta.url));
const PORT = +(process.argv[2] || 8642);
const useOllama = process.argv.includes('--ollama');
let config;
try {
  config = useOllama ? await (await import('./ollama.mjs')).ollamaConfig(process.env.UTSC_GUIDE_MODEL) : localConfig(process.env);
} catch (e) {
  console.error('Could not start the guide service.', e.message);
  process.exit(1);
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png' };

Object.assign(TYPES, { '.webp':'image/webp', '.jpg':'image/jpeg', '.glb':'model/gltf-binary' });
const server = createServer(async (req, res) => {
  if (req.url === '/api/guide') return relay(req, res, config);
  let path;
  try { path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, ''); }
  catch { return res.writeHead(400).end(); }
  const file = join(ROOT, path.endsWith('/') || path === '' ? join(path, 'index.html') : path);
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  try {
    let body = await readFile(file);
    if (config && extname(file) === '.html') {
      body = body.toString('utf8').replace('</head>', '<meta name="guide-relay" content="' + encodeURIComponent(config.model || config.provider) + '"></head>');
    }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
});
server.listen(PORT, config ? '127.0.0.1' : undefined, () => {
  const origin = 'http://' + (config ? '127.0.0.1' : 'localhost') + ':' + server.address().port + '/';
  const url = origin + (useOllama ? '?lang=zh&guide=mei' : '');
  console.log('Serving the campus on ' + url);
  if (useOllama && process.platform === 'win32' && process.argv.includes('--open')) {
    spawn('explorer.exe',[url],{windowsHide:true,stdio:'ignore'}).on('error',()=>console.log('Open ' + url));
  }
});

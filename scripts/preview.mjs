import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import worker from '../likes-worker/worker.mjs';
import projects from '../data/projects.json' with { type: 'json' };
import { localDB } from './local-db.mjs';
import { pickupCatalog, withArtwork } from './pickup.mjs';
import { patchReplay, replayFiles } from './replay.mjs';
import { attachGameAds } from './game-ads.mjs';
import { addPlayTracking } from './play-tracking.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const DB = localDB();
const previewId = crypto.randomUUID();
const snapshot = await readFile(join(root, 'work/ga-preview.json'), 'utf8').then(JSON.parse).catch(() => ({}));
const catalog = JSON.stringify(await pickupCatalog(projects, join(root, 'public')));
const port = Number(process.env.PORT || 4173);
const site = 'http://127.0.0.1:' + port;
const entries = new Map(projects.filter(p => ['game', 'tool'].includes(p.kind)).map(p => [p.url + 'index.html', p]));
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.wasm': 'application/wasm',
};
const api = (path, body) => worker.fetch(new Request(site + path, {
  method: body ? 'POST' : 'GET', headers: { Origin: 'https://uimemocho.github.io' }, body,
}), { DB });

if (process.argv.includes('--sample')) {
  for (const [slug, count] of Object.entries({
    'wild-taxi': 86, 'nekomori-parfait': 64, 'dopamon': 53, 'cho-sauna': 37, 'cho-toshiotoko': 29,
  })) {
    for (let i = 0; i < count; i++) await api('/plays', slug);
  }
}

createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const send = (status, body = '', type = 'text/plain') => {
    res.writeHead(status, { 'Content-Type': type });
    res.end(body);
  };
  try {
    if ('http://' + req.headers.host !== site) return send(403);
    let path = decodeURIComponent(new URL(req.url, site).pathname);
    if (['/plays', '/uses', '/visits'].includes(path)) {
      if (process.argv.includes('--offline')) return send(503);
      if (req.method === 'POST' && req.headers.origin !== site) return send(403);
      let body = '';
      for await (const part of req) {
        body += part;
        if (body.length > 100) return send(413);
      }
      if (path !== '/visits' && body && !entries.has('/apps/' + body + '/index.html')) return send(400);
      const result = await api(path, body || undefined);
      if (path === '/plays' && req.method === 'GET' && result.ok) {
        // A dated GA4 snapshot for local evaluation only. Never ship this to Pages.
        const stats = await result.json();
        Object.assign(stats, snapshot, { previewId });
        return send(200, JSON.stringify(stats), types['.json']);
      }
      return send(result.status, await result.text(), types['.json']);
    }
    if (path === '/data/projects.json') return send(200, catalog, types['.json']);
    if (path === '/data/likes.json') return send(200, JSON.stringify({ endpoint: site }), types['.json']);
    if (path.endsWith('/')) path += 'index.html';
    const direct = ['/index.html', '/privacy.html', '/app.js', '/styles.css'].includes(path);
    const file = resolve(root, direct ? '.' + path : 'public' + path);
    if (!direct && !file.startsWith(resolve(root, 'public') + sep)) return send(403);
    let data = await readFile(file);
    const project = entries.get(path);
    if (process.argv.includes('--ads') && path.endsWith('.js')) {
      const [, , slug, name] = path.split('/');
      if (path === '/apps/' + slug + '/' + name && entries.has('/apps/' + slug + '/index.html') && replayFiles(slug).includes(name)) {
        data = patchReplay(data.toString(), slug, name);
      }
    }
    if (project?.kind === 'game' && process.argv.includes('--ads')) {
      data = attachGameAds(data.toString(), project, 'local');
    }
    if (project) data = addPlayTracking(withArtwork(data.toString(), project), project.slug, site, site, project.kind);
    if (path === '/index.html' && process.argv.includes('--sample')) {
      data = data.toString().replace('<body id="top">', '<body id="top" data-sample>');
    }
    send(200, data, types[extname(path)] || 'application/octet-stream');
  } catch {
    send(404, 'Not found');
  }
}).listen(port, '127.0.0.1', () => console.log('Local preview: ' + site));

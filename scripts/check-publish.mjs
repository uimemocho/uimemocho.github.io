// Read-only checks for both the source tree and the assembled Pages artifact.
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { integration } from './game-ad-hooks.mjs';
import { addPlayTracking } from './play-tracking.mjs';

const built = process.argv[2];
const root = built || 'public';
const projects = JSON.parse(await readFile(join(built || '.', 'data/projects.json'), 'utf8'));
const seen = new Set();
let ready = 0;
const site = 'https://uimemocho.github.io';
assert.ok(Array.isArray(projects) && projects.length, 'Empty catalog');
for (const p of projects) {
  const { slug, kind, url, thumbnail } = p;
  assert.match(slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert.ok(slug.length <= 100 && !seen.has(slug), 'Duplicate or long slug: ' + slug);
  seen.add(slug);
  assert.ok(['game', 'tool'].includes(kind), 'Invalid kind: ' + slug);
  assert.equal(url, '/apps/' + slug + '/');
  assert.ok(p.title?.trim() && p.description?.trim(), 'Missing title or description: ' + slug);
  for (const key of ['publishedAt', 'updatedAt']) assert.ok(Number.isFinite(Date.parse(p[key])), slug + ': ' + key);
  const image = new URL(thumbnail, site);
  assert.equal(image.origin, site);
  assert.match(image.pathname, /^\/project-thumbnails\//);
  const info = await stat(join(root, image.pathname));
  assert.ok(info.isFile() && info.size, 'Missing image: ' + slug);
  const html = await readFile(join(root, url, 'index.html'), 'utf8');
  assert.match(html, /<\/head>/i, slug + ': missing </head>');
  if (built) {
    const markers = html.split('data-uimemocho-h5').length - 1;
    assert.ok(markers <= (kind === 'game' ? 1 : 0), slug + ': unexpected ad runtime');
    ready += markers;
  } else {
    if (integration(p, html)) ready++;
    assert.ok(!html.includes('data-uimemocho-play'), slug + ': tracking is added at deploy time');
  }
  const output = built ? html : addPlayTracking(html, slug, site, site, kind);
  assert.equal(output.split('data-uimemocho-play').length, 2, slug + ': expected one tracker');
  assert.ok(output.includes(kind === 'game' ? '"event":"game_play"' : '"event":"tool_use"'), slug + ': wrong event');
  if (built) assert.ok(output.includes('data-uimemocho-analytics'), slug + ': missing GA4');
}
const games = projects.filter(p => p.kind === 'game').length;
console.log('OK: ' + games + ' games, ' + (projects.length - games) + ' tools, ' + seen.size + ' thumbnails');
console.log('H5 ' + (built ? 'enabled' : 'integrated') + ': ' + ready + ' games');

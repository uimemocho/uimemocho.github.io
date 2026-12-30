// Read public assets only. No page execution, test plays or visit registrations.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';

const origin = 'https://uimemocho.github.io';
const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
async function get(path) {
  const url = new URL(path, origin);
  assert.equal(url.origin, origin);
  url.searchParams.set('revision', sha);
  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20000) });
  assert.ok(res.ok, path + ': HTTP ' + res.status);
  return res;
}
const revision = (await (await get('/revision.txt')).text()).trim();
assert.equal(revision, sha, 'Pages is serving a different commit. Check the deployment before retrying.');
const projects = await (await get('/data/projects.json')).json();
const local = JSON.parse(await readFile('data/projects.json', 'utf8'));
assert.equal(projects.length, local.length);
const html = await (await get('/')).text();
assert.ok(html.includes('id="project-grid"') && html.includes('data-uimemocho-analytics'));
const requested = process.argv.slice(2);
const targets = requested.length ? requested : ['game', 'tool'].map(kind => projects.findLast(p => p.kind === kind)?.slug).filter(Boolean);
for (const slug of targets) {
  const p = projects.find(item => item.slug === slug);
  assert.ok(p, 'Missing live project: ' + slug);
  const { pickupImage, ...entry } = p;
  assert.deepEqual(entry, local.find(item => item.slug === slug));
  const doc = await (await get(p.url)).text();
  assert.equal(doc.split('data-uimemocho-play').length, 2, slug + ': missing or duplicate tracker');
  assert.ok(doc.includes('data-uimemocho-analytics') && doc.includes(p.kind === 'game' ? '"event":"game_play"' : '"event":"tool_use"'));
  for (const image of new Set([p.thumbnail, pickupImage].filter(Boolean))) {
    const res = await get(image);
    assert.match(res.headers.get('Content-Type'), /^image\//);
    assert.ok((await res.arrayBuffer()).byteLength);
  }
  const ads = doc.split('data-uimemocho-h5').length - 1;
  assert.ok(ads <= (p.kind === 'game' ? 1 : 0), slug + ': unexpected H5 runtime');
  console.log('OK', p.kind, origin + p.url, 'H5', ads ? 'enabled' : 'off');
}
const { endpoint } = await (await get('/data/likes.json')).json();
assert.equal(endpoint, 'https://uimemocho-likes.uimemocho.workers.dev');
const res = await fetch(endpoint + '/plays', { headers: { Origin: origin }, signal: AbortSignal.timeout(15000) });
assert.ok(res.ok, 'Worker HTTP ' + res.status);
assert.equal(res.headers.get('Access-Control-Allow-Origin'), origin);
const data = await res.json();
assert.ok(Array.isArray(data.counts) && Array.isArray(data.uses) && data.visitors && !data.previewId);
console.log('OK: Pages', revision, 'catalog', projects.length, 'counter', data.day, 'GA4 through', data.summary?.end || 'pending');

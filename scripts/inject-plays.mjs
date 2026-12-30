import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { addPlayTracking } from './play-tracking.mjs';

const root = process.argv[2] || '_site';
const data = async name => JSON.parse(await readFile(join(root, 'data', name + '.json'), 'utf8'));
const projects = (await data('projects')).filter(p => ['game', 'tool'].includes(p.kind));
const site = 'https://uimemocho.github.io';
const api = new URL((await data('likes')).endpoint);
if (api.protocol !== 'https:') throw new Error('Invalid counter endpoint');

for (const { slug, kind } of projects) {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error('Invalid slug');
  const file = join(root, 'apps', slug, 'index.html');
  const html = await readFile(file, 'utf8');
  await writeFile(file, addPlayTracking(html, slug, site, api.href, kind));
}
console.log('First interaction tracking added to ' + projects.length + ' projects.');

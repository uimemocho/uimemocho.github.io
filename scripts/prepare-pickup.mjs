import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pickupCatalog, withArtwork } from './pickup.mjs';

const root = process.argv[2] || '_site';
const file = join(root, 'data', 'projects.json');
const catalog = JSON.parse(await readFile(file, 'utf8'));
await writeFile(file, JSON.stringify(await pickupCatalog(catalog, root)));
for (const project of catalog.filter(p => p.shareImage)) {
  if (project.url !== '/apps/' + project.slug + '/') throw new Error('Invalid project URL');
  const path = join(root, project.url, 'index.html');
  const html = withArtwork(await readFile(path, 'utf8'), project);
  if (!html.includes('content="https://uimemocho.github.io' + project.shareImage + '"')) {
    throw new Error('Missing share image for ' + project.slug);
  }
  await writeFile(path, html);
}

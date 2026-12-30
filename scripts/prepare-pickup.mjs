import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pickupCatalog } from './pickup.mjs';

const root = process.argv[2] || '_site';
const file = join(root, 'data', 'projects.json');
const catalog = JSON.parse(await readFile(file, 'utf8'));
await writeFile(file, JSON.stringify(await pickupCatalog(catalog, root)));

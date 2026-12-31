import * as fs from 'node:fs/promises';
import { join } from 'node:path';

// Only reference images already shipped with the game. Never fetch external metadata.
export async function pickupCatalog(projects, root, files = fs) {
  const games = projects.filter(p => p.kind === 'game' && /^[a-z0-9-]+$/.test(p.slug));
  const images = new Map();
  await Promise.all(games.map(async ({ slug, shareImage }) => {
    if (shareImage === '/project-thumbnails/opengraph/' + slug + '.jpg') {
      const file = await files.stat(join(root, shareImage));
      if (file.size && file.size <= 300 * 1024) images.set(slug, shareImage);
      return;
    }
    const base = '/apps/' + slug + '/';
    const origin = 'https://uimemocho.github.io';
    try {
      const html = await files.readFile(join(root, base, 'index.html'), 'utf8');
      const meta = html.match(/<meta\b[^>]*\bproperty\s*=\s*["']og:image["'][^>]*>/i)?.[0];
      const value = meta?.match(/\bcontent\s*=\s*["']([^"']+)["']/i)?.[1];
      if (!value) return;
      const image = new URL(value, origin + base);
      if (image.origin !== origin || !image.pathname.startsWith(base) ||
          !/\.(?:webp|png|jpe?g|avif)$/i.test(image.pathname)) return;
      const file = await files.stat(join(root, image.pathname));
      if (file.isFile() && file.size > 0 && file.size <= 300 * 1024) {
        images.set(slug, image.pathname + image.search);
      }
    } catch { /* The catalog thumbnail remains the default. */ }
  }));
  return projects.map(p => images.has(p.slug) ? { ...p, pickupImage: images.get(p.slug) } : p);
}

// Change sharing metadata only in the preview or assembled Pages HTML.
export function withArtwork(html, project) {
  if (!project.shareImage) return html;
  if (project.shareImage !== '/project-thumbnails/opengraph/' + project.slug + '.jpg' ||
      !/^[a-z0-9-]+$/.test(project.slug)) throw new Error('Unexpected artwork path: ' + project.slug);
  const image = 'https://uimemocho.github.io' + project.shareImage;
  const title = project.title.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  const tags = [
    ['og:image', image], ['og:image:width', '1200'], ['og:image:height', '630'],
    ['og:image:type', 'image/jpeg'], ['og:image:alt', title],
    ['twitter:card', 'summary_large_image'], ['twitter:image', image], ['twitter:image:alt', title]
  ];
  return html.replace(/<head\b[^>]*>[\s\S]*?<\/head>/i, head => {
    const clean = head.replace(/<meta\b[^>]*\b(?:name|property)\s*=\s*["'](?:og:image(?::[\w-]+)?|twitter:(?:image(?::[\w-]+)?|card))["'][^>]*>/gi, '');
    for (const key of ['og:title', 'twitter:title']) {
      if (!clean.includes(key)) tags.push([key, title]);
    }
    const meta = tags.map(([key, value]) =>
      '<meta ' + (key.startsWith('og:') ? 'property' : 'name') + '="' + key + '" content="' + value + '">');
    return clean.replace(/<\/head>$/i, () => meta.join('\n') + '\n</head>');
  });
}

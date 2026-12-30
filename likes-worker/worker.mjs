import { syncTrends, trends } from './trends.mjs';
import projects from '../data/projects.json' with { type: 'json' };
const origin = 'https://uimemocho.github.io';

// Refresh published slugs without needing a Worker redeploy for each new app.
export function createProjectValidator(initialProjects, fetchCatalog = fetch) {
  const bySlug = catalog => new Map(catalog.map(p => [p.slug, p.kind]));
  const bundled = bySlug(initialProjects);
  let published = new Map();
  let refreshedAt = -Infinity;
  let pending;
  return async (slug, kind = 'game') => {
    if (typeof slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 100) return false;
    if (bundled.has(slug)) return bundled.get(slug) === kind;
    if (Date.now() - refreshedAt >= 60_000) {
      pending ??= (async () => {
        const response = await fetchCatalog(origin + '/data/projects.json', {
          cache: 'no-store', signal: AbortSignal.timeout(4000),
        });
        if (!response.ok) throw new Error('Catalog unavailable');
        const catalog = await response.json();
        if (!Array.isArray(catalog) || !catalog.every(p => p && typeof p.slug === 'string')) {
          throw new Error('Invalid catalog');
        }
        published = bySlug(catalog);
        refreshedAt = Date.now();
      })();
      try { await pending; } finally { pending = undefined; }
    }
    return published.get(slug) === kind;
  };
}
const isProject = createProjectValidator(projects);
const toolPrefix = '@tool:';

export function dateJST(time = Date.now()) {
  return new Date(time + 9 * 3600_000).toISOString().slice(0, 10);
}

// Only aggregates are stored. The two increments commit together in one D1 batch.
const schema = `CREATE TABLE IF NOT EXISTS plays (
  day TEXT NOT NULL, slug TEXT NOT NULL, count INTEGER NOT NULL,
  PRIMARY KEY(day, slug)
) WITHOUT ROWID`;
const increment = `INSERT INTO plays (day, slug, count) VALUES (?, ?, 1)
  ON CONFLICT(day, slug) DO UPDATE SET count = count + 1`;
const readCounts = `SELECT a.slug, a.count AS total, COALESCE(b.count, 0) AS today
  FROM plays a LEFT JOIN plays b ON b.day = ? AND a.slug = b.slug
  WHERE a.day = 'total'`;

const weekly = `SELECT slug, SUM(count) AS week FROM plays WHERE day BETWEEN ? AND ? AND slug != '@visits'
  GROUP BY slug ORDER BY week DESC, slug`;

async function run(db, queries) {
  try {
    return await db.batch(queries);
  } catch (error) {
    // Bootstrap the existing binding on first use. No changes to historical votes.
    if (!/no such table: (?:main\.)?plays\b/i.test(error.message)) throw error;
    await db.batch([db.prepare(schema)]);
    return db.batch(queries);
  }
}

export default {
  async scheduled(_event, env) {
    await syncTrends(env);
  },
  async fetch(request, env) {
    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin',
      'Cache-Control': 'no-store',
    };
    const reply = (body, status = 200) => Response.json(body, { status, headers });
    if (request.headers.get('Origin') !== origin) return reply({ error: 'Origin not allowed' }, 403);
    const path = new URL(request.url).pathname;
    if (!['/plays', '/uses', '/visits'].includes(path)) return reply({ error: 'Not found' }, 404);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const db = env.DB;
    const day = dateJST();
    try {
      if (path === '/plays' && request.method === 'GET') {
        const [rows, recent] = await run(db, [
          db.prepare(readCounts).bind(day),
          db.prepare(weekly).bind(dateJST(Date.now() - 6 * 86400000), day),
        ]);
        const popular = recent.results.filter(row => !row.slug.startsWith(toolPrefix)).slice(0, 30);
        const analytics = await trends(env, popular.map(row => row.slug));
        const weeks = new Map(recent.results.map(row => [row.slug, row.week]));
        const visitors = rows.results.find(row => row.slug === '@visits') || { today: 0, total: 0 };
        const counts = [], uses = [];
        for (const row of rows.results) {
          if (row === visitors) continue;
          const tool = row.slug.startsWith(toolPrefix);
          const slug = tool ? row.slug.slice(toolPrefix.length) : row.slug;
          (tool ? uses : counts).push({ ...row, slug, week: weeks.get(row.slug) || 0 });
        }
        return reply({ day, visitors, ...analytics, counts, uses });
      }
      if (request.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
      if (Number(request.headers.get('Content-Length')) > 100) return reply({ error: 'Request too large' }, 413);
      const value = await request.text();
      let slug = '@visits';
      if (path === '/visits') {
        if (value !== day) return reply({ error: 'Stale date' }, 409);
      } else {
        const tool = path === '/uses';
        if (!(await isProject(value, tool ? 'tool' : 'game'))) return reply({ error: 'Invalid project' }, 400);
        slug = tool ? toolPrefix + value : value;
      }
      await run(db, [day, 'total'].map(key => db.prepare(increment).bind(key, slug)));
      return new Response(null, { status: 204, headers });
    } catch (error) {
      console.error('Play counter unavailable', error.message);
      return reply({ error: 'Plays unavailable' }, 503);
    }
  },
};

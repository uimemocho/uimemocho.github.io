import launch from './launch-stats.json' with { type: 'json' };

// Only the scheduled task calls Google. Return approved site totals and ordered slugs.
const tokenUrl = 'https://oauth2.googleapis.com/token';
const bytes = new TextEncoder();
const base64url = data => btoa(String.fromCharCode(...new Uint8Array(data)))
  .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const encode = value => base64url(bytes.encode(JSON.stringify(value)));

async function accessToken(account) {
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: 'RS256', typ: 'JWT' });
  const claims = encode({
    iss: account.client_email, scope: 'https://www.googleapis.com/auth/analytics.readonly',
    aud: tokenUrl, iat: now, exp: now + 1800,
  });
  const pem = account.private_key.replace(/-----[^-]+-----|\s/g, '');
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), c => c.charCodeAt(0)),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const input = header + '.' + claims;
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, bytes.encode(input));
  const response = await fetch(tokenUrl, {
    method: 'POST', signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: input + '.' + base64url(signature),
    }),
  });
  if (!response.ok) throw new Error('GA4 authorization failed: ' + response.status);
  const token = (await response.json()).access_token;
  if (!token) throw new Error('No GA4 access token');
  return token;
}

const start = '2026-01-01'; // Before the first release.
async function report(property, stream, token, event, allowed, range = { startDate: '7daysAgo', endDate: 'yesterday' }) {
  if (!/^\d+$/.test(property)) throw new Error('Invalid GA4 property ID');
  if (!/^\d+$/.test(stream)) throw new Error('Invalid GA4 stream ID');
  const response = await fetch('https://analyticsdata.googleapis.com/v1beta/properties/' + property + ':runReport', {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      dateRanges: [range],
      dimensions: [{ name: 'pagePath' }], metrics: [{ name: 'eventCount' }],
      dimensionFilter: {
        andGroup: {
          expressions: [
            { filter: { fieldName: 'eventName', stringFilter: { matchType: 'EXACT', value: event } } },
            { filter: { fieldName: 'streamId', stringFilter: { matchType: 'EXACT', value: stream } } },
          ],
        },
      },
    }),
  });
  if (!response.ok) throw new Error('GA4 report failed: ' + response.status);
  const scores = new Map();
  for (const row of (await response.json()).rows || []) {
    const slug = row.dimensionValues[0].value.match(/^\/apps\/([a-z0-9-]+)(?:\/(?:index\.html)?)?$/)?.[1];
    const count = Number(row.metricValues[0].value);
    if (allowed.has(slug) && Number.isSafeInteger(count) && count > 0) scores.set(slug, (scores.get(slug) || 0) + count);
  }
  if (event === 'page_view') return Object.fromEntries(scores);
  return [...scores.keys()].sort((a, b) => scores.get(b) - scores.get(a) || a.localeCompare(b)).slice(0, 30);
}

async function audience(property, stream, token, end) {
  // Query across all dates and pages at once, never sum daily users.
  const response = await fetch('https://analyticsdata.googleapis.com/v1beta/properties/' + property + ':runReport', {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      dateRanges: [{ startDate: start, endDate: end }],
      metrics: [{ name: 'activeUsers' }, { name: 'screenPageViews' }],
      dimensionFilter: { filter: { fieldName: 'streamId', stringFilter: { matchType: 'EXACT', value: stream } } },
    }),
  });
  if (!response.ok) throw new Error('GA4 audience report failed: ' + response.status);
  const values = (await response.json()).rows?.[0]?.metricValues;
  const users = Number(values?.[0]?.value), views = Number(values?.[1]?.value);
  if (!Number.isSafeInteger(users) || !Number.isSafeInteger(views) || users <= 0 || views <= 0) return null;
  return { start, end, users, views };
}

export async function syncTrends(env) {
  if (!env.GA4_SERVICE_ACCOUNT || !env.GA4_PROPERTY_ID || !env.GA4_STREAM_ID) return;
  const token = await accessToken(JSON.parse(env.GA4_SERVICE_ACCOUNT));
  const args = [env.GA4_PROPERTY_ID, env.GA4_STREAM_ID, token];
  // Only return paths that appear in the published game catalog. Unlisted builds stay private.
  const catalog = await fetch('https://uimemocho.github.io/data/projects.json', {
    cache: 'no-store', signal: AbortSignal.timeout(10000),
  });
  if (!catalog.ok) throw new Error('Catalog unavailable');
  const entries = await catalog.json();
  const games = new Set(entries.filter(p => p.kind === 'game').map(p => p.slug));
  const projects = new Set(entries.filter(p => ['game', 'tool'].includes(p.kind)).map(p => p.slug));
  const end = new Date(Date.now() + 9 * 3600000 - 86400000).toISOString().slice(0, 10);
  const source = env.GA4_PROPERTY_ID + '/' + env.GA4_STREAM_ID;
  const [slugs, summary, viewsByGame, views] = await Promise.all([
    report(...args, 'game_play', games),
    audience(...args, end),
    report(...args, 'page_view', games),
    report(...args, 'page_view', projects, { startDate: start, endDate: end }),
  ]);
  const viewed = Object.keys(viewsByGame).sort((a,b) => viewsByGame[b] - viewsByGame[a]).slice(0,30);
  const db = env.DB;
  await db.batch([db.prepare('CREATE TABLE IF NOT EXISTS trends (id INTEGER PRIMARY KEY, fetched INTEGER, slugs TEXT)')]);
  const write = (id, data) => db.prepare('INSERT OR REPLACE INTO trends VALUES (?, ?, ?)').bind(id, Date.now(), JSON.stringify(data));
  const updates = [write(1, slugs), write(2, { viewed, viewsByGame })];
  if (Object.keys(views).length) updates.push(write(4, { source, end, views }));
  if (summary) {
    // Keep the entire dated report together if GA4 revises its estimate down.
    updates.push(db.prepare(`INSERT INTO trends VALUES (3, ?, ?)
      ON CONFLICT(id) DO UPDATE SET fetched=excluded.fetched, slugs=excluded.slugs
      WHERE json_extract(trends.slugs, '$.source') != ?
        OR (json_extract(trends.slugs, '$.users') <= ?
            AND json_extract(trends.slugs, '$.end') <= ?)`)
      .bind(Date.now(), JSON.stringify({ ...summary, source }), source, summary.users, summary.end));
  }
  await db.batch(updates);
}

export async function trends(env, local) {
  const active = env.GA4_PROPERTY_ID + '/' + env.GA4_STREAM_ID;
  const result = { popular: local };
  // Dated, public-only aggregates from the launch report. Never add them to future totals.
  if (active === '549153460/15404919415') {
    result.summary = launch.summary;
    result.lifetime = launch.lifetime;
    const end = Date.parse(launch.summary.end + 'T23:59:59+09:00');
    if (Date.now() >= end && Date.now() - end < 36 * 3600000) Object.assign(result, launch.week);
  }
  if (env.GA4_SERVICE_ACCOUNT && env.GA4_PROPERTY_ID && env.GA4_STREAM_ID) {
    try {
      const db = env.DB;
      const [report] = await db.batch([db.prepare('SELECT id, slugs FROM trends WHERE id IN (3, 4) OR fetched > ?')
        .bind(Date.now() - 36 * 3600000)]);
      const cache = new Map(report.results.map(row => [row.id, JSON.parse(row.slugs)]));
      const slugs = cache.get(1) || [];
      const week = cache.get(2);
      const { source, ...summary } = cache.get(3) || {};
      const { source: viewSource, ...lifetime } = cache.get(4) || {};
      if (slugs.length >= 5) result.popular = slugs;
      if (week) {
        result.viewed = week.viewed;
        result.viewsByGame = week.viewsByGame;
        delete result.viewPeriod;
      }
      if (source === active && summary.users >= (result.summary?.users || 0)) result.summary = summary;
      if (viewSource === active && lifetime.end >= (result.lifetime?.end || '')) result.lifetime = lifetime;
    } catch { /* No successful sync yet. Keep the counter independent of GA4. */ }
  }
  return result;
}

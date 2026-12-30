import test from 'node:test';
import assert from 'node:assert/strict';
import { localDB } from '../scripts/local-db.mjs';
import worker, { createProjectValidator, dateJST } from '../likes-worker/worker.mjs';

const origin = 'https://uimemocho.github.io';
function setup(t) {
  const DB = localDB();
  t.after(() => DB.close());
  const call = (path, body, from = origin) => worker.fetch(new Request('https://worker.test' + path, {
    method: body === undefined ? 'GET' : 'POST', headers: { Origin: from }, body,
  }), { DB });
  return { call, DB, state: async () => (await call('/plays')).json() };
}

test('daily and lifetime totals use JST, with visits separate and old votes intact', async t => {
  const { call, DB, state } = setup(t);
  t.mock.method(Date, 'now', () => Date.parse('2026-12-31T14:59:59Z'));
  await DB.batch([DB.prepare('CREATE TABLE likes (slug TEXT)'), DB.prepare("INSERT INTO likes VALUES ('old')")]);
  assert.equal((await call('/plays', 'slime-revenge')).status, 204);
  assert.equal((await call('/visits', '2026-12-31')).status, 204);
  await call('/plays', 'slime-revenge');
  assert.deepEqual(await state(), {
    day: '2026-12-31', popular: ['slime-revenge'], visitors: { slug: '@visits', today: 1, total: 1 },
    counts: [{ slug: 'slime-revenge', today: 2, total: 2, week: 2 }], uses: [],
  });
  Date.now.mock.mockImplementation(() => Date.parse('2026-12-31T15:00:00Z'));
  assert.equal(dateJST(), '2027-01-01');
  assert.equal((await call('/visits', '2026-12-31')).status, 409);
  assert.equal((await state()).visitors.today, 0);
  await call('/plays', 'slime-revenge');
  assert.deepEqual((await state()).counts, [{ slug: 'slime-revenge', today: 1, total: 3, week: 3 }]);
  const [votes] = await DB.batch([DB.prepare('SELECT slug FROM likes')]);
  assert.equal(votes.results[0].slug, 'old');
});

test('tool uses stay separate from rankings, visits and plays across midnight', async t => {
  const { call, state } = setup(t);
  t.mock.method(Date, 'now', () => Date.parse('2026-12-31T14:59:59Z'));
  assert.equal((await call('/uses', 'dopamon')).status, 400);
  assert.equal((await call('/plays', 'puni-lab')).status, 400);
  assert.equal((await call('/uses', '@visits')).status, 400);
  assert.equal((await call('/uses', 'puni-lab')).status, 204);
  assert.equal((await call('/plays', 'dopamon')).status, 204);
  Date.now.mock.mockImplementation(() => Date.parse('2026-12-31T15:00:00Z'));
  await call('/uses', 'puni-lab');
  const data = await state();
  assert.deepEqual(data.uses, [{ slug: 'puni-lab', total: 2, today: 1, week: 2 }]);
  assert.deepEqual(data.popular, ['dopamon']);
  assert.deepEqual(data.counts, [{ slug: 'dopamon', total: 1, today: 0, week: 1 }]);
  assert.equal(data.visitors.total, 0);
});

test('empty database, invalid routes, origin, slug and oversized payload', async t => {
  const { call, state } = setup(t);
  assert.equal((await call('/plays', 'rubik-3d', 'https://other.test')).status, 403);
  assert.equal((await call('/likes', 'rubik-3d')).status, 404);
  assert.equal((await call('/plays', '../missing')).status, 400);
  assert.equal((await call('/plays', '@visits')).status, 400);
  assert.equal((await call('/plays', 'x'.repeat(101))).status, 400);
  assert.deepEqual((await state()).counts, []);
  assert.deepEqual((await state()).visitors, { today: 0, total: 0 });
});

test('new published projects work without redeploy; unknown slugs remain rejected', async () => {
  let requests = 0;
  const isKnown = createProjectValidator([{ slug: 'rubik-3d', kind: 'game' }], async url => {
    requests++;
    assert.equal(url, 'https://uimemocho.github.io/data/projects.json');
    return Response.json([{ slug: 'extra-tool', kind: 'tool' }, { slug: 'newly-published-game', kind: 'game' }]);
  });
  assert.equal(await isKnown('rubik-3d'), true);
  assert.equal(requests, 0);
  assert.deepEqual(await Promise.all([isKnown('newly-published-game'), isKnown('missing')]), [true, false]);
  assert.equal(await isKnown('missing'), false);
  assert.equal(await isKnown('extra-tool'), false);
  assert.equal(await isKnown('extra-tool', 'tool'), true);
  assert.equal(requests, 1);
  assert.equal(await isKnown('../invalid'), false);
});

test('catalog outage preserves bundled projects and prevents new writes', async () => {
  const isKnown = createProjectValidator([{ slug: 'urooboeshi', kind: 'game' }], async () => { throw new Error('Offline'); });
  assert.equal(await isKnown('urooboeshi'), true);
  await assert.rejects(isKnown('unlisted-game'), /Offline/);
});

test('malformed catalog cannot authorize unknown projects', async () => {
  const isKnown = createProjectValidator([], async () => Response.json({ slug: 'unlisted-game' }));
  await assert.rejects(isKnown('unlisted-game'), /Invalid catalog/);
});

test('seven-day picks use plays only, ignoring stale counts and revoked GA access', async t => {
  const { call, DB, state } = setup(t);
  t.mock.method(Date, 'now', () => Date.parse('2026-12-31T08:00:00Z'));
  await call('/plays', 'slime-revenge');
  await call('/plays', 'wild-taxi');
  await call('/visits', dateJST());
  await DB.batch([
    DB.prepare("INSERT INTO plays VALUES ('2026-12-24','dopamon',90)"),
    DB.prepare("INSERT INTO plays VALUES ('2026-12-25','wild-taxi',2)"),
  ]);
  assert.deepEqual((await state()).popular, ['wild-taxi', 'slime-revenge']);
  const { trends } = await import('../likes-worker/trends.mjs');
  const env = { DB, GA4_SERVICE_ACCOUNT: 'configured', GA4_PROPERTY_ID: '123', GA4_STREAM_ID: '456' };
  const local = ['wild-taxi', 'slime-revenge'];
  assert.deepEqual((await trends(env, local)).popular, local);
  await DB.batch([
    DB.prepare('CREATE TABLE trends (id INTEGER PRIMARY KEY, fetched INTEGER, slugs TEXT)'),
    DB.prepare('INSERT INTO trends VALUES (1, ?, ?)').bind(Date.now(), JSON.stringify(['dopamon', 'wild-taxi', 'a', 'b', 'c'])),
  ]);
  assert.deepEqual((await trends(env, local)).popular, ['dopamon', 'wild-taxi', 'a', 'b', 'c']);
  Date.now.mock.mockImplementation(() => Date.parse('2027-01-02T08:00:00Z'));
  assert.deepEqual((await trends(env, local)).popular, local);
});

test('GA4 sync separates plays, page views and cumulative reach, and keeps dated milestones', async t => {
  const { DB } = setup(t);
  const { trends } = await import('../likes-worker/trends.mjs');
  const keys = await crypto.subtle.generateKey({
    name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256',
  }, true, ['sign', 'verify']);
  const private_key = Buffer.from(await crypto.subtle.exportKey('pkcs8', keys.privateKey)).toString('base64');
  const env = {
    DB, GA4_PROPERTY_ID: '123', GA4_STREAM_ID: '456',
    GA4_SERVICE_ACCOUNT: JSON.stringify({ client_email: 'test@example.invalid', private_key }),
  };
  let users = 18000;
  t.mock.method(Date, 'now', () => Date.parse('2026-12-30T01:00:00Z'));
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === origin + '/data/projects.json') {
      return Response.json(['wild-taxi', 'dopamon', 'a', 'b', 'c'].map(slug => ({ slug, kind: 'game' })).concat({ slug: 'puni-lab', kind: 'tool' }));
    }
    if (url === 'https://oauth2.googleapis.com/token') {
      assert.equal(options.body.get('assertion').split('.').length, 3);
      return Response.json({ access_token: 'test-only' });
    }
    assert.equal(url, 'https://analyticsdata.googleapis.com/v1beta/properties/123:runReport');
    assert.equal(options.headers.Authorization, 'Bearer test-only');
    const body = JSON.parse(options.body);
    if (body.metrics[0].name === 'activeUsers') {
      assert.equal(body.dimensionFilter.filter.stringFilter.value, '456');
      assert.deepEqual(body.dateRanges, [{ startDate: '2026-01-01', endDate: dateJST(Date.now() - 86400000) }]);
      assert.equal(body.dimensions, undefined);
      if (!users) return Response.json({ rows: [] });
      return Response.json({ rows: [{ metricValues: [{ value: String(users) }, { value: '35000' }] }] });
    }
    const filters = body.dimensionFilter.andGroup.expressions.map(e => e.filter);
    const row = (value, count) => ({ dimensionValues: [{ value }], metricValues: [{ value: count }] });
    if (filters[0].stringFilter.value === 'page_view') {
      const full = body.dateRanges[0].startDate === '2026-01-01';
      if (full) assert.equal(body.dateRanges[0].endDate, dateJST(Date.now() - 86400000));
      assert.equal(filters[1].stringFilter.value, '456');
      return Response.json({ rows: [
        row('/apps/dopamon/', full ? '901' : '82'), row('/apps/puni-lab/', '1000'),
        row('/apps/unlisted/', '3000'), row('/apps/dopamon/subpage.html', '300'),
        ...(full ? [row('/apps/dopamon/index.html', '9'), row('/apps/dopamon', '5')] : []),
      ] });
    }
    assert.deepEqual(filters.map(f => [f.fieldName, f.stringFilter.value]), [
      ['eventName', 'game_play'], ['streamId', '456'],
    ]);
    assert.deepEqual(body.dateRanges, [{ startDate: '7daysAgo', endDate: 'yesterday' }]);
    return Response.json({ rows: [
      row('/apps/puni-lab/', '3000'), row('/apps/dopamon/', '10'), row('/apps/wild-taxi/', '8'),
      row('/apps/wild-taxi/index.html', '3'), row('/apps/a/', '3'), row('/apps/b/', '2'), row('/apps/c/', '1'), row('/privacy.html', '99'), row('/apps/unlisted/', '999'),
    ] });
  });
  await worker.scheduled({}, env);
  assert.deepEqual((await trends(env, [])).popular.slice(0, 2), ['wild-taxi', 'dopamon']);
  const result = await worker.fetch(new Request('https://worker.test/plays', { headers: { Origin: origin } }), env);
  const body = await result.json();
  assert.deepEqual(body.popular.slice(0, 2), ['wild-taxi', 'dopamon']);
  assert.equal(body.summary.users, 18000);
  assert.equal(body.summary.views, 35000);
  assert.deepEqual(body.viewsByGame, { dopamon: 82 });
  assert.deepEqual(body.viewed, ['dopamon']);
  assert.deepEqual(body.lifetime, { end: '2026-12-29', views: { dopamon: 915, 'puni-lab': 1000 } });
  assert.ok(!JSON.stringify(body).includes('test-only'));
  Date.now.mock.mockImplementation(() => Date.parse('2027-01-03T01:00:00Z'));
  const stale = await trends(env, []);
  assert.equal(stale.viewed, undefined);
  assert.deepEqual(stale.summary, body.summary);
  assert.deepEqual(stale.lifetime, body.lifetime);
  for (users of [0, 15000, 20500]) {
    await worker.scheduled({}, env);
    const fresh = await trends(env, []);
    if (users < 18000) assert.deepEqual(fresh.summary, body.summary);
    else assert.deepEqual(fresh.summary, { start: '2026-01-01', end: '2027-01-02', users, views: 35000 });
  }
  assert.equal((await trends({ ...env, GA4_STREAM_ID: '999' }, [])).summary, undefined);
});

test('launch figures are dated, scoped to this site, and weekly data expires', async t => {
  const { trends } = await import('../likes-worker/trends.mjs');
  const env = { GA4_PROPERTY_ID: '549153460', GA4_STREAM_ID: '15404919415' };
  t.mock.method(Date, 'now', () => Date.parse('2026-12-30T01:00:00Z'));
  const initial = await trends(env, []);
  assert.equal(initial.summary.end, initial.lifetime.end);
  assert.ok(initial.viewed.length >= 5);
  assert.ok(Object.values(initial.lifetime.views).every(value => value >= 100));
  assert.equal((await trends({ ...env, GA4_STREAM_ID: '123' }, [])).summary, undefined);
  Date.now.mock.mockImplementation(() => Date.parse('2027-01-01T00:00:00Z'));
  const later = await trends(env, ['dopamon']);
  assert.equal(later.viewed, undefined);
  assert.deepEqual(later.popular, ['dopamon']);
  assert.deepEqual(later.summary, initial.summary);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { addPlayTracking } from '../scripts/play-tracking.mjs';

const site = 'https://uimemocho.github.io';
const endpoint = 'https://worker.test/plays';
const inject = html => addPlayTracking(html, 'wild-taxi', site, endpoint);

function simulate(origin = site, embedded = false, compile = inject) {
  const handlers = new Map();
  const analytics = [], calls = [];
  const window = {
    location: { origin },
    addEventListener: (name, fn) => handlers.set(name, fn),
    removeEventListener: name => handlers.delete(name),
    gtag: (...args) => analytics.push(args),
  };
  window.top = embedded ? {} : window;
  const code = compile('<head></head>').match(/<script data-uimemocho-play>([\s\S]*?)<\/script>/)[1];
  runInNewContext(code, { window, fetch: async (...args) => calls.push(args) });
  const dispatch = (type, args) => handlers.get(type)?.({ type, isTrusted: true, ...args });
  return { dispatch, analytics, calls };
}

test('inject once, without adding an extra GA config', () => {
  const html = inject('<head><script>gtag("config","G-TEST");</script></head>');
  assert.equal(inject(html), html);
  assert.equal(html.match(/gtag\("config"/g).length, 1);
  assert.throws(() => inject('<body>'), /Missing/);
});

for (const first of ['pointerdown', 'click', 'keydown']) {
  test(first + ' sends exactly one game_play and one aggregate increment', () => {
    const { dispatch, analytics, calls } = simulate();
    dispatch('pointerdown', { button: 2 });
    dispatch('click', { isTrusted: false });
    dispatch('keydown', { key: 'Tab' });
    assert.equal(calls.length, 0);
    dispatch(first, { key: 'Enter' });
    dispatch('click');
    dispatch('keydown', { key: 'a' });
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], endpoint);
    assert.equal(calls[0][1].body, 'wild-taxi');
    assert.equal(analytics.length, 1);
    assert.equal(analytics[0][1], 'game_play');
    assert.equal(analytics[0][2].game_slug, 'wild-taxi');
  });
}
test('a tool sends its slug once without key or input content', () => {
  const compile = html => addPlayTracking(html, 'puni-lab', site, endpoint, 'tool');
  const { dispatch, analytics, calls } = simulate(site, false, compile);
  assert.equal(calls.length, 0);
  dispatch('keydown', { key: 'a' });
  dispatch('pointerdown', { button: 0 });
  dispatch('click');
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'https://worker.test/uses');
  assert.equal(calls[0][1].body, 'puni-lab');
  assert.deepEqual(JSON.parse(JSON.stringify(analytics)), [['event', 'tool_use', { tool_slug: 'puni-lab' }]]);
});

test('embedded pages and local builds do not post to production', () => {
  for (const page of [simulate(site, true), simulate('http://localhost:4100')]) {
    page.dispatch('click');
    assert.equal(page.calls.length + page.analytics.length, 0);
  }
});

test('pickup art is reused from local games and falls back without touching catalog sources', async () => {
  const { pickupCatalog } = await import('../scripts/pickup.mjs');
  const games = ['small', 'large', 'missing', 'remote'].map(slug => ({ kind: 'game', slug }));
  const result = await pickupCatalog(games, '/site', {
    async readFile(path) {
      if (path.includes('missing')) return '<head></head>';
      const image = path.includes('remote') ? 'https://example.invalid/apps/remote/ogp.jpg' : 'ogp.jpg';
      return '<meta property="og:image" content="' + image + '">';
    },
    async stat(path) {
      return { isFile: () => true, size: path.includes('large') ? 900000 : 150000 };
    },
  });
  assert.deepEqual(result.map(p => p.pickupImage), ['/apps/small/ogp.jpg', undefined, undefined, undefined]);
  assert.equal(games[0].pickupImage, undefined);
});

test('details show verified views before play milestones and omit sparse or duplicate rows', async () => {
  const { readFile } = await import('node:fs/promises');
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  const box = { replaceChildren(...nodes) { this.text = nodes.map(n => n.textContent); } };
  const note = {};
  const document = {
    querySelector: id => id === '#game-stats' ? box : id === '#preview-plays' ? note : { querySelector: () => ({}) },
    querySelectorAll: () => [], createElement: () => ({}), addEventListener() {},
  };
  // Hold catalog loading while exercising the same popup with successive API snapshots.
  const show = runInNewContext(app + `
    (row, views, kind = 'game', totalViews, use, publishedAt) => {
      detailProject = { kind, slug: 'demo', publishedAt };
      counts = new Map([['demo', row]]);
      lifetime = { end: '2026-12-29', views: { demo: totalViews } };
      toolUses = new Map([['demo', use]]);
      viewsByGame = { demo: views };
      viewPeriod = '12/23–12/29';
      drawDetails();
    }
  `, {
    document, window: { addEventListener() {} }, location: { hostname: '127.0.0.1' },
    AbortSignal, fetch: () => new Promise(() => {}),
  });
  show({ total:345, week:345, today:61 }, 0, 'game', 1105612, null, '2026-11-26T13:10:00Z');
  assert.deepEqual(box.text, ['累計プレイ（2026/12/30〜）', '345回', '本日のプレイ', '61回', '累計ページ表示（12/29まで）', '1,105,612回']);
  show(undefined, 212006);
  assert.deepEqual(box.text, ['ページ表示（12/23–12/29）', '212,006回']);
  assert.equal(note.hidden, true);
  show({ total: 99, week: 40, today: 12 }, 99);
  assert.equal(box.hidden, true);
  show({ total: 100, week: 9, today: 0 }, 100);
  assert.equal(box.hidden, false);
  assert.equal(note.hidden, false);
  assert.deepEqual(box.text, ['累計プレイ', '100回', 'ページ表示（12/23–12/29）', '100回']);
  show({ total: 200, week: 30, today: 10 });
  assert.deepEqual(box.text, ['累計プレイ', '200回', '直近7日のプレイ', '30回', '本日のプレイ', '10回']);
  show({ total: 200, week: 200, today: 200 });
  assert.deepEqual(box.text, ['累計プレイ', '200回']);
  show({ total: 200 }, 100, 'tool');
  assert.equal(box.hidden, true);
  assert.equal(note.hidden, true);
  assert.deepEqual(box.text, []);
  show(undefined, 8, 'game', 8);
  assert.equal(box.hidden, true);
  show(undefined, 8, 'game', 1800);
  assert.deepEqual(box.text, ['累計ページ表示（12/29まで）', '1,800回']);
  show(undefined, 125, 'game', 125);
  assert.deepEqual(box.text, ['累計ページ表示（12/29まで）', '125回']);
  show(undefined, 125, 'game', 200);
  assert.deepEqual(box.text, ['累計ページ表示（12/29まで）', '200回', 'ページ表示（12/23–12/29）', '125回']);
  show(undefined, 0, 'tool', 3826, { total: 99 });
  assert.deepEqual(box.text, ['累計ページ表示（12/29まで）', '3,826回']);
  show(undefined, 0, 'tool', 3826, { total: 130, week: 30, today: 15 });
  assert.deepEqual(box.text, ['累計利用', '130回', '直近7日の利用', '30回', '本日の利用', '15回', '累計ページ表示（12/29まで）', '3,826回']);
});

test('pickup cycles through the catalog, pauses and distinguishes swipes from taps', async () => {
  const { readFile } = await import('node:fs/promises');
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  const nodes = {};
  const $ = key => nodes[key] ??= {
    dataset: { intervalSeconds: '3' }, children: [{}, {}, {}],
    querySelector: selector => selector === '.outgoing' ? null : $(selector),
    setAttribute() {}, setPointerCapture() {}, getAnimations: () => [],
    addEventListener(name, fn) { this[name] = fn; }
  };
  class Observer { observe() {} }
  let timer, selected, finish, removed;
  class Slide {
    naturalWidth = 1200;
    decode() { return Promise.resolve(); }
    getAnimations() { return []; }
    animate(frames, options) {
      if (this.className === 'outgoing') {
        assert.equal(options.fill, 'forwards');
        finish = {};
        return finish;
      }
      return {};
    }
    remove() { removed = this; }
  }
  nodes.img = new Slide();
  $('.art').append = image => { nodes.img = image; };
  const { pickupOrder, setupPickup } = runInNewContext(
    app.slice(app.indexOf('function pickupOrder('), app.indexOf('async function init(')) +
      '\n({ pickupOrder, setupPickup })', {
      $, Image: Slide, showDetails(game) { selected = game; }, document: $('document'), dialog: {}, siteStats: {}, matchMedia: () => $('motion'),
      MutationObserver: Observer, IntersectionObserver: Observer,
      setTimeout(fn, ms) { assert.equal(ms, 3000); timer = fn; },
      clearTimeout() { timer = null; }
    });
  const games = Array.from({ length: 100 }, (_, i) => ({ url: '/' + i, pickupImage: 'image' }));
  const order = pickupOrder(Object.freeze(games));
  assert.deepEqual(new Set(order), new Set(games));
  setupPickup(order);
  const link = $('.feature-link');
  for (const game of order) {
    assert.equal(link.href, game.url);
    $('.pickup-card .details').onclick();
    assert.equal(selected, game);
    const old = nodes.img;
    const pending = timer();
    assert.equal(nodes.img, old);
    await pending;
    assert.notEqual(nodes.img, old);
    finish.onfinish();
    assert.equal(removed, old);
  }
  assert.equal(link.href, order[0].url);
  async function swipe(dx) {
    link.pointerdown({ isPrimary:true, button:0, pointerId:1, clientX:120, clientY:30 });
    assert.equal(timer, null);
    link.pointerup({ pointerId:1, clientX:120 + dx, clientY:30 });
    let prevented = false;
    link.click({ detail:1, preventDefault() { prevented = true; } });
    await new Promise(resolve => setImmediate(resolve));
    return prevented;
  }
  assert.ok(await swipe(80));
  assert.equal(link.href, order.at(-1).url);
  assert.ok(await swipe(-80));
  assert.equal(link.href, order[0].url);
  assert.equal(await swipe(2), false);
  $('.autoplay').onclick();
  await $('.slides').children[2].onclick();
  assert.equal(link.href, order[1].url);
  assert.equal(timer, null);
  $('.autoplay').onclick();
  assert.equal(typeof timer, 'function');
});

test('artwork overrides replace stale social tags without changing game content', async () => {
  const { withArtwork } = await import('../scripts/pickup.mjs');
  const p = {slug:'demo', title:'A & B', shareImage:'/project-thumbnails/opengraph/demo.jpg'};
  const original = '<head><meta property="og:image" content="old"><meta name="twitter:image" content="old"></head><body>Game</body>';
  assert.equal(withArtwork(original, {}), original);
  const html = withArtwork(original, p);
  assert.ok(!html.includes('old'));
  assert.ok(html.includes('A &amp; B'));
  assert.equal(html.match(/opengraph\/demo.jpg/g).length, 2);
  assert.ok(html.endsWith('</head><body>Game</body>'));
});

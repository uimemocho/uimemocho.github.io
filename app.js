'use strict';

const $ = selector => document.querySelector(selector);
const grid = $('#project-grid');
const dialog = $('dialog');
const filters = [...document.querySelectorAll('[data-filter]')];
const search = $('#search');
const sort = $('#project-sort');
const random = $('.random');
const cards = new Map();
const number = new Intl.NumberFormat('ja-JP');
const format = n => n == null ? '—' : number.format(n);
const normalize = text => text.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96));
const dayJST = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
let projects = [];
let games = [];
let suggestions = [];
let filter = 'all';
let counts;
let toolUses;
let lifetime;
let siteDay;
let weeklyLeaders = [];
let viewedLeaders = [];
let viewPeriod;
let viewsByGame;
let audience;
let visitors;
let detailProject;
const siteStats = $('#site-stats');
const preview = location.hostname === '127.0.0.1';
$('#preview-visits').hidden = !preview;

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', '#' + name);
  svg.append(use);
  return svg;
}

function showDetails(project) {
  const img = dialog.querySelector('img');
  img.hidden = !project.thumbnail;
  img.onerror = () => { img.hidden = true; };
  if (project.thumbnail) img.src = project.thumbnail;
  dialog.querySelector('h2').textContent = project.title;
  dialog.querySelector('p').textContent = project.description;
  const game = project.kind === 'game';
  detailProject = project;
  dialog.querySelector('small').textContent = game ? 'ゲーム' : 'ツール';
  drawDetails();
  const link = dialog.querySelector('a');
  link.href = project.url;
  link.replaceChildren(icon(game ? 'play' : 'right'), game ? '今すぐプレイ' : 'ツールを開く');
  dialog.showModal();
  dialog.scrollTop = 0;
}
for (const popup of [dialog, siteStats]) {
  popup.querySelector('.close').onclick = () => popup.close();
  popup.onclick = event => { if (event.target === popup) popup.close(); };
}
$('.visits').onclick = $('.stats-link').onclick = () => { drawSiteStats(); siteStats.showModal(); };

function metrics(target, entries) {
  target.replaceChildren(...entries.flatMap(([name, value]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = name;
    dd.textContent = value;
    return [dt, dd];
  }));
}

// Visibility only. All plays count towards ranking from the first interaction.
const minimum = { total: 100, week: 10, today: 10, views: 100 };
function drawDetails() {
  const { slug, kind } = detailProject;
  const tool = kind === 'tool';
  const activity = (tool ? toolUses : counts)?.get(slug);
  const label = tool ? '利用' : 'プレイ';
  const items = [];
  const add = (name, count) => items.push([name, format(count) + '回']);
  if (activity?.total >= minimum.total) {
    const { total, week, today } = activity;
    const since = detailProject.publishedAt?.slice(0, 10) <= '2026-12-30' ? '（2026/12/30〜）' : '';
    add('累計' + label + since, total);
    if (week >= minimum.week && week !== total) add('直近7日の' + label, week);
    if (today >= minimum.today && today !== week && today !== total) add('本日の' + label, today);
  }
  const note = $('#preview-plays');
  note.hidden = !preview || !items.length;
  note.textContent = label + '回数はローカルでの操作分です。';

  const totalViews = lifetime?.views?.[slug];
  const weekViews = !tool && viewsByGame?.[slug];
  if (totalViews >= minimum.views) {
    const asOf = lifetime.end.slice(5).replace('-', '/');
    add('累計ページ表示（' + asOf + 'まで）', totalViews);
  }
  if (weekViews >= minimum.views && (!totalViews || weekViews < totalViews)) {
    add('ページ表示（' + (viewPeriod || '昨日までの7日間') + '）', weekViews);
  }
  const box = $('#game-stats');
  box.hidden = !items.length;
  metrics(box, items);
}

function drawSiteStats() {
  const label = $('#reach');
  label.replaceChildren('利用状況');
  if (audience?.users >= 10000) {
    const amount = document.createElement('strong');
    amount.textContent = format(Math.floor(audience.users / 10000)) + '万人';
    label.replaceChildren(amount, 'が利用');
  }
  $('#audience').hidden = !audience;
  if (audience) {
    $('#audience-range').textContent = audience.start.replaceAll('-', '/') + ' – ' + audience.end.replaceAll('-', '/') + '　GA4';
    metrics($('#audience dl'), [['アクティブユーザー', format(audience.users) + '人'], ['ページ表示', format(audience.views) + '回']]);
  }
  const visitCount = key => visitors ? format(visitors[key]) + '人' : '—';
  metrics($('#visitors'), [['本日', visitCount('today')], ['累計（延べ）', visitCount('total')]]);
}

function thumbnail(img, project) {
  img.onerror = () => { img.hidden = true; };
  if (project.thumbnail) img.src = project.thumbnail;
  else img.hidden = true;
}

function card(project, index) {
  if (cards.has(project.slug)) return cards.get(project.slug);
  const node = $('#card').content.firstElementChild.cloneNode(true);
  node.id = 'project-' + project.slug;
  node.querySelector('a').href = project.url;
  const img = node.querySelector('img');
  if (index < 5) img.loading = 'eager';
  thumbnail(img, project);
  node.querySelector('h3').textContent = project.title;
  const details = node.querySelector('.details');
  details.setAttribute('aria-label', project.title + ' の詳細');
  details.onclick = () => showDetails(project);
  cards.set(project.slug, node);
  return node;
}

function score(project, key) {
  return counts?.get(project.slug)?.[key] || 0;
}

function render() {
  const query = normalize(search.value.trim());
  $('.highlights').hidden = !!query;
  const order = sort.value;
  const list = projects.filter(p => (filter === 'all' || p.kind === filter) && p.key.includes(query));
  if (order === 'oldest') list.reverse();
  if (['today', 'total'].includes(order)) {
    list.sort((a, b) => score(b, order) - score(a, order) || (a.kind !== b.kind ? (a.kind === 'game' ? -1 : 1) : 0));
  }
  const focused = document.activeElement;
  grid.replaceChildren(...list.map(card));
  if (grid.contains(focused)) focused.focus({ preventScroll: true });
  $('#visible-count').textContent = list.length + '件';
  $('#notice').textContent = list.length ? '' : '該当する作品がありません。検索ワードや種類を変えてみてください。';
}

// Keep the user's place when returning from a game, even without the back/forward cache.
window.addEventListener('pagehide', () => {
  history.replaceState({ filter, query: search.value, order: sort.value, y: scrollY }, '');
});

function setFilter(value) {
  filter = value;
  filters.forEach(button => button.setAttribute('aria-pressed', button.dataset.filter === value));
  for (const opt of sort.options) {
    if (['today', 'total'].includes(opt.value)) opt.disabled = !counts || filter === 'tool';
  }
  if (sort.selectedOptions[0].disabled) sort.value = 'newest';
}
filters.forEach(button => button.onclick = () => { setFilter(button.dataset.filter); render(); });
sort.onchange = render;
search.oninput = render;
document.addEventListener('keydown', event => {
  if (event.key === '/' && !dialog.open && !siteStats.open && document.activeElement !== search && !event.metaKey && !event.ctrlKey) {
    event.preventDefault();
    search.focus();
  }
});
random.onclick = () => {
  if (games.length) location.assign(games[Math.floor(Math.random() * games.length)].url);
};

function renderRanking() {
  const daily = games.filter(p => score(p, 'today') > 0)
    .sort((a, b) => score(b, 'today') - score(a, 'today'));
  const today = daily.length >= 5;
  const weekly = weeklyLeaders.length >= 5;
  const viewed = viewedLeaders.length >= 5;
  const ranked = today ? daily : weekly ? weeklyLeaders : viewed ? viewedLeaders : suggestions;
  const hasRanks = today || weekly || viewed;
  $('#ranking-title').textContent = hasRanks ? '人気ランキング' : 'おすすめ';
  const basis = today ? '本日 · プレイ順' : weekly ? '7日間 · プレイ順'
    : viewed ? (viewPeriod || '7日間') + ' · 閲覧順' : '日替わり';
  $('.basis').textContent = (document.body.hasAttribute('data-sample') ? '見本 · ' : '') + basis;
  let rank;
  const rows = ranked.slice(0, 5).map((project, i) => {
    const link = document.createElement('a');
    link.className = 'rank-row';
    link.href = project.url;
    const img = document.createElement('img');
    img.alt = '';
    thumbnail(img, project);
    const title = document.createElement('span');
    title.textContent = project.title;
    if (hasRanks) {
      if (!today || !i || score(project, 'today') !== score(ranked[i - 1], 'today')) rank = i + 1;
      const position = document.createElement('b');
      position.textContent = String(rank).padStart(2, '0');
      link.append(position);
    }
    link.append(img, title);
    const item = document.createElement('div');
    item.className = 'rank-item';
    const info = document.createElement('button');
    info.setAttribute('aria-label', project.title + ' のランキング詳細');
    info.setAttribute('aria-haspopup', 'dialog');
    info.append(icon('info'));
    info.onclick = () => showDetails(project);
    item.append(link, info);
    return item;
  });
  const focused = document.activeElement;
  const focus = focused.closest('.rank-item')?.querySelector('a').href;
  const leaders = $('#leaders');
  const key = rows.map(row => row.querySelector('a').href + row.textContent).join('|');
  if (key === leaders.dataset.order) return;
  leaders.dataset.order = key;
  leaders.replaceChildren(...rows);
  if (focus) rows.find(row => row.querySelector('a').href === focus)?.querySelector(focused.localName)?.focus({ preventScroll: true });
}

async function json(path) {
  const response = await fetch(path, { signal: AbortSignal.timeout(6000), credentials: 'same-origin' });
  if (!response.ok) throw new Error(path);
  return response.json();
}

// Date only, no persistent visitor ID. Serialize concurrent tabs where supported.
async function visit(endpoint, day, previewId) {
  const key = 'uimemocho:visit-day';
  const stamp = previewId ? previewId + '/' + day : day;
  async function register() {
    try {
      if (localStorage.getItem(key) === stamp) return false;
      const res = await fetch(endpoint + '/visits', {
        method: 'POST', body: day, credentials: 'omit', signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) return false;
      localStorage.setItem(key, stamp);
      return true;
    } catch { return false; }
  }
  try {
    return navigator.locks ? await navigator.locks.request(key, register) : await register();
  } catch { return false; }
}

let busy = false;
let endpoint;
async function refresh() {
  if (busy || document.hidden) return;
  busy = true;
  try {
    if (!endpoint) {
      endpoint = new URL((await json('/data/likes.json')).endpoint).origin;
      if (location.origin !== 'https://uimemocho.github.io' && endpoint !== location.origin) {
        endpoint = undefined;
        throw new Error('Local preview requires local counters');
      }
    }
    const data = await json(endpoint + '/plays');
    counts = new Map(data.counts.map(row => [row.slug, row]));
    toolUses = new Map((data.uses || []).map(row => [row.slug, row]));
    if (data.lifetime?.views && data.lifetime.end) lifetime = data.lifetime;
    siteDay = data.day;
    if (data.summary?.start === '2026-01-01' && data.summary.users >= (audience?.users || 0)) {
      audience = data.summary;
    }
    visitors = data.visitors;
    const bySlug = new Map(games.map(g => [g.slug, g]));
    viewedLeaders = (data.viewed || []).map(slug => bySlug.get(slug)).filter(Boolean);
    viewPeriod = data.viewPeriod;
    viewsByGame = data.viewsByGame;
    recommend(data.popular, siteDay);
    const current = visitors;
    visit(endpoint, siteDay, data.previewId).then(added => {
      if (added && visitors === current) {
        visitors.today++;
        visitors.total++;
        drawSiteStats();
      }
    });
  } catch {
    counts = toolUses = visitors = undefined;
    viewsByGame = undefined;
    viewedLeaders = [];
    recommend([], dayJST());
  } finally {
    busy = false;
  }
  renderRanking();
  const sorted = ['total', 'today'].includes(sort.value);
  setFilter(filter);
  if (sorted) render();
  drawSiteStats();
  if (dialog.open) drawDetails();
}

// Refresh ranking suggestions independently of the carousel.
function recommend(popular = [], day) {
  const bySlug = new Map(games.map(p => [p.slug, p]));
  const weekly = popular.map(slug => bySlug.get(slug)).filter(Boolean);
  weeklyLeaders = weekly;
  const today = games.filter(p => score(p, 'today')).sort((a, b) => score(b, 'today') - score(a, 'today'));
  const offset = Math.floor(Date.parse(day) / 86400000) % Math.max(1, games.length);
  const discovery = [...games.slice(offset), ...games.slice(0, offset)];
  suggestions = [...new Set([...weekly, ...today, ...discovery, ...games])];
}

function pickupOrder(items) {
  const order = [...items];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function setupPickup(picks) {
  if (!picks.length) return;
  const feature = $('.feature');
  const link = $('.feature-link');
  const card = $('.pickup-card');
  const details = $('.pickup-card .details');
  const controls = $('.slides');
  const toggle = $('.autoplay');
  const art = $('.art');
  let img = art.querySelector('img');
  let ahead, request = 0, clock = 0;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const delay = Math.max(2, Number(feature.dataset.intervalSeconds) || 3) * 1000;
  let index = 0, timer, drag, suppressClick = false;
  let paused = motion.matches, visible = true, hovering = false, keyboard = false;

  function prepare(game) {
    const image = new Image(1200, 630);
    image.alt = '';
    image.draggable = false;
    image.fetchPriority = 'low';
    const url = game.pickupImage || game.thumbnail;
    if (url) image.src = url;
    return { game, image };
  }

  function schedule() {
    clearTimeout(timer);
    clock++;
    if (paused || drag || hovering || keyboard || !visible || document.hidden || dialog.open || siteStats.open) return;
    const next = picks[(index + 1) % picks.length];
    if (ahead?.game !== next) ahead = prepare(next);
    timer = setTimeout(() => show(1, clock), delay);
  }

  async function show(step, autoClock) {
    const target = (index + step + picks.length) % picks.length;
    const game = picks[target];
    if (step) {
      const id = ++request;
      clearTimeout(timer);
      const { image } = ahead?.game === game ? ahead : prepare(game);
      if (ahead?.image === image) ahead = null;
      image.fetchPriority = 'high';
      try {
        await image.decode();
      } catch {
        if (game.pickupImage && game.thumbnail) {
          image.src = game.thumbnail;
          try { await image.decode(); } catch { image.hidden = true; }
        } else image.hidden = true;
      }
      if (id !== request || (autoClock !== undefined && autoClock !== clock)) return;
      index = target;
      const old = img;
      img = image;
      art.querySelector('.outgoing')?.remove();
      old.getAnimations().forEach(a => a.cancel());
      if (!motion.matches && old.naturalWidth && !old.hidden && !img.hidden) {
        old.className = 'outgoing';
        art.append(img);
        const options = { duration:280, easing:'ease-out' };
        // Keep the outgoing frame offscreen until its finish callback removes it.
        old.animate([{transform:'translateX(0)'},{transform:'translateX(' + -100 * step + '%)'}],
          { ...options, fill:'forwards' }).onfinish = () => old.remove();
        img.animate([{transform:'translateX(' + 100 * step + '%)'},{transform:'translateX(0)'}],options);
      } else old.replaceWith(img);
    } else if (game.pickupImage) {
      img.onerror = () => thumbnail(img, game);
      img.src = game.pickupImage;
    } else thumbnail(img, game);
    link.href = game.url;
    details.setAttribute('aria-label', game.title + ' の詳細');
    details.onclick = () => showDetails(game);
    $('.feature h3').textContent = game.title;
    $('.feature p').textContent = game.description?.match(/^[^。！？]+[。！？]?/)?.[0] || '';
    $('.slides .position').textContent = (index + 1) + ' / ' + picks.length;
    if (picks.length > 1) schedule();
  }

  controls.hidden = picks.length < 2;
  show(0);
  if (picks.length < 2) return;
  function setPaused(value) {
    paused = value;
    toggle.setAttribute('aria-label', paused ? '自動切り替えを再開' : '自動切り替えを停止');
    toggle.querySelector('path').setAttribute('d', paused ? 'M5 2l12 8-12 8z' : 'M5 3h3.5v14H5zm7 0h3.5v14H12z');
    $('.feature-copy').setAttribute('aria-live', paused ? 'polite' : 'off');
    schedule();
  }
  controls.children[0].onclick = () => show(-1);
  controls.children[2].onclick = () => show(1);
  toggle.onclick = () => setPaused(!paused);
  motion.addEventListener('change', () => setPaused(motion.matches));
  setPaused(paused);
  link.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    suppressClick = false;
    drag = { id:e.pointerId, x:e.clientX, y:e.clientY };
    link.setPointerCapture(e.pointerId);
    schedule();
  });
  link.addEventListener('pointerup', e => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag = null;
    suppressClick = Math.hypot(dx,dy) > 12;
    if (Math.abs(dx) >= 36 && Math.abs(dx) > Math.abs(dy) * 1.25) show(dx < 0 ? 1 : -1);
    else schedule();
  });
  link.addEventListener('lostpointercapture', e => {
    if (drag?.id === e.pointerId) { drag = null; schedule(); }
  });
  link.addEventListener('click', e => {
    if (suppressClick && e.detail) e.preventDefault();
    suppressClick = false;
  });
  card.addEventListener('pointerenter', e => { hovering = e.pointerType === 'mouse'; schedule(); });
  card.addEventListener('pointerleave', () => { hovering = false; schedule(); });
  card.addEventListener('focusin', e => { keyboard = e.target.matches(':focus-visible'); schedule(); });
  card.addEventListener('focusout', () => { keyboard = false; schedule(); });
  feature.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      show(e.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  document.addEventListener('visibilitychange', schedule);
  const observer = new MutationObserver(schedule);
  for (const modal of [dialog,siteStats]) observer.observe(modal,{attributes:true,attributeFilter:['open']});
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  }).observe(feature);
}

async function init() {
  try {
    const data = await json('/data/projects.json');
    projects = data.filter(p => p.url === '/apps/' + p.slug + '/')
      .map(p => ({ ...p, key: normalize(p.title + ' ' + p.slug + ' ' + p.description) }))
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  } catch {
    $('#notice').textContent = '作品情報を読み込めませんでした。再読み込みしてください。';
    $('#leaders').textContent = 'ランキングを取得できませんでした。';
    return;
  }
  games = projects.filter(p => p.kind === 'game');
  random.disabled = !games.length;
  $('.feature').hidden = !games.length;
  // A slow counter must never hold up launching a game.
  recommend([], dayJST());
  setupPickup(pickupOrder(games));
  const saved = history.state;
  if (saved && filters.some(b => b.dataset.filter === saved.filter)) {
    search.value = saved.query;
    setFilter(saved.filter);
    sort.value = saved.order;
  }
  render();
  const target = document.getElementById(location.hash.slice(1));
  if (saved?.y) requestAnimationFrame(() => window.scrollTo(0, saved.y));
  else if (target) requestAnimationFrame(() => target.scrollIntoView({ block: 'center' }));
  refresh();
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  document.addEventListener('visibilitychange', refresh);
  setInterval(refresh, 60000);
  function midnight() {
    const day = 86400000;
    setTimeout(() => { refresh(); midnight(); }, day - ((Date.now() + 9 * 3600000) % day) + 500);
  }
  midnight();
}
init();

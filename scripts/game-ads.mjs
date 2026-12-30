import { patchReplay, installReplay } from './replay.mjs';
import { integration, pilot, retrofit } from './game-ad-hooks.mjs';

// Serialized only into the selected build. The base game and its save data stay intact.
export function retryGate({ prepare, place, pause, resume, report, history, now = Date.now }) {
  let rounds = history?.rounds || 0, busy = false, last = history?.last || -Infinity, prepared = false, pending = false;
  function emit(name, status) {
    try { report(name, status); } catch { /* Measurement must never affect retries. */ }
  }
  return {
    result(replayOnly) {
      if (pending || busy) return;
      pending = true;
      rounds++;
      if (!replayOnly) emit('round_complete');
      if (!prepared) {
        prepared = true;
        try { prepare(); } catch { /* Blocked SDK: keep playing. */ }
      }
    },
    retry(next) {
      if (busy || !pending) return;
      pending = false;
      history?.save(rounds, last);
      emit('round_retry');
      if (rounds % 3 || now() - last < 180000) return next();
      busy = true;
      let showing = false, done = false;
      function finish(status) {
        if (done) return;
        done = true;
        busy = false;
        if (showing) {
          last = now();
          history?.save(rounds, last);
          try { resume(); } catch { /* A broken sound device must not block play. */ }
        }
        emit('retry_break_done', status || 'unknown');
        next();
      }
      try {
        const accepted = place({
          type: 'start', name: 'retry',
          beforeAd() {
            if (!done && !showing) { showing = true; pause(); }
          },
          afterAd() { finish('shown'); },
          adBreakDone(info) { finish(info?.breakStatus); },
        });
        if (!accepted) finish('unavailable');
      } catch { finish('error'); }
    },
    leave() { if (!busy) pending = false; },
  };
}

// Delay the SDK request until the first result. Never queue a break before onReady.
function googleProvider(client, test, isAudible) {
  let ready = false;
  const sound = () => isAudible() ? 'on' : 'off';
  return {
    prepare() {
      const s = document.createElement('script');
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + client;
      s.dataset.adClient = client;
      s.dataset.adFrequencyHint = '180s';
      if (test) s.dataset.adbreakTest = 'on';
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({ sound: sound(), onReady: () => { ready = true; } });
      document.head.append(s);
    },
    place(options) {
      if (!ready || document.hidden || window !== window.top) return false;
      window.adsbygoogle.push({ sound: sound() });
      window.adsbygoogle.push(options);
      return true;
    },
  };
}

function localProvider() {
  return {
    prepare() {},
    place(options) {
      if (location.hostname !== '127.0.0.1') return false;
      const panel = document.createElement('dialog');
      panel.style.cssText = 'background:#171922;color:white;border:none;border-radius:18px;padding:32px;text-align:center;font:16px system-ui;max-width:85vw';
      panel.innerHTML = '<style>dialog::backdrop{background:#080b12ed}</style><strong>広告の表示テスト</strong><p style="margin:16px 0;color:#ced2db;font-size:13px">実際の広告は配信されません</p><button style="border-radius:10px;padding:14px 30px;background:#c1f642;color:#151815">ゲームに戻る</button>';
      document.body.append(panel);
      panel.querySelector('button').onclick = () => panel.close();
      panel.onclose = () => { panel.remove(); options.afterAd(); options.adBreakDone({ breakStatus: 'viewed' }); };
      panel.showModal();
      options.beforeAd();
      return true;
    },
  };
}

// Serialized in the page head. The game remains standalone when the runtime is absent.
function install(slug, createGate, provider) {
  if (window !== window.top || window.uimemochoAds) return;
  let hooks, paused = false, busy = false;
  // This particular game's retry reloads its document.
  let history;
  if (slug === 'shanai-portal') {
    try {
      const key = 'h5-retry:' + slug;
      const saved = JSON.parse(sessionStorage.getItem(key) || '{}');
      history = { rounds: Number(saved.rounds), last: Number(saved.last),
        save(rounds, last) { try { sessionStorage.setItem(key, JSON.stringify({rounds,last})); } catch {} } };
    } catch {}
  }
  const gate = createGate({
    history,
    ...provider(() => hooks?.sound?.() ?? false),
    pause() {
      paused = true;
      hooks.pause();
    },
    resume() {
      paused = false;
      hooks.resume();
    },
    report(name, status) {
      window.gtag?.('event', name, { game_slug: slug, ...(status ? { break_status: status } : {}) });
    },
  });
  window.uimemochoAds = {
    get paused() { return paused; },
    result(callbacks, replayOnly) {
      if (busy || hooks || typeof callbacks?.pause !== 'function' || typeof callbacks?.resume !== 'function') return;
      hooks = callbacks;
      gate.result(replayOnly);
    },
    retry(next) {
      if (busy) return true;
      if (!hooks) return undefined;
      busy = true;
      gate.retry(() => {
        hooks = null;
        busy = false;
        next();
      });
      return true;
    },
    leave() {
      if (busy) return;
      hooks = null;
      gate.leave();
    },
  };
}

export function attachGameAds(html, project, mode, client = '') {
  if (mode === 'off' || project.kind !== 'game') return html;
  const kind = integration(project, html);
  if (!kind) return html;
  if (!['local', 'test', 'live'].includes(mode)) throw Error('Invalid H5 mode');
  if (mode !== 'local' && !/^ca-pub-\d{16}$/.test(client)) throw Error('Invalid AdSense client');
  if (mode === 'test' && (project.slug !== pilot || kind !== 'adapter')) throw Error('No isolated H5 test build');
  if (kind === 'adapter') html = retrofit(html, project.slug, mode);
  if (kind === 'replay') html = patchReplay(html, project.slug);
  const legacy = kind === 'replay' ? '(' + installReplay + ')("' + project.slug + '");' : '';
  const factory = mode === 'local' ? localProvider.toString()
    : 'audible => (' + googleProvider + ')("' + client + '",' + (mode === 'test') + ',audible)';
  const snippet = '<script data-uimemocho-h5>(' + install + ')("' + project.slug + '",' + retryGate + ',' + factory + ');' + legacy + '</script>';
  if (!/<\/head>/i.test(html)) throw Error('Missing game head');
  const meta = mode === 'live' ? '' : '<meta name="robots" content="noindex,nofollow">';
  return html.replace(/<\/head>/i, tag => meta + snippet + '\n' + tag);
}

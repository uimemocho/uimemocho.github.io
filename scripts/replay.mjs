import actions from './replay-actions.json' with { type: 'json' };

export const replayGames = Object.keys(actions);
const modules = {
  'prism-garden': ['game.js'], 'wild-taxi': ['game.js','fx.js'],
  'maiko-tatsujin': ['game.js','audio.js'], 'hitofude-hikoki': ['game.js','audio.js'],
  'moses-ibuki': ['game.js','audio.js'], 'afro-barber': ['game.js','audio.js'],
  'iai-giri': ['game.js'], 'renzoku-giri': ['game.js'], 'cho-iai-giri': ['game.js'],
  reishaki: ['reishaki.js'],
};
export const replayFiles = slug => modules[slug] || [];

// Each anchor is part of a reviewed result action. Never dispatch a synthetic click.
export function patchReplay(source, slug, file = 'index.html') {
  const files = replayFiles(slug);
  if (file === (files[0] || 'index.html')) {
    for (const [anchor, body, type] of actions[slug]) {
      const key = anchor + body;
      if (source.split(key).length !== 2) throw Error(slug + ': review replay action ' + anchor);
      const run = '(window.uimemochoReplay?.run ?? (fn=>fn()))';
      const wrap = '(window.uimemochoReplay?.wrap ?? (fn=>fn))';
      let replacement = run + '(()=>{' + body + '})';
      if (type === 'wrap') replacement = wrap + '(' + body + ')';
      if (type === 'solo') replacement = wrap + '(' + body + ',()=>currentMode!=="friend")';
      if (type === 'stage') replacement = '(won&&!last?' + body + ':' + replacement + ')';
      if (type === 'tower') replacement = '(state==="result"?' + replacement + ':' + body + ')';
      if (type === 'beat') replacement = '{if(st.scene==="result")' + replacement + ';else ' + body + '}';
      if (type === 'call') replacement = '{if(id==="again")' + run + '(()=>begin());else begin();return}';
      if (type === 'wait') replacement = ';await new Promise(resolve=>' + run + '(resolve));}';
      if (type === 'assign') replacement = "$('again').onclick=" + wrap + '(startGame);' + body;
      source = source.replace(key, () => anchor + replacement);
    }
    // Defer the game's frame callbacks while its result screen is covered.
    // Keep vendor scripts and ad UI on the native animation clock.
    const frames = text => text.replace(/(?<![.\w$])requestAnimationFrame\(\s*([a-zA-Z_$][\w$]*)\s*\)/g,
      '(window.uimemochoReplay?.frame ?? requestAnimationFrame)($1)');
    source = files.length ? frames(source) : source.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,
      script => script.includes('window.uimemochoReplay') ? frames(script) : script);
    if (slug === 'shanai-portal') source = source.replace('S.endShare=`', 'window.uimemochoReplay?.ready();S.endShare=`');
  }
  if (file === (files.at(-1) || 'index.html')) {
    source = source.replace(/window\.AudioContext\s*\|\|\s*window\.webkitAudioContext/g,
      '(window.uimemochoReplay?.Context || window.AudioContext || window.webkitAudioContext)')
      .replace(/new Audio\(/g,'new (window.uimemochoReplay?.Media || Audio)(');
  }
  return source;
}

// Serialized only for legacy games. Count actual retries, not inferred round completions.
export function installReplay(slug) {
  const api = window.uimemochoAds;
  if (!api) return;
  const contexts = new Set(), media = new Set();
  const track = (Base, set) => Base && new Proxy(Base, {
    construct(target, args) {
      const instance = Reflect.construct(target, args);
      set.add(instance);
      return instance;
    },
  });
  function frame(callback) {
    return requestAnimationFrame(function tick(time) {
      if (api.paused) requestAnimationFrame(tick);
      else callback(time);
    });
  }
  let suspended = [], muted = [];
  const callbacks = {
    sound: () => false,
    pause() {
      suspended = [...contexts].filter(c => c.state === 'running');
      for (const ctx of suspended) ctx.suspend().catch(()=>{});
      muted = [...new Set([...media, ...document.querySelectorAll('audio,video')])].filter(m => !m.muted);
      for (const el of muted) el.muted = true;
      if (['uritobasare','shinya-chakushin'].includes(slug)) window.speechSynthesis?.cancel();
    },
    resume() {
      for (const el of muted) el.muted = false;
      for (const ctx of suspended) if (ctx.state !== 'closed') ctx.resume().catch(()=>{});
      suspended = muted = [];
    },
  };
  const ready = () => api.result(callbacks, true);
  const run = fn => { ready(); api.retry(fn); };
  window.uimemochoReplay = {
    Context: track(window.AudioContext || window.webkitAudioContext, contexts),
    Media: track(window.Audio, media), ready, run, frame,
    wrap(fn, enabled = () => true) {
      return function(...args) {
        if (!enabled()) return fn.apply(this, args);
        run(() => fn.apply(this, args));
      };
    },
  };
}

// Only retrofit reviewed result/retry paths. Never infer ad breaks from button text or clicks.
import { replayGames } from './replay.mjs';
import preH5 from './pre-h5-games.json' with { type: 'json' };
const previous = new Set(preH5);
export const pilot = 'cho-kawara-wari';
export const adapters = [pilot, 'finger-power', 'dopamon', 'cho-toshiotoko'];

export function integration(project, html) {
  if (project.kind !== 'game') return null;
  const { slug } = project;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw Error('Invalid game slug');
  if (/data-uimemocho-h5|pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/i.test(html)) {
    throw Error(slug + ': remove the manual ad script. Pages supplies it.');
  }
  const result = /\bwindow\.uimemochoAds\??\.result\s*\(/.test(html);
  const retry = /\bwindow\.uimemochoAds\??\.retry\s*\(/.test(html);
  if (result && retry) return previous.has(slug) ? 'existing' : 'new';
  if (result || retry || !previous.has(slug)) {
    throw Error(slug + ': 再挑戦の広告連携が未完了です。PUBLISHING.md の「新作ゲーム」を確認してください。');
  }
  if (replayGames.includes(slug)) return 'replay';
  return adapters.includes(slug) ? 'adapter' : null;
}

export function retrofit(html, slug, mode) {
  const change = (from, to) => {
    if (html.split(from).length !== 2) throw Error(slug + ': review retry hook ' + from);
    html = html.replace(from, () => to);
  };
  // These older titles use a Web Audio gain bus and a single game loop.
  const hooks = (frame, gain, sound, target, extra = '') => {
    change(frame, frame + 'if(window.uimemochoAds?.paused)return;');
    return `{
      sound: () => Boolean(${sound}),
      pause() {
        this.panel = ${target};
        this.wasInert = this.panel.inert;
        this.panel.inert = true;
        this.gain = ${gain};
        if (this.gain) {
          this.volume = this.gain.value;
          this.gain.cancelScheduledValues(0);
          this.gain.value = 0;
        }
        ${extra}
      },
      resume() {
        this.panel.inert = this.wasInert;
        if (this.gain) this.gain.value = this.volume;
      }
    }`;
  };
  const retry = body => `{const nextRound=()=>{${body}};window.uimemochoAds?.retry(nextRound) ?? nextRound();}`;
  const demo = action => `
if (location.search === '?demo' && window.uimemochoAds) {
  for (let i=0; i<2; i++) {
    window.uimemochoAds.result({pause(){},resume(){}});
    window.uimemochoAds.retry(()=>{});
  }
  ${action}
}`;
  const leave = 'window.uimemochoAds?.leave();';
  if (slug === pilot) {
    const config = hooks('requestAnimationFrame(frame);', 'AU.out?.gain', 'AU.on', "$('ui')");
    const result = "show('sRes'); AU.result(); prepareShare();";
    change(result, result + 'window.uimemochoAds?.result(' + config + ');');
    change("$('bRetry').onclick=()=>{AU.ui();toReady();};", "$('bRetry').onclick=()=>" + retry('AU.ui();toReady();') + ';');
    change("$('bTop').onclick=()=>{", "$('bTop').onclick=()=>{" + leave);
    if (mode !== 'live') {
      change('#bDbg,#dbg{display:none!important}', '');
      html = html.replaceAll('chokawara_', 'chokawara_ad_preview_');
    }
    if (mode === 'local') {
      const start = 'refreshBest(); resetWorld(); frame();';
      change(start, start + demo('showResult();'));
    }
  } else if (slug === 'finger-power') {
    const config = hooks('function loop(now){requestAnimationFrame(loop);', 'AU.master?.gain', '!AU.muted', "$('#result')");
    const result = "$('#shareX').dataset.text=text;$('#result').classList.add('on')";
    change(result, result + ';window.uimemochoAds?.result(' + config + ');');
    const body = "if(G.retry())return;resetBattle();$('#result').classList.remove('on');$('#readout').className='';crackC.style.transition='opacity .4s';crackC.style.opacity=0;setCam('aim');state='intro';AU.heart();later(.7,toAim)";
    change("$('#retry').onclick=()=>{" + body + '};', "$('#retry').onclick=()=>" + retry(body) + ';');
    for (const id of ['toTitle','nextBtn']) {
      const start = "$('#" + id + "').onclick=()=>{";
      change(start, start + leave);
    }
    if (mode === 'local') html = html.replaceAll("'fp_", "'fp_h5_");
  } else if (slug === 'dopamon') {
    const config = hooks('RAF=requestAnimationFrame(tick);const raw=clamp(n-LT,0,100);', 'AU.o?.gain', 'AU.vb || AU.vs', "$('result')", 'TTS?.cancel();');
    const result = "G.st='result';G.t=0;G.slow=1;";
    change(result, result + 'window.uimemochoAds?.result(' + config + ');');
    change('if(!G.win){startRun(G.k);return;}const n=G.k+1;', 'if(!G.win){' + retry('startRun(G.k);') + 'return;}' + leave + 'const n=G.k+1;');
    change("on('bRe',()=>startRun(G.k));", "on('bRe',()=>" + retry('startRun(G.k);') + ');');
    change("on('bMp',()=>{", "on('bMp',()=>{" + leave);
    if (mode === 'local') {
      html = html.replaceAll("'dopamon3'", "'dopamon3_h5'");
      const boot = "toTitle();$('boot').classList.add('off');";
      change(boot, boot + demo("startRun(0);$('ready').classList.remove('on');G.win=false;G.why='timeout';toResult();"));
    }
  } else if (slug === 'cho-toshiotoko') {
    const config = hooks('function loop(ms){ requestAnimationFrame(loop);', 'AU.master?.gain', 'cfg.snd', "$('result')");
    const result = "G.mode='result'; show('hud',false); show('result',true);";
    change(result, result + 'window.uimemochoAds?.result(' + config + ');');
    change("$('bRe').onclick=()=>start();", "$('bRe').onclick=()=>" + retry('start();') + ';');
    change("$('bTop').onclick=()=>{", "$('bTop').onclick=()=>{" + leave);
    if (mode === 'local') html = html.replaceAll("'chotoshi.'", "'chotoshi.h5.'").replace('const DEBUG=false;', 'const DEBUG=true;');
  } else throw Error('Unknown H5 adapter');
  return html;
}

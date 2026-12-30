import test from 'node:test';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, copyFile, readFile, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { adapters, integration, pilot } from '../scripts/game-ad-hooks.mjs';
import { attachGameAds, retryGate } from '../scripts/game-ads.mjs';

const client = 'ca-pub-1234567890123456';
const source = join('public', 'apps', pilot, 'index.html');
const html = await readFile(source, 'utf8');

test('gate shows only on retry, debounces, resumes once and enforces the cooldown', () => {
  let clock = 0, request, attempts = 0, plays = 0, paused = 0, ready = 0;
  const gate = retryGate({
    prepare: () => ready++, now: () => clock,
    place(options) { attempts++; request = options; return true; },
    pause() { paused++; }, resume() { paused--; }, report() {},
  });
  const retry = () => gate.retry(() => plays++);
  const round = () => { gate.result(); gate.result(); retry(); };
  round(); round();
  assert.equal(ready, 1);
  gate.result();
  assert.equal(attempts, 0);
  retry(); retry();
  assert.equal(attempts, 1);
  assert.equal(plays, 2);
  request.beforeAd(); request.beforeAd();
  assert.equal(paused, 1);
  request.afterAd(); request.adBreakDone({ breakStatus: 'viewed' });
  assert.equal(paused, 0);
  assert.equal(plays, 3);
  clock = 179999;
  round(); round(); round();
  assert.equal(attempts, 1);
  clock++;
  round(); round(); round();
  assert.equal(attempts, 2);
  request.adBreakDone({ breakStatus: 'noAdPreloaded' });
  assert.equal(plays, 9);
  assert.equal(paused, 0);
  gate.result(); gate.leave(); retry();
  assert.equal(plays, 9);
});

test('blocked scripts, missing inventory and analytics errors leave retry available', () => {
  for (const place of [() => false, () => { throw Error(); }, o => { o.adBreakDone({}); return true; }]) {
    let plays = 0;
    const fail = () => { throw Error('blocked'); };
    const gate = retryGate({ prepare: fail, place, report: fail });
    for (let i = 0; i < 6; i++) { gate.result(); gate.retry(() => plays++); }
    assert.equal(plays, 6);
  }
});

const old = { slug: pilot, kind: 'game' };
const fresh = { slug: 'future-game', kind: 'game' };
const tool = { slug: 'utility', kind: 'tool' };
const game = `<html><head></head><body><script>
  function end() { window.uimemochoAds?.result({pause(){}, resume(){}}); }
  function again() { window.uimemochoAds?.retry(start) ?? start(); }
</script></body></html>`;
const runtime = output => output.match(/<script data-uimemocho-h5>([\s\S]*?)<\/script>/)[1];

test('new releases require both hooks, reject manual tags, and skip tools', () => {
  assert.equal(integration(fresh, game), 'new');
  assert.equal(integration(tool, game), null);
  assert.throws(() => integration(fresh, '<head></head>'), /future-game/);
  assert.throws(() => integration(fresh, game.replace('retry(', 'go(')), /future-game/);
  assert.throws(() => integration(fresh, attachGameAds(game, fresh, 'live', client)), /manual/);
  assert.equal(attachGameAds(game, tool, 'live', client), game);
  assert.equal(attachGameAds(html, old, 'off'), html);
  assert.throws(() => attachGameAds(html, old, 'live', 'bad'));
  assert.throws(() => attachGameAds(html.replace('AU.result();', ''), old, 'local'));
});

test('reviewed integrations compile, keep shares separate, and isolate debug from live', async () => {
  for (const slug of adapters) {
    const source = await readFile(join('public','apps',slug,'index.html'), 'utf8');
    for (const mode of ['live', 'local']) {
      const output = attachGameAds(source, { slug, kind: 'game' }, mode, client);
      const parts = [...output.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)]
        .map(m => m[1]).filter(code => code.includes('uimemochoAds'));
      assert.ok(parts.length >= 2);
      for (const code of parts) new Script(code);
      assert.equal(output.includes('?demo'), mode === 'local' && [pilot,'dopamon'].includes(slug));
      assert.equal(output.includes('googlesyndication.com'), mode === 'live');
      assert.equal(output.includes('noindex,nofollow'), mode === 'local');
      if (slug === pilot) assert.ok(output.includes("$('bShare').onclick=()=>share();"));
      if (slug === 'dopamon') {
        assert.ok(!output.includes('const DEBUG=true;') || output.includes('id="dbg"'));
        assert.ok(output.includes("on('rsX',()=>share('run'))"));
        assert.match(output,/if\(!G.win\)\{\{const nextRound=.*?return;\}window.uimemochoAds\?\.leave\(\);const n/);
      }
    }
  }
});

test('generated runtime waits for result, mutes only on display, skips frames and restores once', () => {
  const code = new Script(runtime(attachGameAds(game, fresh, 'live', client)));
  const events = [], scripts = [];
  const window = { gtag: (...event) => events.push(event) };
  const document = { createElement: () => ({dataset:{}}), head:{append: tag => scripts.push(tag)} };
  code.runInNewContext({ window, document });
  assert.equal(window.uimemochoAds, undefined);
  window.top = window;
  code.runInNewContext({ window, document });
  const api = window.uimemochoAds;
  const actions = [];
  const callbacks = { sound: () => false, pause: () => actions.push('mute'), resume: () => actions.push('restore') };
  const play = () => actions.push('play');
  assert.equal(scripts.length, 0);
  for (let i=0; i<3; i++) {
    api.result(callbacks);
    if (i === 0) window.adsbygoogle[0].onReady();
    api.retry(play) ?? play();
  }
  assert.equal(scripts.length, 1);
  assert.equal(scripts[0].dataset.adbreakTest, undefined);
  assert.equal(window.adsbygoogle[0].sound, 'off');
  const placement = window.adsbygoogle.at(-1);
  placement.beforeAd();
  assert.equal(api.paused, true);
  api.retry(play) ?? play();
  placement.afterAd();
  placement.adBreakDone({breakStatus:'viewed'});
  assert.deepEqual(actions, ['play','play','mute','restore','play']);
  assert.equal(api.paused, false);
  assert.equal(events.at(-1)[2].game_slug, fresh.slug);
});

test('Pages keeps off, test, approval, publisher ID, new games, exclusions and legacy opt-in distinct', async t => {
  const temp = await mkdtemp(join(tmpdir(), '_staging-uimemocho-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  for (const stage of ['off','test','mismatch','blocked','live','excluded']) {
    const root = join(temp, stage, '_site');
    const file = p => join(root, 'apps', p.slug, 'index.html');
    const projects = [fresh, old, tool];
    await mkdir(join(root, 'data'), {recursive:true});
    await writeFile(join(root, 'data','projects.json'), JSON.stringify(projects));
    for (const p of projects) {
      await mkdir(join(root,'apps',p.slug), {recursive:true});
      await writeFile(file(p), p === old ? html : game);
    }
    await copyFile('privacy.html',join(root,'privacy.html'));
    const record = 'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n';
    await writeFile(join(root,'ads.txt'),record);
    const run = () => execFileSync(process.execPath, ['scripts/prepare-ads.mjs',root], {
      stdio: 'pipe', env: { ...process.env,
        ADSENSE_CLIENT: stage === 'mismatch' ? 'ca-pub-0000000000000000' : client,
        H5_MODE: ['off','test'].includes(stage) ? stage : 'live',
        H5_APPROVED_SITE: stage === 'blocked' ? '' : 'uimemocho.github.io',
        H5_EXISTING_GAMES: stage === 'excluded' ? pilot : '',
        H5_EXCLUDE_GAMES: stage === 'excluded' ? fresh.slug : '',
      },
    });
    if (stage === 'blocked') assert.throws(run, /Confirm H5 approval/);
    else if (stage === 'mismatch') assert.throws(run, /does not match/);
    else run();
    assert.equal(await readFile(join(root,'ads.txt'),'utf8'),record);
    assert.equal(await readFile(file(tool),'utf8'),game);
    assert.equal((await readFile(file(fresh),'utf8')).includes('data-uimemocho-h5'), stage === 'live');
    assert.equal((await readFile(file(old),'utf8')).includes('data-uimemocho-h5'), stage === 'excluded');
    assert.equal((await readFile(join(root,'privacy.html'),'utf8')).includes('ゲーム内広告について'), ['test','live','excluded'].includes(stage));
    if (stage === 'test') {
      const preview = await readFile(join(root,'apps',pilot+'-h5-test','index.html'),'utf8');
      assert.ok(preview.includes('"' + client + '",true,'));
      assert.match(preview, /chokawara_ad_preview_/);
      assert.doesNotMatch(preview, /data-uimemocho-(play|analytics)/);
    }
  }
});

import { replayGames, patchReplay, replayFiles } from '../scripts/replay.mjs';

test('legacy builds compile and retry only once after a three-retry break', async () => {
  for (const slug of replayGames) {
    const dir = join('public','apps',slug);
    const html = await readFile(join(dir,'index.html'),'utf8');
    const project = { slug, kind:'game' };
    assert.equal(attachGameAds(html, project, 'off'),html);
    const out = attachGameAds(html,project,'live',client);
    const code = runtime(out);
    const parts = [...out.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]);
    for (const file of replayFiles(slug)) {
      parts.push(patchReplay(await readFile(join(dir,file),'utf8'),slug,file));
    }
    assert.ok(parts.some(part=>part.includes('window.uimemochoReplay?.run') || part.includes('window.uimemochoReplay?.wrap')),slug);
    for (const part of parts.filter(p=>p.includes('window.uimemochoReplay'))) {
      try { new Script(part); } catch {
        execFileSync(process.execPath,['--input-type=module','--check'],{input:part,stdio:'pipe'});
      }
    }
    const muted = { muted:false };
    const window = {};
    window.top = window;
    const document = { querySelectorAll:()=>[muted], createElement:()=>({dataset:{}}),head:{append(){}} };
    new Script(code).runInNewContext({window,document});
    let count = 0;
    const retry = window.uimemochoReplay.wrap(()=>count++);
    retry();
    window.adsbygoogle[0].onReady();
    retry(); retry();
    const ad = window.adsbygoogle.at(-1);
    ad.beforeAd();
    retry();
    assert.equal(muted.muted,true);
    assert.equal(count,2);
    ad.afterAd();
    ad.adBreakDone({});
    assert.equal(muted.muted,false);
    assert.equal(count,3,slug);
  }
});

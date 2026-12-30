import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { patchReplay, replayFiles } from './replay.mjs';
import { attachGameAds } from './game-ads.mjs';
import { integration, pilot } from './game-ad-hooks.mjs';

const mode = process.env.H5_MODE?.trim() || 'off';
if (!['off', 'test', 'live'].includes(mode)) throw Error('Unknown H5_MODE');
if (mode !== 'off') {
  const root = resolve(process.argv[2] || '_site');
  if (basename(root) !== '_site') throw Error('Use the assembled _site directory');
  const test = mode === 'test';
  if (!test && process.env.H5_APPROVED_SITE !== 'uimemocho.github.io') {
    throw Error('Confirm H5 approval and consent setup first');
  }
  const client = process.env.ADSENSE_CLIENT?.trim();
  if (!/^ca-pub-\d{16}$/.test(client || '')) throw Error('Invalid ADSENSE_CLIENT');
  const expected = 'google.com, ' + client.slice(3) + ', DIRECT, f08c47fec0942fa0';
  const sellers = await readFile(join(root, 'ads.txt'), 'utf8');
  if (!sellers.split(/\r?\n/).some(line => line.trim() === expected)) {
    throw Error('ADSENSE_CLIENT does not match the published ads.txt');
  }

  const slugs = value => new Set((value || '').split(',').map(v => v.trim()).filter(Boolean));
  const include = slugs(process.env.H5_EXISTING_GAMES);
  const exclude = slugs(process.env.H5_EXCLUDE_GAMES);
  const projects = JSON.parse(await readFile(join(root, 'data', 'projects.json'), 'utf8'));
  const enabled = [];
  for (const project of projects) {
    const { slug, kind } = project;
    if (kind !== 'game' || exclude.has(slug) || (test && slug !== pilot)) continue;
    if (!/^[a-z0-9-]+$/.test(slug)) throw Error('Invalid game slug');
    const file = join(root, 'apps', slug, 'index.html');
    // Keep the isolated test page free from the production analytics and play counters.
    const source = test ? join('public', 'apps', slug, 'index.html') : file;
    const html = await readFile(source, 'utf8');
    const type = integration(project, html);
    if (!test && type !== 'new' && !include.has(slug) && !(include.has('all') && type)) continue;
    if (!type) throw Error(slug + ': missing H5 integration');
    const game = attachGameAds(html, project, mode, client);
    if (test) {
      const dir = join(root, 'apps', pilot + '-h5-test');
      await mkdir(dir);
      await writeFile(join(dir, 'index.html'), game, { flag: 'wx' });
    } else {
      if (type === 'replay') for (const name of replayFiles(slug)) {
        const script = join(root, 'apps', slug, name);
        await writeFile(script, patchReplay(await readFile(script, 'utf8'), slug, name));
      }
      await writeFile(file, game);
    }
    enabled.push(slug);
  }
  console.log('H5 ' + mode + ': ' + (enabled.join(', ') || 'none'));
  if (enabled.length) {
    const privacy = join(root, 'privacy.html');
    const policy = await readFile(privacy, 'utf8');
    const heading = '<h2 class="section-title">ホスティングについて</h2>';
    if (!policy.includes(heading)) throw Error('Review ad disclosure');
    await writeFile(privacy, policy.replace(heading, `<h2 class="section-title">ゲーム内広告について</h2>
          <p>
            ${test ? '超瓦割りのテストページ' : '一部ゲームの再プレイ時'}に Google の広告配信サービスを利用します。
            Google や第三者の広告配信事業者は、Cookie などを使い、本サイトや他のサイトへのアクセスに基づく広告の配信や効果測定を行う場合があります。
            <a href="https://policies.google.com/technologies/partner-sites?hl=ja">Google による情報の利用</a>と
            <a href="https://myadcenter.google.com/">パーソナライズ広告の設定</a>をご確認ください。
            ${test ? 'テストページでは模擬広告のみを表示します。' : 'ゲームの終了、再挑戦、広告の表示結果もアクセス解析で集計します。'}
          </p>

          ${heading}`));
  }
}

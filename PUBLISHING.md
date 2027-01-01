# uimemocho の公開手順

Codex、Claude Code、Gemini CLI、手動作業で共通です。リポジトリ直下で作業します。Node.js 22.13 以降、Git、GitHub の認証済み接続を使います。通常の静的サイト公開に npm install は不要です。詳しい運用ルールは [AGENTS.md](AGENTS.md) にあります。

## 1. 作業元を確認

```sh
git remote get-url origin
git status --short --branch
git fetch origin main
git rev-list --left-right --count HEAD...origin/main
```

対象は uimemocho/uimemocho.github.io の main です。作業前は左右とも 0 が目安です。古い作業フォルダや他人の変更があれば、そのまま残して最新の origin/main から作業します。変更がない状態で遅れているだけなら git merge --ff-only origin/main を使えます。元のフォルダを丸ごとコピーして上書きしないでください。

## 2. 作品を登録

- 本体は `public/apps/<slug>/index.html`、素材は同じフォルダ内、一覧画像は `public/project-thumbnails/catalog/<slug>.webp` に **640×336 の WebP** で置きます（640×400 など他のサイズは一覧の左右に余白が出るため、`npm run check:publish` で止まります）。共有用の OGP 画像は 1200×630 で作り、一覧画像はそれを縮小して作ります。画像の中に左右の帯や余白を焼き込まないでください。公開前にファイルサイズ、権利、不要な開発ファイル・秘密情報の混入がないことを確認します。
- `data/projects.json` で既存の記載例に合わせて slug、title、kind（game または tool）、description、url（/apps/<slug>/）、thumbnail、sourceFolder、sourceEntry、publishedAt、updatedAt を設定します。更新では slug と publishedAt を維持します。
- HTML に閉じる head タグを残します。GA4、プレイ・利用計測、ピックアップ画像の選定は公開時に自動処理されます。ソースへの計測タグの追加や専用バナーの制作、旧いいね設定の変更、通常の作品追加での Worker 再デプロイは不要です。
- 既存作品の差し替えは [テスト公開のルール](AGENTS.md#test-publication-before-updating-production-standing-user-request) に従います。未掲載の確認用フォルダを使い、本番反映の依頼を待ちます。ローカル確認だけの依頼では push しません。
- 新作ゲームは下の[再挑戦の連携](#h5-games)を制作・登録担当が組み込みます。ツールは対象外です。

## 3. 確認して必要なファイルだけコミット

```sh
npm run check:publish
npm run preview
```

http://127.0.0.1:4173/ で一覧、詳細、起動、スマホ幅、主要操作を確認します。ポート使用中は PORT=4180 npm run preview のように変更できます。別ターミナルで以下を実行します。例の slug を実際の作品に置き換えます。

```sh
slug=your-slug
du -sh "public/apps/$slug" public
git add -- "public/apps/$slug" "public/project-thumbnails/catalog/$slug.webp" data/projects.json
git diff --cached --stat
git diff --cached --check
git diff --cached -- data/projects.json
git commit -m "Add $slug"
```

## 4. 本番公開と確認

公開依頼がある場合だけ進みます。push の直前にもう一度取得し、意図した変更だけか確認します。

```sh
git fetch origin main
git log --oneline origin/main..HEAD
git diff --stat origin/main...HEAD
git merge-base --is-ancestor origin/main HEAD && git push origin HEAD:main
```

main に別の変更があれば取り込んで再検証します。カタログは最新の main の項目を残し、対象作品だけを反映し直します。強制 push は使いません。

[Actions](https://github.com/uimemocho/uimemocho.github.io/actions) で対象コミットの Deploy GitHub Pages の deploy 成功を確認します。Worker を変更した場合は Deploy play counts のデプロイ工程も確認します。CLI では次の手順を使えます。

```sh
gh run list --commit "$(git rev-parse HEAD)" --json databaseId,name,status,conclusion
# 対象の databaseId ごとに実行
gh run watch RUN_ID --exit-status
npm run verify:live -- "$slug"
```

サイト全体の変更では引数なしの `npm run verify:live` で代表のゲームとツールを確認できます。配信コミット、一覧、画像、計測タグ、集計APIを読み取り専用で検証します。反映待ちの場合は少し待ってから再確認します。実画面も確認し、公開 URL とコミット、サイズ、確認結果を報告します。テスト用のプレイや投票は本番に送りません。

<a id="h5-games"></a>
## 新作ゲームの再挑戦と広告

新作の `kind: "game"` はすべて対象です。制作・登録を担当するエージェントが作品の `index.html` に以下の連携を入れ、通常のコミットに含めます。ユーザーの追加作業は不要です。SDK、広告IDや GA4 タグを作品に直書きせず、ツールやカタログ外のテスト版には組み込みません。

```js
// 結果が確定したときに1回。各関数名は作品の実装に合わせる。
window.uimemochoAds?.result({
  sound: () => soundEnabled,
  pause() { pauseGameAndMute(); },
  resume() { restoreGameAndSound(); }
});

// 結果画面で再挑戦が選ばれたときのみ。startRound は引数なしの関数。
function onRetry() {
  window.uimemochoAds?.retry(startRound) ?? startRound();
}

// タイトル、マップ、次ステージへ移るときに呼ぶ。共有時には呼ばない。
function onLeaveResult() {
  window.uimemochoAds?.leave();
}
```

- `pause` で進行、入力と音を即時停止し、`resume` で元の設定に戻す。元がミュートなら維持する。必要ならループと入力で `window.uimemochoAds?.paused` を確認する。再開処理でラウンドを開始しない。新しいラウンドを開始するのは上記の `startRound` だけ。
- 初回、プレイ中、共有、タイトル、次ステージ、対戦中には挟まない。結果から再スタートする自然な区切りに接続する。外部JS主体の作品でも上記の窓口はエントリーHTML内に置く。再挑戦がない場合は結果から遊び直せる操作を設計する。プレイ画面のタップや文言の推測で代用しない。
- `npm run check:publish` と GitHub Actions は新作で result / retry の記述が欠けていると対象slugを示して止まる。実際の呼び出し順、音、入力は別途プレイして確認する。過去作品の一覧 `scripts/pre-h5-games.json` に新作を追加しない。
- `npm run preview` で配信オフの再挑戦を確認する。別ポートで `PORT=4190 npm run preview:ads` を実行すると対応作で模擬広告が出る。3ラウンドごとの再挑戦が対象で、表示後180秒間は再表示しない。[超瓦割り](http://127.0.0.1:4190/apps/cho-kawara-wari/?demo) と [ドパモン](http://127.0.0.1:4190/apps/dopamon/?demo) の短縮デモでは「もう一回」を押す。広告サービスへの接続はない。
- リリース後に `npm run verify:live -- <slug>` で計測と広告コードの有無を確認する。主な流れは従来どおり main への push → Pages での組み立て → 公開。ローカルコミットだけではデプロイされない。

### 配信管理（通常の作品登録では操作不要）

Google のサイト確認は `public/ads.txt` を使う。サイト審査と [H5 ゲーム広告の承認](https://support.google.com/adsense/answer/1705831?hl=ja) は別。掲載前に [Pages の利用条件](https://docs.github.com/ja/site-policy/github-terms/github-terms-for-additional-products-and-features)、掲載先・コンテンツの適否、プライバシー表示、[同意管理](https://support.google.com/adsense/answer/7670013?hl=ja) を確認する。このコードは CMP の設定を代行しない。自動広告はオフにしておく。

配信責任者が GitHub Actions のリポジトリ変数を設定し、Deploy GitHub Pages を実行する。再ビルドしてから反映される。

| 変数 | 設定 |
| --- | --- |
| H5_MODE | 未設定または off なら全作品で配信停止。test は超瓦割りの別URLだけ。live で新作全件と指定済みの既存作が対象 |
| ADSENSE_CLIENT | test / live 時のみ。公開ID（ca-pub- と16桁の数字）。ads.txt との一致を検証 |
| H5_APPROVED_SITE | Google の承認、配信条件と本番公開指示を確認した後に限り uimemocho.github.io を設定。live で必須 |
| H5_EXISTING_GAMES | 試遊・承認済み既存作のslugをカンマ区切り。空なら既存作は対象外。全対応作を試遊して承認を得た場合だけ all を指定。新作は登録不要 |
| H5_EXCLUDE_GAMES | 除外するslugをカンマ区切り。新旧とも除外が最優先 |

- 既存作の連携は `scripts/game-ad-hooks.mjs` にある。既存86作品の原本はそのまま。[対応範囲](H5-COVERAGE.md)も確認する。公開前の試遊と本番反映の指示は [AGENTS.md](AGENTS.md) に従う。test の /apps/cho-kawara-wari-h5-test/ は Google テストモード、保存領域を分離しカタログ・計測から除外。実広告を自分でテストしない。
- GA4 で game_slug と break_status をイベントスコープのカスタムディメンションに登録する。7日間の再挑戦率（round_retry ÷ round_complete）、1起動あたりのラウンド数（round_complete ÷ game_play）、retry_break_done の内訳と AdSense の実収益を照合する。広告候補を表示回数として扱わない。初回操作のプレイ数は従来どおり1起動1回。

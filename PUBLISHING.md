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

- 本体は `public/apps/<slug>/index.html`、素材は同じフォルダ内、画像は `public/project-thumbnails/catalog/<slug>.webp` に置きます。公開前にファイルサイズ、権利、不要な開発ファイル・秘密情報の混入がないことを確認します。
- `data/projects.json` で既存の記載例に合わせて slug、title、kind（game または tool）、description、url（/apps/<slug>/）、thumbnail、sourceFolder、sourceEntry、publishedAt、updatedAt を設定します。更新では slug と publishedAt を維持します。
- HTML に閉じる head タグを残します。GA4、プレイ・利用計測、ピックアップ画像の選定は公開時に自動処理されます。ソースへの計測タグの追加や専用バナーの制作、旧いいね設定の変更、通常の作品追加での Worker 再デプロイは不要です。
- 既存作品の差し替えは [テスト公開のルール](AGENTS.md#test-publication-before-updating-production-standing-user-request) に従います。未掲載の確認用フォルダを使い、本番反映の依頼を待ちます。ローカル確認だけの依頼では push しません。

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

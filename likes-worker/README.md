# プレイ数・ツール利用回数・訪問者数

既存の Worker 名、D1 バインディング、`data/likes.json`、ワークフローのパスは接続を維持するためそのまま使います。旧投票 API は停止し、以前の `likes` テーブルと `schema.sql` は履歴として残します。旧 SQL の実行は不要です。

## 公開と確認

- `likes-worker/` を変更した場合、main への push で Actions の **Deploy play counts** がテスト後に Worker をデプロイします。既存の `CLOUDFLARE_API_TOKEN` を使います。デプロイ部分がスキップされていないことを確認してください。
- 初回アクセスで `plays` テーブルがなければ Worker が自動作成します。日付または `total` と作品名の組で件数を保持します。ツールの行は `@tool:<slug>`、訪問者の行は `@visits` です。1回の加算で本日分と累計を同一バッチで更新します。
- Pages と Worker は独立して反映されます。初回切り替えで集計が表示されない場合は両方のデプロイと、トップのネットワーク欄で `GET /plays` の結果を確認します。Worker の再実行は同じワークフローから行えます。
- 既存のカタログにない作品は公開カタログを取得して確認します。キャッシュは60秒です。既存ゲームはカタログ取得に失敗しても集計できます。
- 認証なしの目安のカウンターです。ブラウザ側で初回操作と同日訪問の重複を抑えます。アクセス元の検査だけで自動送信や改ざんを完全に防ぐことはできません。

## リクエスト

- `GET /plays` が日本時間の日付、訪問者数、ゲーム別のプレイ数（counts）、ツール別の利用回数（uses）を返します。どちらも本日、直近7日、累計を別々に集計します。
- `POST /plays` はゲームの slug、`POST /uses` はツールの slug、`POST /visits` は日本時間の日付（YYYY-MM-DD）をテキストで受け取ります。ブラウザ識別子は不要です。
- 本番の動作確認のためにダミーの加算は行わず、手元で `npm run test:catalog` を実行します。

## レポートの初回接続

初回同期前は `launch-stats.json` の公開用集計（2026年12月29日まで）を使用します。週間分は集計終了後36時間で自動失効します。累計は自動同期した集計に置き換わり、加算しません。このファイルを作品公開のたびに更新する必要はありません。

[対象の GA4 プロパティ](https://analytics.google.com/analytics/web/#/a404040353p549153460/reports/intelligenthome) は `549153460` です。対象サイトは `https://uimemocho.github.io/`、ウェブストリーム ID は `15404919415` です。両方の ID は `wrangler.jsonc` に設定済みです。[ストリーム ID](https://developers.google.com/analytics/devguides/reporting/data/v1/api-schema#dimensions) で集計を絞り込みます。

1. [Google の手順](https://developers.google.com/analytics/devguides/reporting/data/v1/quickstart?hl=ja)に沿って Analytics Data API を有効にし、読み取り用のサービスアカウントに対象の GA4 プロパティの閲覧権限を付けます。
2. Cloudflare の既存 Worker の Secrets に `GA4_SERVICE_ACCOUNT`（サービスアカウントの JSON）を安全に設定します。測定 ID は従来どおり Pages 用です。鍵はチャットやリポジトリ、公開ファイルに貼らないでください。
3. デプロイ後に [Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/) が日本時間の3時、9時、15時、21時の各17分に実行されます。最初の同期後、D1 の trends テーブルにある fetched の更新時刻を確認できます。以降の作品追加や日々の選定で操作はありません。

[GA4 レポート](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport) を次のように分けます。集計は日本時間を想定しています。

- サイト全体は最初の作品公開より前の 2026-01-01 から昨日までを一括指定し、日付や作品で分割せずに activeUsers と screenPageViews を取得します。日ごとのユーザー数は足しません。trends の id=3 に同じプロパティ・ストリームで確認した最多人数と同じ集計日の表示回数を保存します。再集計で人数が下がった場合や同期失敗時も、以前の集計日と実績を一緒に残します。
- 作品別累計はゲームとツールを対象に、2026-01-01 から昨日までの page_view を取得します。公開カタログの /apps/<slug>/、末尾の / なし、index.html の各パスをまとめ、集計日と件数を id=4 に保存します。公開前の利用やプレイには換算しません。
- ゲームの週間順位は昨日までの7日間の game_play と page_view を pagePath で分け、公開カタログにあるゲームだけを対象にします。D1 には週間プレイ順位（id=1）と週間閲覧順位・表示回数（id=2）を保存します。自動選定にはカスタムディメンションの登録は不要です。
- 週間プレイ順位が5本に満たない場合や36時間以上更新がない場合は、当日を含む直近7日間の D1 のプレイ順位を使います。GA4 と D1 の数値は合算しません。本日の順位、作品別のプレイ数、トップ訪問者数は D1 から取得します。

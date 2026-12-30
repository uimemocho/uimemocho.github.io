# uimemocho

作品の登録・更新・公開では、リポジトリ共通の次の2ファイルを参照してください。

@AGENTS.md
@PUBLISHING.md

作業前に git fetch origin main で最新の公開元を確認します。ローカル確認は npm run preview、公開前は npm run check:publish、公開後は npm run verify:live -- <slug> を使います。

新作ゲームは毎回、公開担当が [PUBLISHING.md の再挑戦の連携](PUBLISHING.md#h5-games) を index.html に実装し、通常の公開コミットに含めます。ユーザーから個別指示は不要です。配信設定、SDK、過去作一覧には触れず、ツールは対象外です。npm run preview:ads で模擬広告と復帰を確認してください。

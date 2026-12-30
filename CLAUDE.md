# uimemocho

作品の登録・更新・公開では、リポジトリ共通の次の2ファイルを参照してください。

@AGENTS.md
@PUBLISHING.md

作業前に git fetch origin main で最新の公開元を確認します。ローカル確認は npm run preview、公開前は npm run check:publish、公開後は npm run verify:live -- <slug> を使います。

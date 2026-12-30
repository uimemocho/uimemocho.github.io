# 既存ゲームの広告対応範囲

導入時のゲーム100作品中、86作品に再挑戦の連携を用意。ツールは対象外。対応は配信開始や端末試験完了を意味しない。設定は [公開手順](PUBLISHING.md#h5-games) を参照。

先行4作は3ラウンドごとの再挑戦、追加82作は結果からの再挑戦3回ごとに判定する。前回の広告終了から180秒間は表示しない。追加分では round_retry を記録し、round_complete を推定送信しない。再挑戦率の分母に使えるのは先行4作と終了計測のある新作のみ。

## 対象外の14作品

- 世紀末ジャン拳　試合が自動進行し、終了後はタイトルへ移動
- ウホーマン　相談の送信にラウンドの区切りがない
- HOKUSAI — Survive the Great Wave　結果後は版木復元またはタイトルへ移動
- 錯視ラボ / ILLUSION LAB　錯視の観察と計測が中心
- 終電伝説 〜声のない街〜　戦闘不能後は自動で復帰
- PENCIL MEISTER　新品への交換は制作途中にも使う操作
- 花咲かじいさん INFINITY　転生は育成の進行操作
- 勇者が来ない村　結末からタイトルへ戻る構成
- SYNAPSE:2038　クリア後は次の場面へ進行
- 勇者がまた来た。　敗北時の復活は物語内の進行
- ハロウィン、仮装が脱げない。　ゲームオーバー後はセーブ読込またはタイトルへ移動
- 超絵画教室　別のお題を選ぶホーム画面へ移動
- ねこ盛りパフェ　結果後はマップへ移動。最初からの操作はポーズ中
- あと5分だけ　次の日への進行と週の集計が中心

## 対応作品

|作品|公開用slug|連携|
|---|---|---|
|北斎かるた|hokusai-karuta|再挑戦|
|ナチュラルジャッジ|natural-judge|再挑戦|
|マッチテキスト|match-text|再挑戦|
|アリの巣日記|ant-nest-diary|再挑戦|
|PRISM GARDEN|prism-garden|再挑戦|
|RUBIK 3D — 3x3x3 世界記録モード|rubik-3d|再挑戦|
|ドパガキ・ブラスト|dopagaki-blast|再挑戦|
|宵越しの館|yoigoshi-no-yakata|再挑戦|
|食パン遅刻ダッシュ|shokupan-dash|再挑戦|
|ノティブレイカー|noti-breaker|再挑戦|
|ハニワ、ブラジルまで|haniwa-brazil|再挑戦|
|桃太郎 ― 鬼哭島 ―|momotaro-kikoku|再挑戦|
|DOPAGAKI BRAIN BEAT|dopagaki-brain|再挑戦|
|竜宮クロノ|ryugu-chrono|再挑戦|
|十五夜|jugoya|再挑戦|
|ENEMY RUN|enemy-run|再挑戦|
|紙闘|paper-bout|再挑戦|
|ころがれ！小銭GP|kozeni-gp|再挑戦|
|あのゲーム|ano-game|再挑戦|
|紙走|paper-run|再挑戦|
|紙給|paper-supply|再挑戦|
|超ちゃぶ台返し|cho-chabudai-gaeshi|再挑戦|
|一筆野球|ippitsu-yakyu|再挑戦|
|極土下座|goku-dogeza|再挑戦|
|じゃーねー！|jaanee|再挑戦|
|しゅりけん|shuriken|再挑戦|
|お母さんにゲーム売り飛ばされた|uritobasare|再挑戦|
|すしぱず|sushipazu|再挑戦|
|うろおぼ絵師|urooboeshi|再挑戦|
|ワイルドタクシー|wild-taxi|再挑戦|
|うろおぼ絵師 受験編|urooboeshi-juken|再挑戦|
|デザインツミツミ|design-tsumitsumi|再挑戦|
|舞妓の達人|maiko-tatsujin|再挑戦|
|社内ポータル、何かいる。|shanai-portal|再挑戦|
|DOMパニック！|dom-panic|再挑戦|
|崩れたLPを直せ|kuzureta-lp|再挑戦|
|ぶつからないおじさん|butsukaranai-ojisan|再挑戦|
|カラードロップ16|color-drop-16|再挑戦|
|電線五線譜|densen-gosenfu|再挑戦|
|オカン大戦|okan-taisen|再挑戦|
|一筆飛行機|hitofude-hikoki|再挑戦|
|AZURE ACE|azure-ace|再挑戦|
|モーゼの息吹|moses-ibuki|再挑戦|
|STACK GT|stack-gt|再挑戦|
|コロコロタワー|korokoro-tower|再挑戦|
|あのカクテル|ano-cocktail|再挑戦|
|居合斬り|iai-giri|再挑戦|
|連続斬り|renzoku-giri|再挑戦|
|超居合斬り|cho-iai-giri|再挑戦|
|フィンガーパワー|finger-power|先行|
|セロ活|sero-katsu|再挑戦|
|ハットトリック|hat-trick|再挑戦|
|アフロバーバー|afro-barber|再挑戦|
|コーラシェイク|cola-shake|再挑戦|
|えんとつ間に合え！|entotsu-maniae|再挑戦|
|スライムリベンジ|slime-revenge|再挑戦|
|しゃぼん玉とばそ|shabon-tobaso|再挑戦|
|ノリノリポンポン|norinori-ponpon|再挑戦|
|ハエつまみ|hae-tsumami|再挑戦|
|消せない広告バスター|kesenai-koukoku-buster|再挑戦|
|ほぐほぐチーズ|hogu-hogu-cheese|再挑戦|
|ジャンモン！|janmon|再挑戦|
|拡散性リバーシ|kakusan-reversi|再挑戦|
|真・拡散性リバーシ|shin-kakusan-reversi|再挑戦|
|波動の極み|hado-no-kiwami|再挑戦|
|深夜着信|shinya-chakushin|再挑戦|
|砂金さがし|sakin-sagashi|再挑戦|
|拡散性ビリヤード|kakusan-billiards|再挑戦|
|拡散性ダーツ|kakusan-darts|再挑戦|
|超瓦割り|cho-kawara-wari|先行|
|拳の頂|ken-no-itadaki|再挑戦|
|特撮カメラマン！|tokusatsu-cameraman|再挑戦|
|霊写機|reishaki|再挑戦|
|超レスバトル|cho-res-battle|再挑戦|
|超ギュられる|cho-gyurareru|再挑戦|
|超忘年会|cho-bonenkai|再挑戦|
|超満員電車|cho-manin-densha|再挑戦|
|超強運|cho-kyoun|再挑戦|
|超ツイ廃|cho-tsuihai|再挑戦|
|ドパモン|dopamon|先行|
|超大掃除|cho-osoji|再挑戦|
|超歌合戦|cho-utagassen|再挑戦|
|超サウナ|cho-sauna|再挑戦|
|超足ツボ|cho-ashitsubo|再挑戦|
|超除夜の鐘|cho-joya-no-kane|再挑戦|
|超年男|cho-toshiotoko|先行|

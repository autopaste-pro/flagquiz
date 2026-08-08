# 引き継ぎ書：世界の国旗クイズ（iPhone用オフラインWebアプリ）

> このファイルは Claude Code への引き継ぎ用です。
> まずこの1枚を読めば、いま何ができていて、次に何をすればいいかが分かります。

---

## 0. 最優先タスク（これをやってほしい）

**このフォルダの中身を GitHub にプッシュし、GitHub Pages で公開して `https://` のURLを出す。**

ユーザーは GitHub の無料アカウントを持っている。iPhone の Safari でそのURLを開き
「ホーム画面に追加」してアプリ化するのがゴール。

### 手順（gh CLI がある場合）

```bash
cd <このフォルダ>

# 1. Git リポジトリ化
git init -b main
git add -A
git commit -m "世界の国旗クイズ（オフライン対応PWA）"

# 2. GitHub にリポジトリを作ってプッシュ（public であること。Private だと Pages が有料プラン限定）
gh repo create flagquiz --public --source=. --remote=origin --push

# 3. GitHub Pages を有効化（main ブランチのルートを公開）
OWNER=$(gh api user --jq .login)
gh api -X POST repos/$OWNER/flagquiz/pages \
  -f "source[branch]=main" -f "source[path]=/" || \
gh api -X PUT repos/$OWNER/flagquiz/pages \
  -f "source[branch]=main" -f "source[path]=/"

# 4. 1〜2分待ってURLを確認
gh api repos/$OWNER/flagquiz/pages --jq .html_url
```

`gh` が無い／未ログインなら `gh auth login` から。
ブラウザ操作でやる場合は「Settings → Pages → Source: Deploy from a branch → main / (root)」。

### 完了したらユーザーに伝えること

- 発行された URL（`https://<ユーザー名>.github.io/flagquiz/` の形）
- iPhone の **Safari** で開く →「共有」ボタン →「ホーム画面に追加」
- 追加後に一度アイコンから起動して1問遊ぶ（これでオフラインキャッシュが完成する）
- 以降は機内モード・圏外でも起動する

### 注意点

- **必ず public リポジトリ**（private だと Pages が使えないプランがある）
- **必ず https**。http だと Service Worker が動かず、オフライン起動できない
- `index.html` は必ずリポジトリのルート直下に置く（サブフォルダに入れない）
- `.nojekyll` を同梱済み（Jekyll のビルド処理を無効化するため。消さないこと）

---

## 1. これは何か

スマホ（主にiPhone）で、外出先・圏外でも遊べる国旗クイズアプリ。

- 世界153か国の国旗を見て、国名を **4択（2×2グリッド）** で当てる
- ヒントは **経済 → 観光 → 雑学** の順に、ボタンを押すと1つずつ開く
- 回答すると **正解音／不正解音**（Web Audio でその場生成）＋バイブが鳴る
- 回答後にその国のプロフィール（首都・人口・面積・通貨・公用語・経済概況・見どころ3点）を表示
- 正解した国は **「制覇マップ」** に記録され、世界地図が塗りつぶされていく
- モード：10問チャレンジ ／ エンドレス
- 難易度：かんたん（25か国）／ ふつう（70か国）／ むずかしい（153か国）
- 地域フィルタ：アジア／中東・中央アジア／ヨーロッパ／アフリカ／北中米・カリブ／南アメリカ／オセアニア

**外部通信は一切しない。** 国旗画像・世界地図・音、すべてファイル内蔵。

---

## 2. ファイル構成

| ファイル | 役割 |
|---|---|
| `index.html` | 本体。約1MB。HTML/CSS/JS/データ/画像すべて1ファイルに内蔵 |
| `manifest.webmanifest` | PWA設定（アプリ名「国旗クイズ」、standalone表示、アイコン定義） |
| `sw.js` | Service Worker。オフライン起動用のキャッシュ制御 |
| `icon-180.png` | iPhone ホーム画面アイコン（apple-touch-icon） |
| `icon-192.png` / `icon-512.png` | manifest 用アイコン |
| `.nojekyll` | GitHub Pages で Jekyll 処理を無効化 |
| `README.txt` | エンドユーザー向けの設置手順（自前サーバー用に書いたもの） |
| `HANDOFF.md` | このファイル |

---

## 3. index.html の中身（改修するとき用）

すべて1ファイル。`<script>` 内の先頭に3つの巨大データが埋め込まれている。

```js
const DATA  = [...]   // 153か国のクイズデータ（下記スキーマ）
const MAP   = {...}   // 世界地図のSVGパス {vb:[x,y,w,h], paths:{cc:"d属性"}, dots:{cc:[x,y]}}
const FLAGS = {...}   // 国旗画像 {cc:"data:image/webp;base64,..."} 153枚・384x288px
```

### DATA のスキーマ

```json
{
  "code": "pe",                      // ISO 3166-1 alpha-2（小文字）。地図・国旗のキーも兼ねる
  "name": "ペルー",
  "region": "南アメリカ",
  "level": 2,                        // 1=かんたん 2=ふつう 3=むずかしい
  "hints": {
    "economy": "...", "tourism": "...", "culture": "..."
  },
  "info": {
    "capital": "リマ", "population": "約3400万人", "area": "約128.5万km²",
    "currency": "ソル（PEN）", "language": "スペイン語・ケチュア語",
    "economy": "…（100〜140字）",
    "highlights": ["…", "…", "…"]    // 必ず3項目
  }
}
```

**ヒント文の鉄則**：国名・首都名・通貨名・国名を含む固有名詞を書かない（答えがバレるため）。
既存153件は機械チェック済み。国を追加するときも同じチェックをすること。

### 主要な関数

| 関数 | 役割 |
|---|---|
| `poolOf()` | 難易度＋地域から出題プールを算出。該当4か国未満なら難易度を自動で緩める |
| `start()` / `nextQ()` | ゲーム開始・次問題生成。選択肢は「似た国旗グループ→同地域→全体」の優先順で選ぶ |
| `answer()` | 判定・採点・制覇マップへの登録・情報カード表示 |
| `SFX` | 効果音。`correct` / `wrong` / `newland` / `finish` / `tap` |
| `buildMap()` / `paintMap()` | 制覇マップのSVG生成と塗り分け |
| `buildZoomChips()` | 地域ズームボタン。国のbboxから外れ値を除いて範囲算出（日付変更線対策済み） |

### 採点ルール

ノーヒント100点／ヒント1つ70点／2つ50点／3つ30点。3連続正解以上で +20点ボーナス。

### 保存

`localStorage` のキー `flagquiz.conquered.v1` に、制覇した国コードの配列を保存。
try/catch で包んであり、保存できない環境ではメモリのみで動作して画面下に注意書きが出る。

---

## 4. よくある改修

**国を追加する** → `DATA` に1件足し、`FLAGS` にその国のWebP（384x288, data URI）を足す。
地図は `MAP.paths` に既にある国ならそのまま塗られる。無ければ `MAP.dots` に投影座標を追加。

**内容を更新して再公開する** → `index.html` を差し替えたあと **必ず `sw.js` の
`const CACHE = 'flagquiz-v1'` を `v2` などに変える**。変えないと iPhone 側が
古いキャッシュを掴んだままになる。制覇マップの記録は消えない。

**音を消したい／変えたい** → `SFX` オブジェクト内の `tone()` 呼び出しを編集。
周波数・波形（sine/triangle/sawtooth）・長さ・音量を指定するだけ。

---

## 5. 検証済みの事項（回帰テストの観点）

- 選択肢に重複なし・正解が必ず1つ含まれる（400問ぶんの総当たりで確認）
- 全153か国が出題されうる（エンドレス160問で153種類すべて出現）
- 長い国名（ボスニア・ヘルツェゴビナ等）が2×2グリッドからはみ出さない
- ネットワーク完全遮断でも起動・全国旗表示・全機能動作（外部リクエスト0件）
- Service Worker 登録 → オフラインでリロード → 正常起動

改修したらこの5点を再確認すること。

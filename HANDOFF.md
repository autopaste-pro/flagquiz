# 引き継ぎ書：世界の国クイズ（iPhone用オフラインWebアプリ 2本立て）

> Claude Code への引き継ぎ用。この1枚で、現状と次にやることが分かります。

---

## 0. 最優先タスク

**このフォルダの中身を GitHub にプッシュし、GitHub Pages で公開して `https://` のURLを出す。**

ユーザーは GitHub の無料アカウントを持っている。iPhone の Safari でそのURLを開き
「ホーム画面に追加」してアプリ化するのがゴール。

```bash
cd <このフォルダ>

git init -b main
git add -A
git commit -m "世界の国クイズ（国旗モード／推理モード）"

# public であること（private だと Pages が使えないプランがある）
gh repo create flagquiz --public --source=. --remote=origin --push

OWNER=$(gh api user --jq .login)
gh api -X POST repos/$OWNER/flagquiz/pages -f "source[branch]=main" -f "source[path]=/" || \
gh api -X PUT  repos/$OWNER/flagquiz/pages -f "source[branch]=main" -f "source[path]=/"

sleep 90
gh api repos/$OWNER/flagquiz/pages --jq .html_url
```

`gh` が無い／未ログインなら `gh auth login`。ブラウザ操作なら
「Settings → Pages → Source: Deploy from a branch → main / (root)」。

### 完了したらユーザーに伝えること

- 発行URL（`https://<ユーザー名>.github.io/flagquiz/` の形）
- **Safari** で開く →「共有」→「ホーム画面に追加」
- **ルート（`/`）をホーム画面に追加すればアイコン1つで両モードを行き来できる**
  （ランチャーの `scope` が `./` なので、`/flag/` `/guess/` へ移動しても standalone のまま）
- 国旗モード（`/flag/`）と推理モード（`/guess/`）を個別に追加することもできる（アイコンも別）
- 追加後に一度アイコンから起動して1問遊ぶ → 以降は機内モード・圏外でも起動する

### 注意点

- **必ず public**／**必ず https**（http だと Service Worker が動かずオフライン起動できない）
- フォルダ構成を変えないこと。`flag/` と `guess/` は互いを `../guess/` `../flag/` で参照している
- `.nojekyll` を各所に同梱済み（消さないこと）

### すでに前の版を公開済みのリポジトリに上げ直す場合（重要）

前の版はリポジトリのルート直下にアプリ本体と `sw.js` を置いていた。今回はルートが
モード選択ページに変わり、アプリは `flag/` と `guess/` に移動している。
**古いファイル（特にルートの `sw.js`）を消さずに上書きすると、iPhone 側が古い
Service Worker のキャッシュを掴んだままになり、新しい画面が出ない。**

```bash
# 既存リポジトリを clone 済みのディレクトリで実行する場合
git rm -r --cached . >/dev/null
find . -maxdepth 1 ! -name . ! -name .git -exec rm -rf {} +   # .git 以外を全削除
cp -a <この配布フォルダ>/. .                                    # 新しい一式を展開
git add -A && git commit -m "2アプリ構成に刷新" && git push
```

ユーザーへの案内：上書き後に古い画面が出た場合は、ホーム画面のアイコンを一度削除し、
Safari で開き直してから「ホーム画面に追加」をやり直せば直る。

---

## 1. 何ができているか

同じ153か国のデータを使う、**2つのクイズアプリ**。外部通信はゼロ（国旗画像・世界地図・音すべて内蔵）。

### `flag/` 国旗モード
国旗を見て国名を4択（2×2）で当てる。ヒントは経済→観光→雑学をボタンで1つずつ開く
（ノーヒント100点／1つ70／2つ50／3つ30、3連続正解から+20）。正解音・不正解音つき。

### `guess/` 推理モード
**雨温図 → 主な産業 → 歴史・概要 → 首都** の4枚のカードを横スワイプでめくり、4択で当てる。
- スワイプするほど得点が下がる：**400 → 300 → 200 → 120点**
- 首都カードは `●●●●` の伏字（文字数だけ分かる）。「首都を表示する」にチェックで全表示、**−70点**
- 正解すると国旗が現れて、国プロフィールが続く
- 選択肢は既定で「気候が似ている国」から選ばれる（雨温図だけでは切れない難度）

### 共通
- モード：10問チャレンジ／エンドレス
- 難易度：かんたん25／ふつう70／むずかしい153か国、地域フィルタ7種
- **制覇マップ**：正解した国が世界地図に塗られる。2つのアプリで記録を共有
  （`localStorage` はドメイン単位なので、同じ Pages 上にある限り自動で共有される）

---

## 2. ファイル構成

```
/                       ランチャー（2モードへのリンク＋これ自体もPWA）
  index.html
  manifest.webmanifest / sw.js / icon-180,192,512.png
  .nojekyll
  HANDOFF.md            このファイル
/flag/                  国旗モード（自己完結・PWA）
  index.html            約1.0MB（データ・画像すべて内蔵）
  manifest.webmanifest / sw.js / icon-180,192,512.png / .nojekyll
/guess/                 推理モード（自己完結・PWA）
  index.html            約1.15MB
  manifest.webmanifest / sw.js / icon-180,192,512.png / .nojekyll
```

---

## 3. データ構造（改修するとき用）

各 index.html の `<script>` 冒頭に埋め込み。

```js
const DATA  = [...]   // 153か国。下記スキーマ
const MAP   = {...}   // 世界地図SVG {vb:[x,y,w,h], paths:{cc:"d属性"}, dots:{cc:[x,y]}}
const FLAGS = {...}   // 国旗 {cc:"data:image/webp;base64,..."} 384x288px
```

```json
{
  "code": "pe", "name": "ペルー", "region": "南アメリカ", "level": 2,
  "hints": { "economy": "…", "tourism": "…", "culture": "…" },
  "info": { "capital": "リマ", "population": "…", "area": "…", "currency": "…",
            "language": "…", "economy": "…", "highlights": ["…","…","…"] },

  "capitalShort": "リマ",          // 推理モードのみ：伏字カード用の短い首都名
  "lat": -12.05, "lon": -77.04,    // 推理モードのみ：首都の緯度経度
  "climate": { "t": [12個の月別平均気温℃], "p": [12個の月別降水量mm] },
  "industry": ["…","…","…"],       // 3〜5項目
  "history":  "…"                  // 150〜200字
}
```

**テキストの鉄則**：`hints` `industry` `history` に、国名・国民の呼称・首都名・
国名を含む複合語を書かない（答えがバレる）。既存153件は機械チェック済み。

---

## 4. 主要な関数

| 関数 | 役割 |
|---|---|
| `poolOf()` | 難易度＋地域から出題プール算出。該当4か国未満なら自動で難易度を緩める |
| `climateChart(c)` | 雨温図のSVGを組み立てる。気温軸は必ず10℃刻み、降水軸は同じ区間数で切りのいい値 |
| `climDist(a,b)` | 気候の近さ（月別気温差＋降水差×0.06）。選択肢の「気候が似た国」に使用 |
| `buildDeck(c)` | 4枚のカードを生成。`scroll-snap` の横スクロールで実装 |
| `updateWorth()` | 現在の獲得可能点を再計算して表示。`G.maxCard` と `G.revealed` から算出 |
| `answer()` | 判定・採点・制覇マップ登録・国旗リビール・情報カード |
| `buildMap()`/`paintMap()`/`buildZoomChips()` | 制覇マップ生成・塗り分け・地域ズーム |
| `SFX` | 効果音（Web Audioでその場生成） |

得点定数は `CARD_PTS = [400,300,200,120]` と `REVEAL_COST = 70`。

---

## 5. よくある改修

**内容を更新して再公開** → index.html を差し替えたあと、**必ずそのフォルダの `sw.js` の
`CACHE` の末尾を上げる**（`kuniquiz-flag-v1` → `-v2`、guess側は `kuniquiz-guess-v1`、
ランチャーは `kuniquiz-root-v1`）。変えないと iPhone が古いキャッシュを掴んだままになる。
制覇マップの記録は消えない。

**キャッシュ名の鉄則（重要）** → Cache Storage は**フォルダ単位ではなくオリジン単位**で
共有される。そのため各 `sw.js` の `activate` は、`PREFIX`（`kuniquiz-flag-` /
`kuniquiz-guess-` / `kuniquiz-root-`）で始まるキャッシュ**だけ**を削除する実装になっている。
ここを「自分以外を全部消す」に戻すと、**一方のアプリを開いた瞬間にもう一方の
オフラインキャッシュが消える**（配布時点ではそうなっていて、修正済み）。
キャッシュ名を変えるときは必ず接頭辞を維持すること。

**ランチャーの `sw.js` の `LEGACY` 配列** → 旧バージョン（ルート直下に国旗クイズ本体と
`sw.js` を置いていた頃）の残骸 `flagquiz-v1` / `guessquiz-v1` を破棄するためのもの。
旧版をホーム画面に追加済みの端末は、ここを通って自動的に新しいランチャーに切り替わる。
消さないこと。

**国を追加** → `DATA` に1件足し、`FLAGS` に384x288のWebP（data URI）を追加。
地図は `MAP.paths` にあればそのまま塗られる。無ければ `MAP.dots` に投影座標を追加。

**雨温図の数値を直す** → 該当国の `climate.t` / `climate.p` を書き換えるだけ。

---

## 6. 検証済み（回帰テストの観点）

- 選択肢に重複なし・正解が必ず1つ含まれる（400問の総当たり）
- 全153か国が出題されうる（エンドレス160問で153種類出現）
- 長い国名が2×2グリッドからはみ出さない
- 通信完全遮断でも両アプリが起動し全機能動作（外部リクエスト0件）
- Service Worker 登録 → オフラインでリロード → 正常起動（両アプリ）
- 推理モードの得点減衰：400→300→200→120、首都表示で−70
- 制覇マップの記録が2アプリ間で共有される
- 首都の緯度経度153件すべてが、その国の実際の地理的範囲の内側に収まる
- 南半球の国の雨温図で季節が反転している／熱帯の年較差が小さい

改修したらこの観点を再確認すること。

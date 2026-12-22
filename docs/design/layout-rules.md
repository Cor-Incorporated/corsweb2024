# 配置と改行の決まり（v2）

サイトと製品の画面で、文字をどこに置き、どこで行を替えるかの決まり。
全部の page・全部の製品（会社のサイト・Grift のサイト・問い合わせの chat）に当てる。

## 1. なぜ要るか

- 本文を広い箱に左揃えで流すと、画面が左に寄って見える。1 行が長すぎて読みにくい。
- 題や文が、意味の途中で切れる（例: 「…を、記録の／整理と書類づくりから。」）。
- 読み手が、1 行を 1 つの意味として読める形にする。

## 2. 基準にした実測（2026-11-17、幅 1512px の画面）

| 媒体 | 本文の列 | 文字 | 1 行の字数 | 揃え | 1 行に収まる段落 |
|---|---|---|---|---|---|
| 代表の note の記事 | 中央に 620px | 18px・行間 2.0 | 34 字 | 左揃え（題も同じ列の左端） | 101 のうち 86 |
| 代表の Qiita の記事 | 708px（左右に補助の欄） | 17px・行間 1.7 | 41 字 | 左揃え（題も同じ列の左端） | 55 のうち 42 |

どちらも、短い文を 1 文ずつ置き、列は 1 本で、題・本文・code・表が同じ左右の端に揃っている。

## 3. 決まり

### R1. 行は、意味の区切りで替える

- 本文: 文の終わり（「。」「！」「？」）で行を替える。1 文が 1 行。括弧の中の句点では、文を替えない。丸括弧の中の読点では、行を替えない（題は、長い括弧を折るため、括弧の中でも読点の後で替えてよい）。
- 1 行に収まらない長い文: 読点（「、」）の後で替える。読点の無い長い文は、文節の区切りで折る（`word-break: auto-phrase`）。
- 狭い画面（幅 640px 未満）では、本文は句点でだけ行を替える（読点では替えない。文の中は普通に折る）。題は、狭い画面でも読点で切る。
- 短い出だし（5 字以下。「まずは、」「一方で、」「AIで、」など）の後では替えない。次の塊と続ける。
- 題（h1〜h3・CTA の見出し）: 読点・句点の後でだけ替える。字数を等分する折り方（`text-wrap: balance`）に任せない。
- 題の塊が箱より長いときの文節折り（`word-break: auto-phrase` と `text-wrap: balance`）は、日本語の問い合わせ page の h1 だけに当てる。セレクタは `:lang(ja) .lb-heading-balance h1.lb-heading .lb-clause`。`lb-heading-balance` は各言語の contact page が、その page の題の塊（`Heading` の h1）を包む印。Chromium では `auto-phrase` が文節で折れるのは `balance` と組んだときだけ（2026-11-17 の実測）。h2・h3、他の page の題、英語、本文の塊（`.lb-text`）には当たらない。題の要素そのものの `text-wrap` は `wrap` のまま。
- 閉じ括弧（」』）)と脚注の印は、前の文に付ける。行の頭に置かない。
- 閉じの無い開き括弧の後ろは、文の終わりまで行を替えない（字は欠かさず、落ちない）。
- 表・code block・数式・link card・脚注の一覧には印を付けない。住所・電話番号・日付の行にも印を付けない。
- 書き手が手で改行（`<br>`）を入れた題は、その改行をそのまま使う（印を重ねない）。
- この決まりは日本語に当てる。英語などは、本文の折り返しを browser に任せ、題だけ区切り（`,` `:` `—`）で切る。

### R2. 1 行は、全角 40 字まで

- 本文の箱の幅は、全角 40 字ぶん（`40em`。18px なら 720px）まで。
- それより広い箱に、本文をそのまま流さない。
- 読み物の本文（記事・規約・方針・会社情報）の文字は 18px。狭い画面（640px 未満）は 16px のままでよい。
- 定義の並び（`dt`・`dd`）も本文と同じ大きさ（18px。狭い画面は 16px）。
- 表の中の文字の大きさは、本文と別に決めてよい（変えない）。

### R3. 列は画面の中央。揃えは、1 つの塊に 1 つ

- **読み物の page**（記事・業種別の提案・規約・方針・会社情報）: 画面の中央に 1 本の列（幅 48rem）。列の中は左揃え。題・本文・card・表・button・関連の link・出典は、全部この列の左右の端に揃える。
- **LP の節**（top・サービスの紹介・製品の紹介）: 節の外枠（rail。幅 80rem）は header と同じ。題・説明・button・表の中の文は、rail の左端に揃える（2026-12-22 に中央揃えから改めた）。説明の段落は R2 の幅まで。card の並び（grid）は rail いっぱい。
- 広い画面で右側が空く節は、右に図・表・画面の例を置く 2 列にする。文だけを広い箱に流さない（画面が左に寄って見える）。
- 1 つの塊の中で、左揃えの文と中央揃えの button を混ぜない。
- 今ある中央揃えの節は、その page を作り直すときに左揃えへ替える。新しい節は、始めから左揃えにする。

### R4. 続く 2 つの面に、同じ色を使わない

- 節の背景と、その直後の card が同じ色にならないようにする。card は、白い面と細い枠線、または背景と違う色にする。

## 4. 作り方の型

- 色・書体・文字の大きさ・余白・focus の値は `src/styles/tokens.css` にある。corsweb2024・griftai・cloudia に同じ中身で置き、値を変えるときは 3 つとも変える。
- 書体は Noto Sans JP の 1 種類。日本語・英数字・数字を同じ書体で出す。ファイルは自分のサイトから配る。
- 幅の値は 2 つだけ。`--content-width`（80rem。rail）と `--reading-width`（48rem。読み物の列）。値は 1 か所に置く。
- 文と塊の区切りは、build の時に印を付ける。文 = `span`（`display: block`）、読点までの塊 = `span`（`display: inline-block`）。折り返しは CSS だけで決まる。画面の側の script で測らない。
- 狭い画面（幅 640px 未満）では、文の中の塊を通常の折り方に戻す（`content-width.css` の media query で `.lb-sentence` の子孫の `.lb-clause`（直下に限らない）を `inline` にする）。
- 題も同じ塊の印を使う。
- link を中に持つ短い題は、`LbHeading` で包まない（読点を含まない題だけ）。
- 文（本文・見出し・法務の表記）は 1 字も変えない。変えるのは、印と class だけ。

## 5. 確かめ

- 機械（e2e。幅 1440・1920・390）:
  1. 読み物の page で、`main` の中の箱の左右の端が列と揃い、列が画面の中央に在る（2px 以内）。
  2. 題の塊（読点までの 1 つ）が、広い画面で 2 行に割れていない。
  3. 折り返さない時の文の幅が列に収まる文が、1 行に収まっている（字数では決めない。font によって字の幅が違うため）。
  4. 本文の箱の幅が `40em` を超えない。
  5. 狭い画面（幅 390）で、文の中の塊（子孫すべて）が `inline` になり、文の行の切り方が印を外して流した時と同じ（題の塊は `inline-block` のまま）。
- page 内 link の試験が見るのは、同じ page の中の `#id` だけ。別の page への `/path/#id` は見ない。
- 目: 幅 1440 と 390 の画面の写しを PR に貼り、題と文の切れ方を人が見る。
- 全 page の縦長の写し（fullPage の撮影）と印刷: スクロールで出る動き（`data-reveal`）は、一度も窓に入っていない塊を透明にしておく。印刷と PDF 書き出しは `@media print` で全部出す（`Layout.astro`）。画面の撮影は、`prefers-reduced-motion: reduce` を付けて撮る（全部出る）か、下まで人と同じ速さで回してから撮る。

## 6. この repo での実装の場所

- 幅の値: `src/styles/content-width.css`（`--content-width` と `--reading-width`）、`tailwind.config.cjs`（`max-w-content` と `max-w-reading`）
- 文と塊の印: `src/utils/line-breaks.ts`（`splitSentences` / `splitClauses` / `groupSentences` / `groupClauses`）と `src/utils/__tests__/line-breaks.test.ts`
- 読み物の page の文と題の部品: `src/components/common/LbText.astro`（`mode="sentences"` / `"clauses"`）・`src/components/common/LbHeading.astro`
- Markdown の本文の印: `src/utils/rehype-line-breaks.ts`（`astro.config.mjs` の `rehypePlugins` の最後）と `src/utils/__tests__/rehype-line-breaks.test.ts`
- 業種別の page: `src/components/industry/ProposalPage.astro`・`ProposalBlocks.astro`・`ProposalInline.astro`・`ProposalHeading.astro`・`IndustryPaths.astro`・`ProposalSources.astro`
- 行の CSS: `src/styles/content-width.css` の `.lb-sentence` / `.lb-clause` / `.lb-heading`
- 確かめ: `e2e/visual-text.spec.ts`

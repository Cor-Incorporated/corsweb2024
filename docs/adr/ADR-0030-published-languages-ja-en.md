# ADR-0030 公開する言語を日本語（ja）と英語（en）の 2 つにする

## ステータス: Accepted

ADR-0004・0018・0019・0022・0024 の「5 言語（ja / en / zh / ko / es）」の記述を置き換える。各 ADR の冒頭に、この ADR で置き換えた旨を 1 行ずつ足した。

## 背景

- サイトは日本語を正本に、英語・中国語・韓国語・スペイン語を足した 5 言語で公開していた。記事・事例・お知らせの訳は CI が作り、UI の文言は 5 つの JSON に手で書いていた。
- 言語が増えるほど、1 つの変更で直す file・試験・見る page が増える（page 45・記事 120・UI の JSON 3 つ・言語の一覧を持つ code と試験が 100 file ほど）。文言の確認と査読の量も、言語の数で増えていた。

## 決定

1. **公開する言語は ja と en の 2 つ**にする。zh・ko・es の page・記事・UI の文言・自動翻訳の対象をやめる。
2. **消した URL は、同じ内容の en の URL へ 301 で転送する**（`firebase.json`）。
   - page・記事・一覧・番号つきの一覧: `/<旧言語>/…` → `/en/…/`（末尾の `/` まで書く）。`rss.xml`・`news.xml` も同じ。
   - タグの一覧（日本語のタグ名の path）: `/en/blog/` へ。タグでの絞り込みは落ちる。
   - 旧い OG 画像: `/og/<旧言語>/<slug>.png` と `.svg` → `/og/en/<slug>.…`。
   - `index.html` で終わる URL には、言語の直下から 4 階層先まで、`index.html` を外した末尾 `/` つきの en の URL へ転送する規則を置く。
   - 旧い `/{zh,ko,es}/products` は、末尾の `/` の有無にかかわらず `/en` へ転送する。
3. **UI の文言は `src/i18n/locales/{ja,en}.json` の 2 つ**を手で揃える（ADR-0006 の原則と ADR-0019 の範囲は変えない）。
4. **自動翻訳の対象は en だけ**にする（`scripts/i18n/config.mjs` の `TARGET_LANGS` と `translate-content.yml` の `ALLOWED_CHANGE_RE` が同じ値であることを、`scripts/i18n/__tests__/workflow-link.test.mjs` が照合する）。
5. **問い合わせの守り（`src/config/contact-guards.ts`）は、廃止した言語の path と語を、廃止した言語の一覧（`RETIRED_*`）として持ち続ける**。ja・en の page に、廃止した言語の /contact/ への link や、その言語の電話の案内が入ったら、build の検査で落とす（検査を狭めない）。
6. **Worker（`workers/contact-chat`）は site の `src/config/document-request` を import している**。言語の一覧を 2 つにした変更は、Worker を手で配備した時に本番へ出る（それまで、本番の Worker は 5 言語の入口を受ける）。
   - `workers/contact-edge` も、チャットが開けないときの表示に使う言語の一覧を site から読み込む。この Worker を手で配り直すまでは、廃止した言語の表示が残ることがある。

## 影響

- 生成される page が約 800 から約 320 に、sitemap の URL が約 320 から約 130 になる。
- 廃止した言語の URL は en へ転送される。外から張られた link・SNS のカードは、en の同じ内容に着く。見出しの hash（`#…`）は、旧記事の見出しの ID が en に無ければ見出しまで飛ばない。
- 言語を再び増やす時は、この ADR を置き換える ADR を足し、`TARGET_LANGS`・`ALLOWED_CHANGE_RE`・言語の一覧・転送の規則・`RETIRED_*` を同じ変更で直す。

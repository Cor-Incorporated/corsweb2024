## Summary

資料請求の Slack 通知リレー（notice-slack-relay）を、既定 OFF で追加する PR です（#524）。`workers/contact-chat/wrangler.toml` は Slack の mode・allowlist・binding を書いていません。運用者が承認して env を設定するまで、Slack への送出はありません。メール intake、D1、Queue、公開フォームの既定挙動は変えません。運用手順は `workers/notice-slack-relay/RUNBOOK.md` です。

この PR は `.github/workflows/ci.yml` を触れるので、H5 の入場料（陰性テスト実測・台帳配線・廃止条件）を下のマーカーに書きます。実測の生出力は `docs/evidence/notice-slack-relay-h5-20261216/` にあります。

## 人間ゲート

- 本番リレーの deploy と Slack incoming webhook の用意、`SLACK_WEBHOOK_URL` / `SLACK_RELAY_SECRET` の投入: 寺田さんの承認後（`workers/notice-slack-relay/RUNBOOK.md` の「将来の本番リレー deploy」）
- contact-chat 側の有効化（mode・allowlist・binding）: 別変更で OFF から進める（`wrangler.toml` の手順コメント）

## 実行環境の通し試験（C11 / Track B B1・本番ではなく手元の隔離環境）

- [x] 実行環境を 1 本通した。これは手元の隔離環境で、本番とは別物です（本番の deploy はしない、実 D1 も実 Slack も使わない。本番 Cloudflare Workers・本番ルート・実 webhook は関与しない）。contact-chat の workerd readback 2 件は、miniflare が手元で起動する workerd ランタイムに fixture D1 を読ませたもの。notice-slack-relay のローカル統合 2 件は、service binding → /notify ゲート → stub Slack を同じ手元の workerd の中で動かしたもの（stub は検証用の偽物で、Slack 本体には届かない）。生出力: `docs/evidence/notice-slack-relay-h5-20261216/raw/contact-chat-workerd-green.txt`、`raw/relay-local-integration-green.txt`

## 未知の依存・API（C16 / Track B B4）

- [x] `miniflare@5.20261019.1-beta`（devDependencies・workerd readback 試験用）を初めて足した。実物照合: `npm run test:workerd` が 2 件 green（miniflare が手元で起動するローカルの workerd ランタイムで動いた。本番 Cloudflare Workers の実行ではない。`raw/contact-chat-workerd-green.txt`）。relay の devDependencies は既存の 5 パッケージ（vitest / typescript / wrangler / @cloudflare/workers-types / @types/node）だけで、実行時依存は 0

## 完了条件の形式（Track B B2）

- [x] **F1** 入力空間の列挙。リレーの /notify ゲート（auth・label・allowlist・退役 ID・404 ルート）と intake の provenance（D1 照合・退役 ID 拒否・1 回だけ）を `relay.test.ts`（28 件）と `document-notice-slack-intake-path.test.ts`（215 行）で列挙
- [x] **F2** 失敗モードの再現。下の H5-NEGATIVE の 3 実測（公開フラグ・既定 OFF・入場料なし）
- [x] **F3** 両側照合。`wrangler.toml` の既定 OFF（宣言側）と `document-notice-slack-config.test.ts`（強制側）のペアを、宣言側だけ壊して red を測った（H5-PAIR）

H5-guard: yes
H5-NEGATIVE: 事故入力を実ファイルへ注入して、赤を実測した（生出力は docs/evidence/notice-slack-relay-h5-20261216/raw/）。① workers/notice-slack-relay/wrangler.toml の workers_dev を false → true にすると、workers-dev-exposure.test.ts が 31 件中 1 件落ちた（notice-slack-relay:top: workers_dev = true だが、公開してよい一覧（PUBLIC）に無い。2026-10-01 の contact-chat preview 事故と同型）。戻すと 31 件 green（exit 0）。② workers/contact-chat/wrangler.toml の本番 [vars] に DOCUMENT_REQUEST_NOTICE_SLACK_MODE = "synthetic" を足すと、document-notice-slack-config.test.ts が 3 件中 1 件落ちた（AssertionError: expected 'synthetic' to be undefined）。削すと 3 件 green（exit 0）。③ 入場料を書かない現在の本文のまま scripts/h5-admission-check.sh を走らせると exit 1（negative-test-evidence ledger-wiring retirement-condition subtraction-gate）で、3 点そろえた本文では exit 0
H5-LEDGER: コード追加は不要だった。台帳経路は既存の scripts/h5-admission-check.sh の append_h5_block（H6 §0-6 の 1 行 JSONL を guard-ledger.jsonl へ追記）で、③の red の実測で {"component":"H5","event":"block","rule":"negative-test-missing"} が H5_LEDGER_PATH（清掃した一時ファイル。実台帳は触らない）へ 1 行追記された（raw/expA-h5-red.txt と raw/ledger-red.jsonl）。この PR が ci.yml に足す vitest ガードの発火は required check の赤として記録され、台帳へは書かない（本リポに aidd_ledger_append は無い）。CI ランナーの台帳は揮発なので、この 1 行の恒久記録は raw/ledger-red.jsonl が持つ
H5-RETIRE: 資料請求の Slack 通知をやめる決定（ADR）をしたとき、workers/notice-slack-relay と contact-chat の document-notice-slack* と ci.yml の notice-slack-relay step を削除する。測定可能な撤収条件: `grep -c notice-slack-relay .github/workflows/ci.yml` が 0、`src/config/__tests__/workers-dev-exposure.test.ts` の対象一覧に notice-slack-relay が無い、docs/evidence/notice-slack-relay-h5-20261216/ を削除。ガード自身の誤赤が 4 連続したら、design/ops/harness/h5-negative-test-gate.md の H5 自身の廃止条件（warn 降格 issue）に従う
H5-SUBTRACTION: N/A
H5-PAIR: workers/contact-chat/wrangler.toml と workers/notice-slack-relay/wrangler.toml の既定 OFF・非公開の宣言 ↔ document-notice-slack-config.test.ts と workers-dev-exposure.test.ts と scripts/audit-worker-headers.mjs の強制; mutation=宣言側だけ壊す（[vars] への mode 追加、workers_dev の true）と、それぞれ 1 件が赤になった（実測は docs/evidence/notice-slack-relay-h5-20261216/raw/）。強制側だけの変異（テストの削除）は、ci.yml が step を実行し続けるので red にはならない。そこは branch protection の required check の存在が担う
H5-E2E: cd workers/contact-chat && npm test（722 件）と npm run test:workerd（2 件）、cd workers/notice-slack-relay && npm test（28 件）と npm run test:local-integration（2 件）、リポのルートで npx vitest run src/config/__tests__/workers-dev-exposure.test.ts（31 件）
H5-E2E-OUT: 722 passed (722) / 2 passed (2) / 28 passed (28) / 2 passed (2) / 31 passed (31)、終了コードは全部 0。生出力は docs/evidence/notice-slack-relay-h5-20261216/raw/ の *-green.txt（2026-12-16 実測）

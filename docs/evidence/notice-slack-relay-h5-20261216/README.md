# 資料請求 Slack リレー（#524 / PR #761）の H5 入場料の実測（2026-12-16）

`be1e9156`（資料請求の Slack 通知リレーを既定 OFF で追加）が `.github/workflows/ci.yml` を触れるため、`scripts/h5-admission-check.sh` がこの PR をガード PR として、3 点セット（陰性テスト実測・H6 台帳配線・廃止条件）と subtract ゲートを要求します。verify / test / preview は green でも、入場料が欠けると h5-admission は red になります。このフォルダは、その入場料を実測で満たした記録です。ゲートを弱めたり迂回したりする変更は入れていません（`scripts/h5-admission-check.sh` と `.github/workflows/h5-admission.yml` は無変更）。

## 実測の結果（生出力は `raw/`）

| # | 事故入力（既知の悪い入力） | 実行したガード | 結果 | 生出力 |
|---|---|---|---|---|
| A | 入場料を書かない PR 本文（当時の #761 の状態） | `scripts/h5-admission-check.sh`（実 PR diff・一時台帳） | exit 1、欠落 4 項目（negative-test-evidence ledger-wiring retirement-condition subtraction-gate）、台帳へ 1 行追記 | `raw/expA-h5-red.txt`、`raw/ledger-red.jsonl` |
| M1 | relay の `wrangler.toml` の `workers_dev` を false → true（2026-10-01 の contact-chat preview 事故と同型） | `src/config/__tests__/workers-dev-exposure.test.ts` | 31 件中 1 件 red（`notice-slack-relay:top: workers_dev = true だが、公開してよい一覧（PUBLIC）に無い`）。戻すと 31 件 green | `raw/m1-workers-dev-exposure-red.txt` / `-green.txt` |
| M2 | contact-chat の本番 `[vars]` に `DOCUMENT_REQUEST_NOTICE_SLACK_MODE = "synthetic"` を足す（既定 OFF の破れ） | `workers/contact-chat` の `document-notice-slack-config.test.ts` | 3 件中 1 件 red（`AssertionError: expected 'synthetic' to be undefined`）。削すと 3 件 green | `raw/m2-config-red.txt` / `-green.txt` |
| B | 3 点そろえた本文（`pr-body-draft.md` そのもの） | 同チェック（実 PR diff・一時台帳） | exit 0（`H5-PASS`）、台帳への追記なし（green は書かない） | `raw/expB-h5-green.txt`、`raw/ledger-green.jsonl`（0 行） |

追加で green を実測したもの（コメント修正の前後で壊れていないことの確認）: contact-chat `npm test` 722 件、`npm run test:workerd` 2 件、relay `npm test` 28 件、`npm run test:local-integration` 2 件。raw は `raw/contact-chat-*.txt` と `raw/relay-*.txt`。

## H6 台帳は既存の機構で満たす（コード追加なし）

- 台帳への書き込み口は、このリポにすでにある `scripts/h5-admission-check.sh` の `append_h5_block` だけです。red（exit 1）のとき、H6 §0-6 の共通スキーマの 1 行 JSONL（`component: H5` / `event: block` / `rule: negative-test-missing`）を `guard-ledger.jsonl` へ追記します。実測 A でその 1 行が書かれたことを `raw/ledger-red.jsonl` で確認しました。green は書きません（`raw/ledger-green.jsonl` は 0 行）。
- この PR が `ci.yml` に足す vitest ガードの発火は、required check の赤として記録されます。台帳へは書きません（本リポに `aidd_ledger_append` は無く、追加もしませんでした）。CI ランナーの `$HOME` は揮発なので、CI 内の台帳行は残りません。恒久の記録は、この実測（`raw/ledger-red.jsonl`）と、PR 本文の H5-LEDGER が担います。
- だから H6 の配線は「既存機構の実測」で満たせます。新しい hook・workflow・台帳書き込みコードは足していません。

## 本文の下書き（コピーして使う）

`pr-body-draft.md` が PR #761 の本文の下書きです。実測 B で、この本文の全体をそのまま `H5_PR_BODY` に渡して exit 0 を測りました。要約や人間ゲートの文は、merge 前の状態に合わせて読み替えてください。

## 監督者の再実行手順（ネットワーク・gh・実台帳は使わない）

```bash
# 0) 準備（実台帳は触らない。H5_LEDGER_PATH で一時ファイルに向ける）
TMP="$(mktemp -d)"
git diff --name-only origin/develop...HEAD > "$TMP/diff-files.txt"

# 1) 実測 A の再現（本文を空に近い状態で red・台帳 1 行）
: > "$TMP/ledger.jsonl"
H5_PR_BODY="入場料なしの本文" \
H5_DIFF_FILES="$(cat "$TMP/diff-files.txt")" \
H5_LEDGER_PATH="$TMP/ledger.jsonl" GITHUB_EVENT_PATH="" H5_PR_NUMBER="" \
bash scripts/h5-admission-check.sh; echo "exit=$?"   # exit=1
cat "$TMP/ledger.jsonl"                               # {"component":"H5","event":"block","rule":"negative-test-missing",...}

# 2) 実測 B の再現（下書き本文で green・台帳 0 行）
: > "$TMP/ledger2.jsonl"
H5_PR_BODY="$(cat docs/evidence/notice-slack-relay-h5-20261216/pr-body-draft.md)" \
H5_DIFF_FILES="$(cat "$TMP/diff-files.txt")" \
H5_LEDGER_PATH="$TMP/ledger2.jsonl" GITHUB_EVENT_PATH="" H5_PR_NUMBER="" \
bash scripts/h5-admission-check.sh; echo "exit=$?"   # exit=0、H5-PASS

# 3) チェックスクリプト自体の単体試験（リポのルートで）
npx vitest run scripts/__tests__/h5-admission-check.test.mjs

# 4) ガードの変異試験は、手元で 1 文字変えて実行し、必ず戻す
#    M1: workers/notice-slack-relay/wrangler.toml の workers_dev を true に → npx vitest run src/config/__tests__/workers-dev-exposure.test.ts → 1 failed → 戻す
#    M2: workers/contact-chat/wrangler.toml の [vars] に DOCUMENT_REQUEST_NOTICE_SLACK_MODE = "synthetic" → (cd workers/contact-chat && npx vitest run src/__tests__/document-notice-slack-config.test.ts) → 1 failed → 戻す
```

## この実測と一緒に直した運用コメント（be1e9156 の後追い修正）

- `workers/notice-slack-relay/RUNBOOK.md`: 実受付（R15）のゲート名を `DOCUMENT_REQUEST_NOTICE_SLACK_INTAKE_MODE`（実在しない変数）から、コードの正（`documentNoticeIntakeRelayFromEnv`）に合わせて `DOCUMENT_REQUEST_NOTICE_SLACK_MODE = intake` に直した。合成（R14）は値（`synthetic`、試験は `mock`）を明記
- `workers/contact-chat/src/types.ts`: `DOCUMENT_REQUEST_NOTICE_SLACK_MODE` の契約コメントに `intake` を書き足し（旧コメントは `mock / synthetic` 以外は呼ばないとしていて、`intake` を設定すると実受付が動くことが読めなかった）
- `workers/contact-chat/src/document-notice-slack.ts`: モジュール先頭のコメントから、実在しない `notice-slack-relay/src/driver` の参照を消し、intake の有効条件を書いた

## 測定の条件

- 測定日時: 2026-12-16（JST 午後）。worktree: `.worktrees/cursor/notice-524-release-scope`（HEAD = be1e9156 + この修正）
- H5 チェックは `H5_DIFF_FILES` に実 PR の差分（47 ファイル、`raw/diff-files.txt`）を渡して走らせた（fetch も gh も使わない。CI と同じ判定経路）
- 実台帳（`~/.claude/hooks/ledger/guard-ledger.jsonl`）には 1 行も書いていない（すべて `H5_LEDGER_PATH` の一時ファイル）
- 実 Slack・実 D1・実 deploy・secret は使っていない。mutation 試験のファイルは測定のたびに戻し、`git status` で clean を確認した

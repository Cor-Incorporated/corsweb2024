# 資料請求 Slack 通知リレー

`workers/notice-slack-relay` の説明です。メール intake、D1、Queue、公開フォームの既定挙動は変えません。実 Slack 投稿・secret 投入・本番 deploy は運用者承認のあとだけです。

## 役割（本番 Worker）

- Wire は `receiptId` と `label` の 2 キーだけ（PII なし）。`label` は資料種別（`company-deck`）または合成用 `document-notice-synthetic`。
- 合成は env の allowlist 1 件と一致する `receiptId` のみ。実受付（intake）は allowlist なしで `company-deck` を受理。
- **`COR-20261214-ABCDEF12` は退役**（allowlist にも body にも入れない）。
- 試験用架空例（git のみ）: `COR-20261220-5100E9A1`。
- 認証: `authorization: Bearer <SLACK_RELAY_SECRET>`（Bitwarden → `wrangler secret put`。git に書かない）。
- 名前 `cor-notice-slack-relay`。`routes = []`、`workers_dev = false`、`preview_urls = false`。
- Slack 外向き POST は `AbortSignal.timeout(10_000)`、`redirect: manual`。
- 成功応答: `{ "ok": true, "ts": "<string|empty>", "receiptId": "<受理した receiptId>" }`。

## 既定 OFF（contact-chat）

- 本番 `workers/contact-chat/wrangler.toml` に Slack モード・allowlist・`[[services]]` は **未設定**。
- **Queue / メール / 公開フォームから Slack は既定で呼ばない**。
- 実受付（R15）: 資料請求保存後、`waitUntil` で `attemptDocumentNoticeIntakeSlack`（D1 クレーム＋ binding 1 回 POST）。`DOCUMENT_REQUEST_NOTICE_SLACK_MODE = intake` と binding・secret がそろったときだけ（allowlist は使わない）。
- 合成（R14）: `attemptDocumentNoticeSyntheticSlack`。`DOCUMENT_REQUEST_NOTICE_SLACK_MODE`（運用は `synthetic`、試験は `mock`）と allowlist・binding がそろったときだけ。HTTP 入口は無い。

## ローカル検証

```bash
cd workers/notice-slack-relay
npm ci --ignore-scripts
npm test
npm run test:local-integration
npm run typecheck
cd ../contact-chat
npm ci --ignore-scripts
npm test
npm run test:workerd
```

実 Slack・Resend・ネットワークは不要。`test-kit` の `stubSlack` と contact-chat の workerd readback（fixture のみ）を使う。

## 将来の本番リレー deploy（運用者・概要のみ）

1. Slack 側で incoming webhook（非公開チャンネル）を用意する。
2. `cor-notice-slack-relay` を deploy（secret: `SLACK_WEBHOOK_URL`、`SLACK_RELAY_SECRET`。合成を使うときは `SLACK_SYNTHETIC_ALLOWLIST_RECEIPT`）。
3. contact-chat への binding 配線と env は **別変更で** OFF から進める。

ロールバックは `wrangler versions rollback` と Slack env の除去。メール経路は触らない。
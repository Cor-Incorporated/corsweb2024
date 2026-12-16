-- 合成 Slack 通知の 1 回送信用クレーム（allowlist receipt のみ。#524 R14）。
CREATE TABLE IF NOT EXISTS document_notice_slack_synthetic_claim (
  receipt_id TEXT PRIMARY KEY,
  state TEXT NOT NULL CHECK (state IN ('in_flight', 'delivered', 'ambiguous_hold')),
  updated_at INTEGER NOT NULL
);
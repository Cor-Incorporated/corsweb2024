-- 資料請求の Slack 通知の控え。送り役（cor-notice-slack-relay）が 15 分ごとの再送と毎朝の点検で読み書きする。
-- 会社名・氏名・メールアドレスは入れない。meta_json は、資料・言語・立場・目的・来たページ・受付の時刻だけ。
-- griftai.org の D1 にも同じ列の表を置く。本番への適用は別承認。
CREATE TABLE IF NOT EXISTS document_notice (
  receipt_id TEXT PRIMARY KEY,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'sent', 'emailed', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at INTEGER NOT NULL,
  sent_at INTEGER,
  last_error TEXT NOT NULL DEFAULT '',
  meta_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_document_notice_due
  ON document_notice (state, next_attempt_at);

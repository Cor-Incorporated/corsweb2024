-- 資料を請求した方への自動返信（7 日間使えるリンク）の控え。メールアドレスは入れない。
-- address_hmac は「同じ宛先へ、同じ資料は 24 時間に 1 通」を守るための鍵つきの値で、元のアドレスには戻せない。
-- griftai.org の D1 にも同じ表を置く。送り役（cor-notice-slack-relay）は毎朝の点検で読む。
CREATE TABLE IF NOT EXISTS document_applicant_mail (
  receipt_id TEXT PRIMARY KEY,
  document_slug TEXT NOT NULL,
  address_hmac TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'sent', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at INTEGER NOT NULL,
  sent_at INTEGER,
  last_error TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_document_applicant_mail_address
  ON document_applicant_mail (address_hmac, created_at);
CREATE INDEX IF NOT EXISTS idx_document_applicant_mail_due
  ON document_applicant_mail (state, next_attempt_at);

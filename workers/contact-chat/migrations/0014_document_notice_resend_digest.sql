-- 資料請求の社内通知を Resend に送るときの本文フィンガープリント（#524）。
-- 鍵そのものは submission_id から決める（PII を含めない）。列が無い DB でも送信用コードは止めない。
ALTER TABLE notification_outbox ADD COLUMN resend_payload_digest TEXT NOT NULL DEFAULT '';
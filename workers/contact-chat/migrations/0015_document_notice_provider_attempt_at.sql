-- 資料請求社内通知の Resend 送信窗開始（unix 秒）。送信の直前に原子的に刻む（#524）。
ALTER TABLE notification_outbox ADD COLUMN resend_provider_attempt_at INTEGER NOT NULL DEFAULT 0;
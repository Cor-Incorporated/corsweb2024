-- 資料のダウンロードの記録（期限つきのリンク）。最初に取得した時刻と、取得した回数だけを持つ。
ALTER TABLE submission_intake ADD COLUMN downloaded_at INTEGER;
ALTER TABLE submission_intake ADD COLUMN download_count INTEGER NOT NULL DEFAULT 0;

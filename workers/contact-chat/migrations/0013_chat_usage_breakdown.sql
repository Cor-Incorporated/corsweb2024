ALTER TABLE chat_daily_usage ADD COLUMN max_tokens_hits INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chat_daily_usage ADD COLUMN prompt_tokens INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chat_daily_usage ADD COLUMN candidates_tokens INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chat_daily_usage ADD COLUMN thoughts_tokens INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chat_daily_usage ADD COLUMN max_candidates_tokens INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chat_daily_usage ADD COLUMN max_thoughts_tokens INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chat_daily_usage ADD COLUMN usage_reported_calls INTEGER NOT NULL DEFAULT 0;
ALTER TABLE chat_daily_usage ADD COLUMN thoughts_reported_calls INTEGER NOT NULL DEFAULT 0;

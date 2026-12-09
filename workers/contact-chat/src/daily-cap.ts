// 1 日（JST の日付）に model を呼ぶ回数の上限。数は D1 の chat_daily_usage（migration 0006）に置く。
// model を呼ぶ前に、その日の数を 1 文で 1 つ足し、上限に達していれば足さずに止める。
// 数は model を呼んだ回数だけを表す（止めた要求は数えない）。

/** 設定の値（`CHAT_DAILY_MODEL_CALL_LIMIT`）が無い・読めないときの上限。決めるのは配備の時の設定の値。 */
export const DEFAULT_CHAT_DAILY_MODEL_CALL_LIMIT = 300;

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 0 以上の整数の文字列だけを上限として受ける。ほかは既定の値。0 はその日は呼ばない。 */
export function chatDailyModelCallLimit(raw: string | undefined): number {
  const text = (raw ?? '').trim();
  if (!/^\d+$/.test(text)) return DEFAULT_CHAT_DAILY_MODEL_CALL_LIMIT;
  const value = Number(text);
  return Number.isSafeInteger(value) ? value : DEFAULT_CHAT_DAILY_MODEL_CALL_LIMIT;
}

/** JST の日付（YYYY-MM-DD）。 */
export function jstDay(nowMs: number): string {
  return new Date(nowMs + JST_OFFSET_MS).toISOString().slice(0, 10);
}

export type DailyModelCallDecision = 'reserved' | 'limited';

const RESERVE_SQL = `INSERT INTO chat_daily_usage (day, model_calls, updated_at) VALUES (?1, 1, ?3)
  ON CONFLICT(day) DO UPDATE SET model_calls = chat_daily_usage.model_calls + 1, updated_at = excluded.updated_at
  WHERE chat_daily_usage.model_calls < ?2`;

/**
 * その日の数を 1 つ足せたら 'reserved'（model を 1 回呼んでよい）。上限に達していたら足さずに 'limited'。
 * 足すのと比べるのを 1 文で行うので、同時の要求でも上限を越えない。足せたかは、書いた行の数（meta.changes）で
 * 読む（storage.ts の取り込みの判定と同じ読み方）。D1 の誤りはそのまま投げる（呼ぶ側が止める）。
 */
export async function reserveDailyModelCall(
  db: D1Database,
  limit: number,
  nowMs: number,
): Promise<DailyModelCallDecision> {
  if (limit <= 0) return 'limited';
  const result = await db
    .prepare(RESERVE_SQL)
    .bind(jstDay(nowMs), limit, Math.floor(nowMs / 1000))
    .run();
  return Number(result.meta?.changes ?? 0) > 0 ? 'reserved' : 'limited';
}

export interface ModelUsage {
  maxTokensHit: boolean;
  promptTokens?: number;
  candidatesTokens?: number;
  thoughtsTokens?: number;
}

const RECORD_USAGE_SQL = `UPDATE chat_daily_usage SET
  max_tokens_hits = max_tokens_hits + ?2,
  prompt_tokens = COALESCE(prompt_tokens + ?3, prompt_tokens),
  candidates_tokens = COALESCE(candidates_tokens + ?4, candidates_tokens),
  thoughts_tokens = COALESCE(thoughts_tokens + ?5, thoughts_tokens),
  max_candidates_tokens = MAX(max_candidates_tokens, COALESCE(?4, max_candidates_tokens)),
  max_thoughts_tokens = MAX(max_thoughts_tokens, COALESCE(?5, max_thoughts_tokens)),
  prompt_reported_calls = prompt_reported_calls + (?3 IS NOT NULL),
  usage_reported_calls = usage_reported_calls + (?4 IS NOT NULL),
  thoughts_reported_calls = thoughts_reported_calls + (?5 IS NOT NULL)
  WHERE day = ?1`;

// 欄が読めなければ NULL を渡し、その欄の合計と最大は変えない。読めた 0 は報告ありに数える。
// prompt_reported_calls は入力、usage_reported_calls は候補、thoughts_reported_calls は思考の欄が読めた回数。
export async function recordModelUsage(db: D1Database, day: string, usage: ModelUsage): Promise<void> {
  await db.prepare(RECORD_USAGE_SQL).bind(
    day,
    usage.maxTokensHit ? 1 : 0,
    usage.promptTokens ?? null,
    usage.candidatesTokens ?? null,
    usage.thoughtsTokens ?? null,
  ).run();
}

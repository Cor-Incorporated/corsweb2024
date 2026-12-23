import { logContactFailure } from './log';
import type { Env } from './types';

// --- IP単位の簡易レート制限（isolate内メモリ・ベストエフォート） ---
// yomimono のログイン失敗レート制限と同方針。確実な対策は Cloudflare WAF のレート制限ルール。
// 用途別に窓を分ける（chat は会話のため緩め、submit は厳しめ）。
interface Bucket {
  n: number;
  resetAt: number;
}
const buckets = new Map<string, Bucket>();

export interface RateLimitConfig {
  windowMs: number;
  max: number;
}

export const CHAT_LIMIT: RateLimitConfig = { windowMs: 60 * 1000, max: 20 }; // 1分20回
export const SUBMIT_LIMIT: RateLimitConfig = { windowMs: 10 * 60 * 1000, max: 5 }; // 10分5回

// この Worker は Grift へ HTTP で呼ばない。0 は「無制限」ではなく、許可する呼び出し回数。
// ハンドオフの定数（AUTO_HANDOFF_INTENTS）を残していても、ここから先の呼び出しは増やさない。
export const GRIFT_HTTP_CALL_CAP = 0;

export interface RateLimitDecision {
  limited: boolean;
  retryAfterSeconds: number;
}

// limited が true のとき、retryAfterSeconds は残りの窓（秒、切り上げ、最短 1）。429 の Retry-After に使う。
export function consumeRateLimit(key: string, cfg: RateLimitConfig, now: number = Date.now()): RateLimitDecision {
  if (buckets.size > 10000) buckets.clear(); // 暴走防止（best-effort）
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { n: 1, resetAt: now + cfg.windowMs });
    return { limited: false, retryAfterSeconds: 0 };
  }
  b.n += 1;
  if (b.n > cfg.max) {
    return {
      limited: true,
      retryAfterSeconds: Math.max(1, Math.ceil((b.resetAt - now) / 1000)),
    };
  }
  return { limited: false, retryAfterSeconds: 0 };
}

// true を返したらレート制限超過（429を返すべき）。
export function isRateLimited(key: string, cfg: RateLimitConfig, now: number = Date.now()): boolean {
  return consumeRateLimit(key, cfg, now).limited;
}

// テスト用にバケットを初期化。
export function resetRateLimits(): void {
  buckets.clear();
}

export function clientIp(req: Request): string {
  return req.headers.get('CF-Connecting-IP') || 'unknown';
}

// --- 定数時間比較（タイミング攻撃対策。yomimono session.ts と同実装） ---
export function ctEq(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// --- Cloudflare Turnstile 検証（reCAPTCHA 代替） ---
// TURNSTILE_SECRET が無ければ検証をスキップする（turnstile のみ fail open）。入れると、トークンの無い送信は 400 になる。
// 画面（Cloudia）がトークンを送る版を本番に出してから、秘密情報を入れる（ADR-0025）。
const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** 画面のウィジェットに付ける action。別の入口で取ったトークンを流用させない。 */
export const TURNSTILE_ACTION_SUBMIT = 'contact-submit';
export const TURNSTILE_ACTION_DOCUMENT = 'document-request';
/** 検証サービスが答えないときに、受付を待たせ続けない。 */
const SITEVERIFY_TIMEOUT_MS = 5_000;

export type TurnstileErrorCode = 'turnstile_required' | 'turnstile_failed' | 'turnstile_unavailable';
export type TurnstileResult =
  | { ok: true; skipped: boolean }
  | { ok: false; status: number; code: TurnstileErrorCode; error: string };

export interface TurnstileOptions {
  /** 指定すると、検証の応答の action も照らす。 */
  action?: string;
}

export async function verifyTurnstile(
  env: Env,
  token: unknown,
  ip: string,
  options: TurnstileOptions = {},
): Promise<TurnstileResult> {
  const secret = env.TURNSTILE_SECRET;
  if (!secret) return { ok: true, skipped: true };
  if (typeof token !== 'string' || !token) {
    return { ok: false, status: 400, code: 'turnstile_required', error: 'Turnstile トークンが必要です' };
  }
  // 過大トークンを早期拒否（外部呼び出し前のガード）。
  if (token.length > 4096) {
    return { ok: false, status: 400, code: 'turnstile_failed', error: 'Turnstile トークンが不正です' };
  }
  const form = new URLSearchParams();
  form.set('secret', secret);
  form.set('response', token);
  if (ip && ip !== 'unknown') form.set('remoteip', ip);

  let data: { success?: boolean; action?: string; hostname?: string } = {};
  try {
    const res = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: AbortSignal.timeout(SITEVERIFY_TIMEOUT_MS),
    });
    data = (await res.json()) as typeof data;
  } catch {
    // 検証サービスに到達できない場合は fail closed（安全側）。
    logContactFailure('turnstile_unavailable');
    return { ok: false, status: 503, code: 'turnstile_unavailable', error: 'Turnstile 検証に失敗しました。時間をおいて再試行してください' };
  }
  const actionMatches = !options.action || data.action === options.action;
  const hostMatches = data.hostname === undefined || ALLOWED_HOSTS.has(data.hostname);
  if (data.success !== true || !actionMatches || !hostMatches) {
    logContactFailure('turnstile_rejected');
    return { ok: false, status: 403, code: 'turnstile_failed', error: 'Turnstile 検証に失敗しました' };
  }
  return { ok: true, skipped: false };
}

// --- 同一オリジンチェック（CORSを開けず、cor-jp.com 上のウィジェットのみ許可） ---
// Fetch 標準では、ブラウザは GET / HEAD 以外に必ず Origin を付ける。
// 状態を変えるリクエストで Origin が無いものは curl などの非ブラウザなので拒否する（#362）。
// GET / HEAD は同一オリジンでも Origin を付けないことがある（死活確認など）。
const ALLOWED_HOSTS = new Set(['cor-jp.com', 'www.cor-jp.com']);
const METHODS_WITHOUT_ORIGIN = new Set(['GET', 'HEAD']);

export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get('Origin')?.trim() ?? '';
  if (!origin) return METHODS_WITHOUT_ORIGIN.has((req.method ?? '').toUpperCase());
  try {
    const host = new URL(origin).hostname;
    return ALLOWED_HOSTS.has(host);
  } catch {
    return false;
  }
}

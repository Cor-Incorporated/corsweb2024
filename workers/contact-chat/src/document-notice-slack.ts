/**
 * 資料請求の Slack 通知（notice-slack-relay）向けの service binding クライアント。
 * 既定は送出なし（env 未設定）。実受付（intake）は `DOCUMENT_REQUEST_NOTICE_SLACK_MODE = intake`
 * で binding・secret がそろったときだけ（allowlist を使わない）。合成（synthetic・運用者承認後の
 * allowlist 1 件、試験は mock）は binding・secret・allowlist がそろったときだけ動く。
 * 実受付は、先に控え（document_notice）を D1 に残してから 1 回送る。届かなければ送り役の定期実行が送り直す。
 * Queue とメールは触らない。合成の送出は試験と将来の運用手動だけが `index` の export で呼ぶ。
 */

import { logContactFailure } from './log';
import { postDocumentNoticeSyntheticOnceD1 } from './document-notice-slack-claim-d1';
import type { SyntheticPostOnceOutcome } from './document-notice-slack-claim';
import type { DocumentNoticeSlackRelayBinding, Env } from './types';

export type DocumentNoticeSyntheticSlackAttemptOutcome =
  | SyntheticPostOnceOutcome
  | 'disabled'
  | 'storage_unavailable';

/** notice-slack-relay の SYNTHETIC_LABEL と契約テストで一致。 */
export const DOCUMENT_NOTICE_SYNTHETIC_LABEL = 'document-notice-synthetic' as const;

/** preview で一度使った合成番号。再送しない（R9）。 */
export const RETIRED_SYNTHETIC_RECEIPT_ID = 'COR-20261214-ABCDEF12' as const;

export const COR_RECEIPT_ID_PATTERN = /^COR-\d{8}-[0-9A-F]{8}$/;

/** binding.fetch の宛先。公開 URL や workers.dev は使わない。 */
export const DOCUMENT_NOTICE_SLACK_RELAY_URL = 'https://cor-notice-slack-relay.internal/notify';

/** 呼び出し側の上限（リレー内 Slack タイムアウトと同値）。キュー経路では使わない。 */
export const DOCUMENT_NOTICE_SYNTHETIC_CALLER_TIMEOUT_MS = 10_000;

/** 実受付の上限。送り役が Slack の 10 秒の打ち切りを返すのを待てる長さで、waitUntil の 30 秒に収まる。 */
export const DOCUMENT_NOTICE_INTAKE_CALLER_TIMEOUT_MS = 15_000;

export type DocumentNoticeSlackRelayConfig = {
  url: typeof DOCUMENT_NOTICE_SLACK_RELAY_URL;
  secret: string;
  allowlistReceipt: string;
  fetchImpl: typeof fetch;
};

export type DocumentNoticeIntakeRelayConfig = {
  url: typeof DOCUMENT_NOTICE_SLACK_RELAY_URL;
  secret: string;
  fetchImpl: typeof fetch;
};

/** 送り役の INTAKE_LABEL と契約の試験で揃える。 */
export const DOCUMENT_NOTICE_INTAKE_LABEL = 'document-request' as const;

/** 1 回目に届かなかったとき、送り役の定期実行が送り直すまでの秒。送り役の RETRY_DELAYS_SECONDS[0] と試験で揃える。 */
export const DOCUMENT_NOTICE_FIRST_RETRY_SECONDS = 15 * 60;

/** Slack へ出す項目。氏名とメールアドレスは型に無い。 */
export interface DocumentIntakeNotice {
  receiptId: string;
  document: string;
  locale: 'ja' | 'en';
  company: string;
  entryPath: string;
  /** 受付の時刻（unix 秒）。 */
  requestedAt: number;
}

export type DocumentNoticeIntakeOutcome = 'disabled' | 'delivered' | 'failed';

const SECRET_MIN_LENGTH = 32;
const SECRET_MAX_LENGTH = 512;
const PRINTABLE_ASCII = /^[\x21-\x7E]+$/;

function isRelayBinding(value: unknown): value is DocumentNoticeSlackRelayBinding {
  return (
    value !== null &&
    typeof value === 'object' &&
    typeof (value as DocumentNoticeSlackRelayBinding).fetch === 'function'
  );
}

function isCallerSecret(value: string | undefined): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.length < SECRET_MIN_LENGTH || trimmed.length > SECRET_MAX_LENGTH) return false;
  if (!PRINTABLE_ASCII.test(trimmed)) return false;
  const classes = new Set<string>();
  for (const char of trimmed) {
    if (char >= 'a' && char <= 'z') classes.add('lower');
    else if (char >= 'A' && char <= 'Z') classes.add('upper');
    else if (char >= '0' && char <= '9') classes.add('digit');
    else classes.add('other');
  }
  return classes.size >= 3;
}

/** 運用者が alone 設定する allowlist。未設定・退役 ID・形違いは null。 */
export function parseNoticeSlackAllowlistReceipt(raw: string | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!COR_RECEIPT_ID_PATTERN.test(trimmed)) return null;
  if (trimmed === RETIRED_SYNTHETIC_RECEIPT_ID) return null;
  return trimmed;
}

/**
 * env から合成 Slack リレー設定を解決する。mock / synthetic 以外、または allowlist 未設定は null。
 *
 * - binding + secret + allowlist: 固定 internal URL と binding.fetch のみ（global fetch 禁止）
 * - binding + DOCUMENT_REQUEST_NOTICE_SLACK_URL: mismatch で null
 */
export function documentNoticeSlackRelayFromEnv(
  env: Pick<
    Env,
    | 'DOCUMENT_REQUEST_NOTICE_SLACK_MODE'
    | 'DOCUMENT_REQUEST_NOTICE_SLACK_ALLOWLIST_RECEIPT'
    | 'DOCUMENT_REQUEST_NOTICE_SLACK_RELAY'
    | 'DOCUMENT_REQUEST_NOTICE_SLACK_RELAY_SECRET'
    | 'DOCUMENT_REQUEST_NOTICE_SLACK_URL'
  >,
): DocumentNoticeSlackRelayConfig | null {
  const mode = env.DOCUMENT_REQUEST_NOTICE_SLACK_MODE?.trim();
  if (mode !== 'mock' && mode !== 'synthetic') return null;
  const allowlistReceipt = parseNoticeSlackAllowlistReceipt(env.DOCUMENT_REQUEST_NOTICE_SLACK_ALLOWLIST_RECEIPT);
  if (allowlistReceipt === null) return null;
  const publicUrl = env.DOCUMENT_REQUEST_NOTICE_SLACK_URL?.trim();
  const secretRaw = env.DOCUMENT_REQUEST_NOTICE_SLACK_RELAY_SECRET?.trim();
  const relay = env.DOCUMENT_REQUEST_NOTICE_SLACK_RELAY;
  if (!isRelayBinding(relay)) return null;
  if (publicUrl) return null;
  if (!isCallerSecret(secretRaw)) return null;
  return {
    url: DOCUMENT_NOTICE_SLACK_RELAY_URL,
    secret: secretRaw,
    allowlistReceipt,
    fetchImpl: (input, init) => relay.fetch(input, init),
  };
}

export function documentNoticeSlackRelayReady(
  env: Pick<
    Env,
    | 'DOCUMENT_REQUEST_NOTICE_SLACK_MODE'
    | 'DOCUMENT_REQUEST_NOTICE_SLACK_ALLOWLIST_RECEIPT'
    | 'DOCUMENT_REQUEST_NOTICE_SLACK_RELAY'
    | 'DOCUMENT_REQUEST_NOTICE_SLACK_RELAY_SECRET'
    | 'DOCUMENT_REQUEST_NOTICE_SLACK_URL'
  >,
): boolean {
  return documentNoticeSlackRelayFromEnv(env) !== null;
}

/**
 * 実受付（intake）向け。`DOCUMENT_REQUEST_NOTICE_SLACK_MODE = intake` かつ binding・secret がそろったときだけ動く。
 * allowlist receipt は使わない（固定合成番号の送出は R15 で禁止）。
 */
export function documentNoticeIntakeRelayFromEnv(
  env: Pick<
    Env,
    | 'DOCUMENT_REQUEST_NOTICE_SLACK_MODE'
    | 'DOCUMENT_REQUEST_NOTICE_SLACK_RELAY'
    | 'DOCUMENT_REQUEST_NOTICE_SLACK_RELAY_SECRET'
    | 'DOCUMENT_REQUEST_NOTICE_SLACK_URL'
  >,
): DocumentNoticeIntakeRelayConfig | null {
  const mode = env.DOCUMENT_REQUEST_NOTICE_SLACK_MODE?.trim();
  if (mode !== 'intake') return null;
  const publicUrl = env.DOCUMENT_REQUEST_NOTICE_SLACK_URL?.trim();
  const secretRaw = env.DOCUMENT_REQUEST_NOTICE_SLACK_RELAY_SECRET?.trim();
  const relay = env.DOCUMENT_REQUEST_NOTICE_SLACK_RELAY;
  if (!isRelayBinding(relay)) return null;
  if (publicUrl) return null;
  if (!isCallerSecret(secretRaw)) return null;
  return {
    url: DOCUMENT_NOTICE_SLACK_RELAY_URL,
    secret: secretRaw,
    fetchImpl: (input, init) => relay.fetch(input, init),
  };
}

function buildSyntheticWireBody(allowlistReceipt: string): string {
  return JSON.stringify({
    receiptId: allowlistReceipt,
    label: DOCUMENT_NOTICE_SYNTHETIC_LABEL,
  });
}

/** 立場と目的は、フォームに欄ができるまで ''。送り役は '' を「行を出さない」と読む。 */
function noticeMeta(notice: DocumentIntakeNotice) {
  return {
    document: notice.document,
    locale: notice.locale,
    role: '',
    purpose: '',
    entryPath: notice.entryPath,
    requestedAt: notice.requestedAt,
  };
}

/** binding 経由で合成通知を 1 回送る。global fetch は使わない。失敗時フォールバックなし。 */
export async function postDocumentNoticeSynthetic(
  config: DocumentNoticeSlackRelayConfig,
  receiptId: string,
): Promise<'delivered' | 'failed' | 'skipped'> {
  if (receiptId !== config.allowlistReceipt) return 'skipped';
  let response: Response;
  try {
    response = await config.fetchImpl(config.url, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${config.secret}`,
        'content-type': 'application/json',
      },
      body: buildSyntheticWireBody(config.allowlistReceipt),
      signal: AbortSignal.timeout(DOCUMENT_NOTICE_SYNTHETIC_CALLER_TIMEOUT_MS),
    });
  } catch {
    return 'failed';
  }
  if (!response.ok) return 'failed';
  const mediaType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() ?? '';
  if (mediaType !== 'application/json') return 'failed';
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return 'failed';
  }
  if (typeof payload !== 'object' || payload === null) return 'failed';
  const ack = payload as { ok?: unknown; ts?: unknown; receiptId?: unknown };
  if (ack.ok !== true) return 'failed';
  if (typeof ack.receiptId !== 'string' || ack.receiptId !== config.allowlistReceipt) return 'failed';
  if (ack.ts !== undefined && typeof ack.ts !== 'string') return 'failed';
  return 'delivered';
}

type IntakePostResult = { ok: true } | { ok: false; error: string; retryAfterSeconds: number };

/** 送り役が返す失敗の種類。D1 には、この一覧の語だけを残す。 */
const RELAY_ERRORS: readonly string[] = [
  'slack_delivery_failed',
  'slack_rate_limited',
  'slack_timeout',
  'slack_redirect',
  'relay_unavailable',
  'invalid_request',
  'unauthorized',
];

/** 実受付の通知を binding 経由で 1 回送る。global fetch は使わない。 */
export async function postDocumentNoticeIntake(
  config: DocumentNoticeIntakeRelayConfig,
  notice: DocumentIntakeNotice,
): Promise<IntakePostResult> {
  const failed = (error: string, retryAfterSeconds = 0): IntakePostResult => ({ ok: false, error, retryAfterSeconds });
  try {
    const response = await config.fetchImpl(config.url, {
      method: 'POST',
      headers: { authorization: `Bearer ${config.secret}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        receiptId: notice.receiptId,
        label: DOCUMENT_NOTICE_INTAKE_LABEL,
        site: 'cor-jp.com',
        company: notice.company,
        ...noticeMeta(notice),
      }),
      signal: AbortSignal.timeout(DOCUMENT_NOTICE_INTAKE_CALLER_TIMEOUT_MS),
    });
    const ack = (await response.json()) as { ok?: unknown; receiptId?: unknown; error?: unknown; retryAfterSeconds?: unknown };
    if (response.ok && ack.ok === true && ack.receiptId === notice.receiptId) return { ok: true };
    const error = typeof ack.error === 'string' && RELAY_ERRORS.includes(ack.error) ? ack.error : 'relay_failed';
    const wait = typeof ack.retryAfterSeconds === 'number' && ack.retryAfterSeconds > 0 ? ack.retryAfterSeconds : 0;
    return failed(error, wait);
  } catch {
    return failed('relay_unreachable');
  }
}

/** 送る前に控えを残す。ここで落ちても受付は止めない（控えが無いことは毎朝の点検が見つける）。 */
async function recordIntakeNotice(env: Env, notice: DocumentIntakeNotice): Promise<void> {
  try {
    await env.DB?.prepare(`
      INSERT INTO document_notice (receipt_id, next_attempt_at, meta_json, created_at)
      VALUES (?, ?, ?, ?) ON CONFLICT (receipt_id) DO NOTHING
    `).bind(
      notice.receiptId,
      notice.requestedAt + DOCUMENT_NOTICE_FIRST_RETRY_SECONDS,
      JSON.stringify(noticeMeta(notice)),
      notice.requestedAt,
    ).run();
  } catch {
    logContactFailure('document_notice_slack_record_failed');
  }
}

async function sendIntakeNotice(
  env: Env,
  config: DocumentNoticeIntakeRelayConfig,
  notice: DocumentIntakeNotice,
): Promise<DocumentNoticeIntakeOutcome> {
  const result = await postDocumentNoticeIntake(config, notice);
  const now = Math.floor(Date.now() / 1000);
  // 控えの更新に失敗すると pending のまま残り、もう 1 通届く。届かないより、二重に届くほうを選ぶ。
  try {
    if (result.ok) {
      await env.DB?.prepare("UPDATE document_notice SET state='sent', sent_at=? WHERE receipt_id=? AND state='pending'")
        .bind(now, notice.receiptId).run();
    } else {
      await env.DB?.prepare(
        "UPDATE document_notice SET attempts=attempts+1, next_attempt_at=?, last_error=? WHERE receipt_id=? AND state='pending'",
      ).bind(
        now + Math.max(DOCUMENT_NOTICE_FIRST_RETRY_SECONDS, result.retryAfterSeconds),
        result.error,
        notice.receiptId,
      ).run();
    }
  } catch {
    logContactFailure('document_notice_slack_record_failed');
  }
  if (result.ok) return 'delivered';
  logContactFailure('document_notice_slack_intake_failed');
  return 'failed';
}

/**
 * 資料請求が D1 に新しく保存された直後だけ呼ぶ（既定 OFF）。控えは待ってから、送るのは応答のあとに行う。
 * 応答・メール・Queue には影響しない。isolate が止まって送れなくても、控えが pending で残り、送り役が送り直す。
 */
export async function notifyDocumentIntakeSlack(
  ctx: Pick<ExecutionContext, 'waitUntil'> | undefined,
  env: Env,
  notice: DocumentIntakeNotice,
): Promise<void> {
  const config = documentNoticeIntakeRelayFromEnv(env);
  if (!config) return;
  await recordIntakeNotice(env, notice);
  const background = sendIntakeNotice(env, config, notice);
  if (ctx) ctx.waitUntil(background);
  else await background;
}

/** 保存期間（受付と同じ 90 日）を過ぎた控えを消す。表が無い環境では何もしない。 */
export async function purgeExpiredDocumentNotices(env: Env, olderThanSeconds: number): Promise<void> {
  try {
    await env.DB?.prepare('DELETE FROM document_notice WHERE created_at < ?')
      .bind(Math.floor(Date.now() / 1000) - olderThanSeconds).run();
  } catch (error) {
    // migration 0017 の適用前は表が無い。消すものも無いので、15 分ごとに記録を残さない。
    if (!(error instanceof Error) || !/no such table/i.test(error.message)) throw error;
  }
}

/**
 * 合成 Slack の本番経路（既定 OFF）。HTTP・Queue・メール側車からは呼ばない。
 * 試験と将来の運用手動だけが `index` の export 経由で呼ぶ。
 */
export async function attemptDocumentNoticeSyntheticSlack(
  env: Env,
  receiptId: string,
): Promise<DocumentNoticeSyntheticSlackAttemptOutcome> {
  const config = documentNoticeSlackRelayFromEnv(env);
  if (!config) return 'disabled';
  if (!env.DB) return 'storage_unavailable';
  const outcome = await postDocumentNoticeSyntheticOnceD1(env, config, receiptId);
  if (outcome === 'storage_unavailable') return 'storage_unavailable';
  if (outcome === 'failed') {
    logContactFailure('document_notice_slack_synthetic_failed');
  }
  return outcome;
}

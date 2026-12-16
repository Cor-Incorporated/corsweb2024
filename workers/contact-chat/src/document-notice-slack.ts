/**
 * 資料請求の Slack 通知（notice-slack-relay）向けの service binding クライアント。
 * 既定は送出なし（env 未設定）。実受付（intake）は `DOCUMENT_REQUEST_NOTICE_SLACK_MODE = intake`
 * で binding・secret がそろったときだけ（allowlist を使わない）。合成（synthetic・運用者承認後の
 * allowlist 1 件、試験は mock）は binding・secret・allowlist がそろったときだけ動く。
 * Queue / メール / D1 は触らない。合成の送出は試験と将来の運用手動だけが `index` の export で呼ぶ。
 */

import { DOCUMENT_REQUEST_ID } from './document-request';
import { logContactFailure } from './log';
import {
  postDocumentNoticeIntakeOnceD1,
  postDocumentNoticeSyntheticOnceD1,
} from './document-notice-slack-claim-d1';
import type { SyntheticPostOnceOutcome } from './document-notice-slack-claim';
import { validateSyntheticClaimReceipt } from './document-notice-slack-claim';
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

export type DocumentNoticeIntakeSlackAttemptOutcome =
  | SyntheticPostOnceOutcome
  | 'disabled'
  | 'storage_unavailable'
  | 'skipped_no_provenance';

/** 資料種別は `src/config/document-request.ts` と notice-slack-relay schema でパリティテストが結ぶ。 */
export const DOCUMENT_NOTICE_INTAKE_DOCUMENT_ID = DOCUMENT_REQUEST_ID;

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

function buildIntakeWireBody(receiptId: string, documentId: string): string {
  return JSON.stringify({
    receiptId,
    label: documentId,
  });
}

async function documentIntakeReceiptProven(
  env: Pick<Env, 'DB'>,
  receiptId: string,
  documentId: string,
): Promise<boolean> {
  if (!env.DB) return false;
  if (documentId !== DOCUMENT_NOTICE_INTAKE_DOCUMENT_ID) return false;
  try {
    const row = await env.DB.prepare(
      `SELECT document_id FROM submission_intake
       WHERE receipt_id = ? AND request_kind = 'document'
       LIMIT 1`,
    )
      .bind(receiptId)
      .first<{ document_id?: string }>();
    return row?.document_id === documentId;
  } catch {
    return false;
  }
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

/** 実受付の receiptId と資料種別だけを送る（allowlist 照合なし）。 */
export async function postDocumentNoticeIntake(
  config: DocumentNoticeIntakeRelayConfig,
  receiptId: string,
  documentId: string,
): Promise<'delivered' | 'failed' | 'skipped'> {
  if (documentId !== DOCUMENT_NOTICE_INTAKE_DOCUMENT_ID) return 'skipped';
  let response: Response;
  try {
    response = await config.fetchImpl(config.url, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${config.secret}`,
        'content-type': 'application/json',
      },
      body: buildIntakeWireBody(receiptId, documentId),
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
  if (typeof ack.receiptId !== 'string' || ack.receiptId !== receiptId) return 'failed';
  if (ack.ts !== undefined && typeof ack.ts !== 'string') return 'failed';
  return 'delivered';
}

/**
 * 資料請求フォームで D1 に新規保存された直後だけ呼ぶ（既定 OFF）。応答・メール・Queue には影響しない。
 */
export async function attemptDocumentNoticeIntakeSlack(
  env: Env,
  receiptId: string,
  documentId: string,
): Promise<DocumentNoticeIntakeSlackAttemptOutcome> {
  const config = documentNoticeIntakeRelayFromEnv(env);
  if (!config) return 'disabled';
  if (!env.DB) return 'storage_unavailable';
  if (validateSyntheticClaimReceipt(receiptId) !== 'ok') {
    return 'invalid_fixture';
  }
  if (!(await documentIntakeReceiptProven(env, receiptId, documentId))) {
    return 'skipped_no_provenance';
  }
  const outcome = await postDocumentNoticeIntakeOnceD1(env, config, receiptId, documentId);
  if (outcome === 'storage_unavailable') return 'storage_unavailable';
  if (outcome === 'failed') {
    logContactFailure('document_notice_slack_intake_failed');
  }
  return outcome;
}

/**
 * D1 保存後の intake Slack を応答返却後も走らせる（Cloudflare `waitUntil`）。応答はこれを待たない。
 * 運用上限: 応答返却後 30 秒で打ち切り（同一リクエスト内の waitUntil で共有、未完了はキャンセル）。
 * 打ち切りや isolate 停止で試行が消えても再実行されない（非耐久）。Slack 呼び出し自体は 10 秒の
 * AbortSignal で打ち切るため 30 秒には収まる。失敗・曖昧時は claim が ambiguous_hold で止まり、
 * 以後の呼び出し・並列試行・時間経過のいずれでも自動再送しない（取りこぼしは運用の手動のみ）。
 */
export function scheduleDocumentNoticeIntakeSlack(
  ctx: Pick<ExecutionContext, 'waitUntil'> | undefined,
  env: Env,
  receiptId: string,
  documentId: string,
): void {
  const background = attemptDocumentNoticeIntakeSlack(env, receiptId, documentId).catch(() => {
    /* メール・応答・Queue には影響させない */
  });
  if (ctx) {
    ctx.waitUntil(background);
    return;
  }
  void background;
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

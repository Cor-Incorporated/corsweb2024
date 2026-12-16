import {
  postDocumentNoticeIntake,
  postDocumentNoticeIntake as postIntake,
  postDocumentNoticeSynthetic,
  postDocumentNoticeSynthetic as postSynthetic,
  type DocumentNoticeIntakeRelayConfig,
  type DocumentNoticeSlackRelayConfig,
} from './document-notice-slack';
import type { Env } from './types';
import type { SyntheticClaimAttempt, SyntheticClaimState, SyntheticPostOnceOutcome } from './document-notice-slack-claim';
import { validateSyntheticClaimReceipt } from './document-notice-slack-claim';

type ClaimRow = { state: string };

function assertValidReceiptOrThrow(receiptId: string): void {
  if (validateSyntheticClaimReceipt(receiptId) !== 'ok') {
    throw new Error('invalid_fixture');
  }
}

function parseState(raw: string | undefined): SyntheticClaimState {
  if (raw === 'in_flight' || raw === 'delivered' || raw === 'ambiguous_hold') return raw;
  return 'unclaimed';
}

function nowMs(): number {
  return Date.now();
}

/** 試験と本番経路用の async クレーム API（D1 は同期 API が無い）。 */
export async function d1SyntheticClaimTry(
  env: Pick<Env, 'DB'>,
  receiptId: string,
): Promise<SyntheticClaimAttempt | 'storage_unavailable'> {
  if (!env.DB) return 'storage_unavailable';
  if (validateSyntheticClaimReceipt(receiptId) !== 'ok') {
    throw new Error('invalid_fixture');
  }
  const db = env.DB;
  const now = nowMs();
  let row: ClaimRow | null;
  try {
    row = await db
      .prepare('SELECT state FROM document_notice_slack_synthetic_claim WHERE receipt_id = ? LIMIT 1')
      .bind(receiptId)
      .first<ClaimRow>();
  } catch {
    return 'storage_unavailable';
  }
  const current = parseState(row?.state);
  if (current === 'delivered') return 'duplicate_delivered';
  if (current === 'ambiguous_hold' || current === 'in_flight') return 'ambiguous_hold';
  try {
    const inserted = await db
      .prepare(
        'INSERT INTO document_notice_slack_synthetic_claim (receipt_id, state, updated_at) VALUES (?, ?, ?)',
      )
      .bind(receiptId, 'in_flight', now)
      .run();
    if ((inserted.meta?.changes ?? 0) > 0) return 'claimed';
  } catch {
    /* UNIQUE 競合 → 再読 */
  }
  try {
    row = await db
      .prepare('SELECT state FROM document_notice_slack_synthetic_claim WHERE receipt_id = ? LIMIT 1')
      .bind(receiptId)
      .first<ClaimRow>();
  } catch {
    return 'storage_unavailable';
  }
  const again = parseState(row?.state);
  if (again === 'delivered') return 'duplicate_delivered';
  return 'ambiguous_hold';
}

export async function d1SyntheticClaimMarkDelivered(
  env: Pick<Env, 'DB'>,
  receiptId: string,
): Promise<'ok' | 'rejected' | 'storage_unavailable'> {
  if (!env.DB) return 'storage_unavailable';
  assertValidReceiptOrThrow(receiptId);
  try {
    const result = await env.DB.prepare(
      `UPDATE document_notice_slack_synthetic_claim
       SET state = ?, updated_at = ?
       WHERE receipt_id = ? AND state = ?`,
    )
      .bind('delivered', nowMs(), receiptId, 'in_flight')
      .run();
    return (result.meta?.changes ?? 0) === 1 ? 'ok' : 'rejected';
  } catch {
    return 'storage_unavailable';
  }
}

export async function d1SyntheticClaimMarkAmbiguousHold(
  env: Pick<Env, 'DB'>,
  receiptId: string,
): Promise<'ok' | 'storage_unavailable'> {
  if (!env.DB) return 'storage_unavailable';
  if (validateSyntheticClaimReceipt(receiptId) !== 'ok') return 'ok';
  const now = nowMs();
  try {
    const updated = await env.DB.prepare(
      `UPDATE document_notice_slack_synthetic_claim
       SET state = ?, updated_at = ?
       WHERE receipt_id = ? AND state = ?`,
    )
      .bind('ambiguous_hold', now, receiptId, 'in_flight')
      .run();
    if ((updated.meta?.changes ?? 0) > 0) return 'ok';
    const row = await env.DB.prepare(
      'SELECT state FROM document_notice_slack_synthetic_claim WHERE receipt_id = ? LIMIT 1',
    )
      .bind(receiptId)
      .first<ClaimRow>();
    if (!row) {
      await env.DB.prepare(
        'INSERT INTO document_notice_slack_synthetic_claim (receipt_id, state, updated_at) VALUES (?, ?, ?)',
      )
        .bind(receiptId, 'ambiguous_hold', now)
        .run();
    }
    return 'ok';
  } catch {
    return 'storage_unavailable';
  }
}

export async function d1SyntheticClaimReleaseInFlight(
  env: Pick<Env, 'DB'>,
  receiptId: string,
): Promise<void> {
  if (!env.DB) return;
  if (validateSyntheticClaimReceipt(receiptId) !== 'ok') return;
  try {
    await env.DB.prepare(
      'DELETE FROM document_notice_slack_synthetic_claim WHERE receipt_id = ? AND state = ?',
    )
      .bind(receiptId, 'in_flight')
      .run();
  } catch {
    /* 捨てる */
  }
}

export async function d1SyntheticClaimGetState(
  env: Pick<Env, 'DB'>,
  receiptId: string,
): Promise<SyntheticClaimState | 'storage_unavailable'> {
  if (!env.DB) return 'storage_unavailable';
  if (validateSyntheticClaimReceipt(receiptId) !== 'ok') return 'unclaimed';
  try {
    const row = await env.DB.prepare(
      'SELECT state FROM document_notice_slack_synthetic_claim WHERE receipt_id = ? LIMIT 1',
    )
      .bind(receiptId)
      .first<ClaimRow>();
    return parseState(row?.state);
  } catch {
    return 'storage_unavailable';
  }
}

/** D1 用の postDocumentNoticeSyntheticOnce 相当（本番経路）。 */
export async function postDocumentNoticeSyntheticOnceD1(
  env: Pick<Env, 'DB'>,
  config: DocumentNoticeSlackRelayConfig,
  receiptId: string,
): Promise<SyntheticPostOnceOutcome | 'storage_unavailable'> {
  if (validateSyntheticClaimReceipt(receiptId) !== 'ok') {
    return 'invalid_fixture';
  }
  const claim = await d1SyntheticClaimTry(env, receiptId);
  if (claim === 'storage_unavailable') return 'storage_unavailable';
  if (claim === 'duplicate_delivered') return 'duplicate_delivered';
  if (claim === 'ambiguous_hold') return 'ambiguous_hold';

  let post: Awaited<ReturnType<typeof postDocumentNoticeSynthetic>>;
  try {
    post = await postSynthetic(config, receiptId);
  } catch {
    await d1SyntheticClaimMarkAmbiguousHold(env, receiptId);
    return 'failed';
  }
  if (post === 'skipped') {
    await d1SyntheticClaimReleaseInFlight(env, receiptId);
    return 'skipped_receipt';
  }
  if (post === 'delivered') {
    const stamped = await d1SyntheticClaimMarkDelivered(env, receiptId);
    if (stamped !== 'ok') {
      await d1SyntheticClaimMarkAmbiguousHold(env, receiptId);
      return 'failed';
    }
    return 'delivered';
  }
  await d1SyntheticClaimMarkAmbiguousHold(env, receiptId);
  return 'failed';
}

/** 実受付 Slack（R15）。クレーム表は合成と共有（receipt 単位で 1 回）。 */
export async function postDocumentNoticeIntakeOnceD1(
  env: Pick<Env, 'DB'>,
  config: DocumentNoticeIntakeRelayConfig,
  receiptId: string,
  documentId: string,
): Promise<SyntheticPostOnceOutcome | 'storage_unavailable'> {
  if (validateSyntheticClaimReceipt(receiptId) !== 'ok') {
    return 'invalid_fixture';
  }
  const claim = await d1SyntheticClaimTry(env, receiptId);
  if (claim === 'storage_unavailable') return 'storage_unavailable';
  if (claim === 'duplicate_delivered') return 'duplicate_delivered';
  if (claim === 'ambiguous_hold') return 'ambiguous_hold';

  let post: Awaited<ReturnType<typeof postDocumentNoticeIntake>>;
  try {
    post = await postIntake(config, receiptId, documentId);
  } catch {
    await d1SyntheticClaimMarkAmbiguousHold(env, receiptId);
    return 'failed';
  }
  if (post === 'skipped') {
    await d1SyntheticClaimReleaseInFlight(env, receiptId);
    return 'skipped_receipt';
  }
  if (post === 'delivered') {
    const stamped = await d1SyntheticClaimMarkDelivered(env, receiptId);
    if (stamped !== 'ok') {
      await d1SyntheticClaimMarkAmbiguousHold(env, receiptId);
      return 'failed';
    }
    return 'delivered';
  }
  await d1SyntheticClaimMarkAmbiguousHold(env, receiptId);
  return 'failed';
}
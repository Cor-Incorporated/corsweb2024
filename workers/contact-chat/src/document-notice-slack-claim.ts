/**
 * 合成 Slack の pre-POST クレームと 1 回送り（notice-slack-relay ドライバと共有）。
 * ambiguous_hold 中は再 POST しない。
 */

import {
  type DocumentNoticeSlackRelayConfig,
  COR_RECEIPT_ID_PATTERN,
  RETIRED_SYNTHETIC_RECEIPT_ID,
  postDocumentNoticeSynthetic,
} from './document-notice-slack';

export type SyntheticClaimState = 'unclaimed' | 'in_flight' | 'delivered' | 'ambiguous_hold';

export type SyntheticClaimAttempt = 'claimed' | 'duplicate_delivered' | 'ambiguous_hold';

export interface SyntheticClaimStore {
  tryClaim(receiptId: string): SyntheticClaimAttempt;
  markDelivered(receiptId: string): void;
  markAmbiguousHold(receiptId: string): void;
  releaseInFlight(receiptId: string): void;
  recoverOrphanedInFlight(receiptId: string): 'ambiguous_hold' | 'noop';
  getState(receiptId: string): SyntheticClaimState;
}

export type SyntheticClaimFixtureValidation = 'ok' | 'invalid_fixture';

export function validateSyntheticClaimReceipt(receiptId: string): SyntheticClaimFixtureValidation {
  if (typeof receiptId !== 'string' || !COR_RECEIPT_ID_PATTERN.test(receiptId.trim())) {
    return 'invalid_fixture';
  }
  if (receiptId.trim() === RETIRED_SYNTHETIC_RECEIPT_ID) return 'invalid_fixture';
  return 'ok';
}

export type SyntheticPostOnceOutcome =
  | 'delivered'
  | 'skipped_receipt'
  | 'duplicate_delivered'
  | 'ambiguous_hold'
  | 'invalid_fixture'
  | 'failed';

export async function postDocumentNoticeSyntheticOnce(
  config: DocumentNoticeSlackRelayConfig,
  receiptId: string,
  store: SyntheticClaimStore,
): Promise<SyntheticPostOnceOutcome> {
  if (validateSyntheticClaimReceipt(receiptId) !== 'ok') {
    return 'invalid_fixture';
  }
  let claim: ReturnType<SyntheticClaimStore['tryClaim']>;
  try {
    claim = store.tryClaim(receiptId);
  } catch (error) {
    if (error instanceof Error && error.message === 'invalid_fixture') {
      return 'invalid_fixture';
    }
    throw error;
  }
  if (claim === 'duplicate_delivered') return 'duplicate_delivered';
  if (claim === 'ambiguous_hold') return 'ambiguous_hold';

  let post: Awaited<ReturnType<typeof postDocumentNoticeSynthetic>>;
  try {
    post = await postDocumentNoticeSynthetic(config, receiptId);
  } catch {
    store.markAmbiguousHold(receiptId);
    return 'failed';
  }
  if (post === 'skipped') {
    store.releaseInFlight(receiptId);
    return 'skipped_receipt';
  }
  if (post === 'delivered') {
    try {
      store.markDelivered(receiptId);
    } catch {
      store.markAmbiguousHold(receiptId);
      return 'failed';
    }
    return 'delivered';
  }
  store.markAmbiguousHold(receiptId);
  return 'failed';
}
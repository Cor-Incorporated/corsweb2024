// ログに出す文字列は、この一覧のコードだけ。
// error.message は URL、トークン、テナント、案件、送信 ID、氏名を含み得るので連結しない。

const COMMITMENT_NOTE_ADDED = 'commitment_note_added';
const COMMITMENT_STATE_FAILED = 'commitment_state_failed';

export const CONTACT_LOG_EVENTS = [
  'session_storage_failed',
  'llm_failed',
  'llm_gateway_http_failed',
  'llm_gateway_invalid_response',
  'llm_output_missing',
  'llm_output_unreadable',
  'llm_output_max_tokens',
  'llm_output_blocked',
  'llm_not_configured',
  'email_unconfigured',
  'submission_storage_failed',
  'notification_queue_unconfigured',
  'notification_enqueue_failed',
  'email_send_failed',
  'extra_notice_send_failed',
  'unhandled',
  'retention_cleanup_failed',
  'notification_failed',
  'inquiry_digest_failed',
  'inquiry_digest_unreadable',
  'turnstile_rejected',
  'turnstile_unavailable',
  'document_notice_resend_ambiguous',
  'document_notice_resend_expired',
  'document_notice_resend_storage_unavailable',
  'document_notice_slack_synthetic_failed',
  'document_notice_slack_intake_failed',
  'document_notice_slack_record_failed',
  'body_too_large',
  'body_timeout',
  'document_case_sync_failed',
  'document_link_unavailable',
  'document_download_unavailable',
  'document_applicant_mail_failed',
  'document_applicant_mail_storage_failed',
  'daily_cap_reached',
  'daily_cap_unavailable',
  'daily_cap_without_db',
  'usage_storage_failed',
  COMMITMENT_NOTE_ADDED,
  COMMITMENT_STATE_FAILED,
] as const;

export type ContactLogEvent = (typeof CONTACT_LOG_EVENTS)[number];

const ALLOWED_EVENTS: ReadonlySet<string> = new Set(CONTACT_LOG_EVENTS);

export function logContactFailure(event: ContactLogEvent): void {
  if (!ALLOWED_EVENTS.has(event)) return;
  console.error(`contact-chat:${event}`);
}

export function logCommitmentNoteAdded(): void {
  console.info(`contact-chat:${COMMITMENT_NOTE_ADDED}`);
}

export function logCommitmentStateFailed(): void {
  console.warn(`contact-chat:${COMMITMENT_STATE_FAILED}`);
}

export type NotificationFailureCode = 'notification_failed' | `provider_status_${string}`;

const SAFE_FAILURE_CODE = /^(?:notification_failed|provider_status_[1-5]\d{2})$/;
const PROVIDER_STATUS = /(?:^|\D)status\s+([1-5]\d{2})(?!\d)/;

// D1 の last_error に残してよい形へ落とす。原文は保存しない。
export function notificationFailureCode(error: unknown): NotificationFailureCode {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  if (SAFE_FAILURE_CODE.test(message)) return message as NotificationFailureCode;
  const status = PROVIDER_STATUS.exec(message)?.[1];
  if (status) return `provider_status_${status}`;
  return 'notification_failed';
}

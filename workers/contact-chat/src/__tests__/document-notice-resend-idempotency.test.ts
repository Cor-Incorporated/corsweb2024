/**
 * #524: Resend Idempotency-Key + D1 フィンガープリント（資料請求の社内通知のみ）。
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildDocumentNoticeSendPlan,
  createResendIdempotentMockProvider,
  type DocumentNotice,
} from '../email';
import {
  claimOutbox,
  DOCUMENT_NOTICE_LEGACY_RESEND_AMBIGUOUS_ATTEMPTS,
  fenceDocumentNoticeResend,
  markOutboxSent,
} from '../storage';
import { resetRateLimits } from '../security';
import type { Env } from '../types';
import { envFor, openDatabase, row } from './document-test-kit';

afterEach(() => {
  resetRateLimits();
});

const submissionId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const notice: DocumentNotice = {
  name: '山田太郎',
  email: 'taro@example.com',
  company: '例株式会社',
  industry: 'medical',
  documentId: 'company-deck',
  consentVersion: 'document-request-1',
  receiptId: 'COR-20261214-ABCD1234',
  locale: 'ja',
};

async function seedDocumentOutbox(db: ReturnType<typeof openDatabase>) {
  db.prepare(`
    INSERT INTO submission_intake
      (submission_id, idempotency_key, session_id, receipt_id,
       name_ciphertext, email_ciphertext, company_ciphertext,
       message_ciphertext, summary_ciphertext, conversation_excerpt_ciphertext,
       email_hmac, intent, source,
       structured_lead_json, utm_json, classification, status,
       created_at, updated_at, expires_at,
       request_kind, document_id, industry, consent_version,
       discovery_source, discovery_other_ciphertext, entry_path)
    VALUES (?, 'doc.test', NULL, ?, 'n','e','c','d','s','x','h', '', 'document-request', '{}','{}','', 'stored',
       1, 1, 9999999999, 'document', 'company-deck', 'medical', 'document-request-1', '', '', '')
  `).run(submissionId, notice.receiptId);
  db.prepare(`
    INSERT INTO notification_outbox
      (outbox_id, submission_id, message_type, status, attempts, available_at,
       delivery_status, created_at, updated_at)
    VALUES (?, ?, 'internal', 'pending', 0, 1, 'queued', 1, 1)
  `).run(crypto.randomUUID(), submissionId);
}

describe('資料請求 Resend idempotency（mock）', () => {
  it('受付後にローカル書き込みを失くしても、同じキー再送は 1 回だけ受付され同じ messageId', async () => {
    const db = openDatabase();
    await seedDocumentOutbox(db);
    const { env } = envFor(db);
    const mock = createResendIdempotentMockProvider();
    const plan = await buildDocumentNoticeSendPlan(env, notice, submissionId);
    expect(await fenceDocumentNoticeResend(env, submissionId, plan.payloadDigest)).toBe('proceed');
    const first = await mock.provider.send(
      plan.to, plan.from, plan.subject, plan.text, plan.replyTo, plan.cc,
      { idempotencyKey: plan.idempotencyKey },
    );
    // クラッシュ: markOutboxSent しない
    const second = await mock.provider.send(
      plan.to, plan.from, plan.subject, plan.text, plan.replyTo, plan.cc,
      { idempotencyKey: plan.idempotencyKey },
    );
    expect(mock.acceptCount()).toBe(1);
    expect(second.messageId).toBe(first.messageId);
    expect(await fenceDocumentNoticeResend(env, submissionId, plan.payloadDigest)).toBe('proceed');
    await markOutboxSent(env as Env, submissionId, 'internal', first.messageId, 'accepted', {
      updateSubmission: false,
      clearError: true,
    });
    expect(await fenceDocumentNoticeResend(env, submissionId, plan.payloadDigest)).toBe('already_recorded');
  });

  it('本文ダイジェストが変わったら fail closed（新しい鍵は作らない）', async () => {
    const db = openDatabase();
    await seedDocumentOutbox(db);
    const { env } = envFor(db);
    const plan = await buildDocumentNoticeSendPlan(env, notice, submissionId);
    db.prepare("UPDATE notification_outbox SET resend_payload_digest=? WHERE submission_id=?")
      .run('deadbeef', submissionId);
    expect(await fenceDocumentNoticeResend(env, submissionId, plan.payloadDigest)).toBe('ambiguous');
  });

  it(`legacy 曖昧行（attempts>=${DOCUMENT_NOTICE_LEGACY_RESEND_AMBIGUOUS_ATTEMPTS}・digest 空）は自動再送しない`, async () => {
    const db = openDatabase();
    await seedDocumentOutbox(db);
    const { env } = envFor(db);
    const plan = await buildDocumentNoticeSendPlan(env, notice, submissionId);
    db.prepare(`
      UPDATE notification_outbox
      SET attempts=?, resend_payload_digest='', delivery_status='failed', status='pending'
      WHERE submission_id=?
    `).run(DOCUMENT_NOTICE_LEGACY_RESEND_AMBIGUOUS_ATTEMPTS, submissionId);
    expect(await fenceDocumentNoticeResend(env, submissionId, plan.payloadDigest)).toBe('ambiguous');
  });

  it('claim 後の初回 deliver は attempts=1 でも digest を記録して送れる', async () => {
    const db = openDatabase();
    await seedDocumentOutbox(db);
    const { env } = envFor(db);
    expect(await claimOutbox(env, submissionId, 'internal')).toBe(true);
    const plan = await buildDocumentNoticeSendPlan(env, notice, submissionId);
    expect(await fenceDocumentNoticeResend(env, submissionId, plan.payloadDigest)).toBe('proceed');
    expect(row<{ resend_payload_digest: string }>(
      db,
      'SELECT resend_payload_digest FROM notification_outbox',
    ).resend_payload_digest).toBe(plan.payloadDigest);
  });
});
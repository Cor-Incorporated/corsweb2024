/**
 * #524: Resend Idempotency-Key、送信窗、D1 ゲート（資料請求の社内通知のみ）。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildDocumentNoticeSendPlan,
  createExpiringResendIdempotentMockProvider,
  createResendIdempotentMockProvider,
  type DocumentNotice,
} from '../email';
import {
  RESEND_IDEMPOTENCY_RETENTION_SECONDS,
  claimOutbox,
  gateDocumentNoticeProviderSend,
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

describe('資料請求 Resend ゲート（mock）', () => {
  it('初回は attempt_at を刻んでから送れ、受付後の未記録再送は同じ messageId（保持内）', async () => {
    const db = openDatabase();
    await seedDocumentOutbox(db);
    const { env } = envFor(db);
    const mock = createResendIdempotentMockProvider();
    const plan = await buildDocumentNoticeSendPlan(env, notice, submissionId);
    expect(await gateDocumentNoticeProviderSend(env, submissionId, plan.payloadDigest, 1_700_000_000)).toBe('send');
    const first = await mock.provider.send(
      plan.to, plan.from, plan.subject, plan.text, plan.replyTo, plan.cc,
      { idempotencyKey: plan.idempotencyKey },
    );
    const second = await mock.provider.send(
      plan.to, plan.from, plan.subject, plan.text, plan.replyTo, plan.cc,
      { idempotencyKey: plan.idempotencyKey },
    );
    expect(mock.acceptCount()).toBe(1);
    expect(second.messageId).toBe(first.messageId);
    expect(row<{ resend_provider_attempt_at: number }>(
      db,
      'SELECT resend_provider_attempt_at FROM notification_outbox',
    ).resend_provider_attempt_at).toBe(1_700_000_000);
  });

  it('保持超過後、ゲートを通すと擬似 provider は同キーでも新規受付しうる', async () => {
    const t0 = 1_700_000_000;
    let now = t0;
    const mock = createExpiringResendIdempotentMockProvider({
      retentionSeconds: RESEND_IDEMPOTENCY_RETENTION_SECONDS,
      now: () => now,
    });
    const db = openDatabase();
    await seedDocumentOutbox(db);
    const { env } = envFor(db);
    const plan = await buildDocumentNoticeSendPlan(env, notice, submissionId);
    const late = t0 + RESEND_IDEMPOTENCY_RETENTION_SECONDS + 5;
    await gateDocumentNoticeProviderSend(env, submissionId, plan.payloadDigest, t0);
    const first = await mock.provider.send(
      plan.to, plan.from, plan.subject, plan.text, plan.replyTo, plan.cc,
      { idempotencyKey: plan.idempotencyKey },
    );
    now = late;
    const second = await mock.provider.send(
      plan.to, plan.from, plan.subject, plan.text, plan.replyTo, plan.cc,
      { idempotencyKey: plan.idempotencyKey },
    );
    expect(mock.acceptCount()).toBe(2);
    expect(second.messageId).not.toBe(first.messageId);
    expect(await gateDocumentNoticeProviderSend(env, submissionId, plan.payloadDigest, late)).toBe('expired');
  });

  it('保持超過後はゲートが expired で provider を呼ばない（同キーでも二重受付を増やさない）', async () => {
    const db = openDatabase();
    await seedDocumentOutbox(db);
    const { env } = envFor(db);
    const plan = await buildDocumentNoticeSendPlan(env, notice, submissionId);
    const t0 = 1_700_000_000;
    expect(await gateDocumentNoticeProviderSend(env, submissionId, plan.payloadDigest, t0)).toBe('send');
    const mock = createExpiringResendIdempotentMockProvider({
      retentionSeconds: RESEND_IDEMPOTENCY_RETENTION_SECONDS,
      now: () => t0 + RESEND_IDEMPOTENCY_RETENTION_SECONDS + 1,
    });
    const expiredAt = t0 + RESEND_IDEMPOTENCY_RETENTION_SECONDS + 10;
    expect(await gateDocumentNoticeProviderSend(env, submissionId, plan.payloadDigest, expiredAt)).toBe('expired');
    expect(mock.acceptCount()).toBe(0);
  });

  it('digest だけ先行して attempt_at が無い旧行は曖昧で送らない', async () => {
    const db = openDatabase();
    await seedDocumentOutbox(db);
    const { env } = envFor(db);
    const plan = await buildDocumentNoticeSendPlan(env, notice, submissionId);
    db.prepare(`
      UPDATE notification_outbox SET resend_payload_digest='legacy-only', resend_provider_attempt_at=0
      WHERE submission_id=?
    `).run(submissionId);
    expect(await gateDocumentNoticeProviderSend(env, submissionId, plan.payloadDigest, 1_700_000_000)).toBe('ambiguous');
  });

  it('failed で複数 claim され attempt_at 未記録の旧行は曖昧', async () => {
    const db = openDatabase();
    await seedDocumentOutbox(db);
    const { env } = envFor(db);
    const plan = await buildDocumentNoticeSendPlan(env, notice, submissionId);
    db.prepare(`
      UPDATE notification_outbox
      SET attempts=2, delivery_status='failed', status='pending', resend_payload_digest='', resend_provider_attempt_at=0
      WHERE submission_id=?
    `).run(submissionId);
    expect(await gateDocumentNoticeProviderSend(env, submissionId, plan.payloadDigest, 1_700_000_000)).toBe('ambiguous');
  });

  it('D1 が読めないときは storage_unavailable（fail closed）', async () => {
    const plan = await buildDocumentNoticeSendPlan({
      CONTACT_TO_EMAIL: 'info@cor-jp.com',
      CONTACT_FROM_EMAIL: 'noreply@cor-jp.com',
      PII_ENCRYPTION_KEY: 'x',
      PII_HMAC_KEY: 'y',
    } as Env, notice, submissionId);
    expect(await gateDocumentNoticeProviderSend({ DB: undefined } as Env, submissionId, plan.payloadDigest)).toBe('storage_unavailable');
    const broken = {
      prepare() {
        return {
          bind() {
            return {
              first: async () => {
                throw new Error('db down');
              },
            };
          },
        };
      },
    };
    expect(await gateDocumentNoticeProviderSend({ DB: broken } as unknown as Env, submissionId, plan.payloadDigest)).toBe('storage_unavailable');
  });

  it('claim 直後の初回 deliver でも attempt_at を刻める', async () => {
    const db = openDatabase();
    await seedDocumentOutbox(db);
    const { env } = envFor(db);
    expect(await claimOutbox(env, submissionId, 'internal')).toBe(true);
    const plan = await buildDocumentNoticeSendPlan(env, notice, submissionId);
    expect(await gateDocumentNoticeProviderSend(env, submissionId, plan.payloadDigest, 1_700_000_100)).toBe('send');
    const mock = createResendIdempotentMockProvider();
    const sent = await mock.provider.send(
      plan.to, plan.from, plan.subject, plan.text, plan.replyTo, plan.cc,
      { idempotencyKey: plan.idempotencyKey },
    );
    await markOutboxSent(env, submissionId, 'internal', sent.messageId, 'accepted', {
      updateSubmission: false,
      clearError: true,
    });
    expect(await gateDocumentNoticeProviderSend(env, submissionId, plan.payloadDigest, 1_700_000_200)).toBe('already_recorded');
  });
});
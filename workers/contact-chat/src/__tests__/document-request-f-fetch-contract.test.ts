/**
 * 夜間契約: フォーム受付 → F 取得（配布 PDF）→ 模擬通知。
 * 実 Resend・Drive・本番 D1 は使わない。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DOCUMENT_REQUEST_CONSENT_VERSION, DOCUMENT_REQUEST_VERSION } from '../document-request';
import { createDocumentRequest } from '../storage';
import { resetRateLimits } from '../security';
import worker from '../index';
import type { Env } from '../types';
import { envFor, openDatabase, post, valid } from './document-test-kit';

afterEach(() => {
  resetRateLimits();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const TOKEN = 'a'.repeat(32);
const withToken = { ...valid, formToken: TOKEN };

describe('F取得契約（Worker）', () => {
  it('通知キュー障害でも受付は stored のまま返し、delivered は false', async () => {
    const db = openDatabase();
    const { env } = envFor(db, {
      CONTACT_NOTIFICATIONS: {
        send: async () => {
          throw new Error('queue down');
        },
      },
    });
    const res = await worker.fetch(post(withToken), env);
    expect(res.status).toBe(200);
    const body = await res.json() as { ok: boolean; status: string; notification: string; delivered: boolean };
    expect(body).toMatchObject({ ok: true, status: 'stored', notification: 'pending', delivered: false });
    expect((db.prepare('SELECT COUNT(*) AS n FROM submission_intake').get() as { n: number }).n).toBe(1);
  });

  it('同じ申込の再送では社内通知 enqueue は 1 回だけ', async () => {
    const db = openDatabase();
    const { env, queue } = envFor(db);
    await worker.fetch(post(withToken), env);
    await worker.fetch(post(withToken), env);
    expect(queue.sent).toHaveLength(1);
    expect((db.prepare('SELECT COUNT(*) AS n FROM notification_outbox').get() as { n: number }).n).toBe(1);
  });

  it('同じ申込の並行再送でも社内通知 enqueue は 1 回だけ', async () => {
    const db = openDatabase();
    const { env, queue } = envFor(db);
    await Promise.all([
      worker.fetch(post(withToken, '198.51.100.61'), env),
      worker.fetch(post(withToken, '198.51.100.62'), env),
    ]);
    expect(queue.sent).toHaveLength(1);
    expect((db.prepare('SELECT COUNT(*) AS n FROM submission_intake').get() as { n: number }).n).toBe(1);
  });

  it('同じメール・同じ日で資料 ID が違えば別受付（トークンなし）', async () => {
    const db = openDatabase();
    const { env } = envFor(db);
    const base = {
      name: '山田太郎',
      email: 'same@example.com',
      company: '例株式会社',
      industry: '' as const,
      discoverySource: '' as const,
      discoveryOther: '',
      documentId: 'company-deck',
      consentVersion: DOCUMENT_REQUEST_CONSENT_VERSION,
      documentVersion: DOCUMENT_REQUEST_VERSION,
      entryPath: '',
      formToken: '',
      locale: 'ja' as const,
    };
    const first = await createDocumentRequest(env, base);
    const second = await createDocumentRequest(env, { ...base, documentId: 'grift-cli-overview' });
    expect(first.duplicate).toBe(false);
    expect(second.duplicate).toBe(false);
    expect(second.receiptId).not.toBe(first.receiptId);
    expect((db.prepare('SELECT COUNT(*) AS n FROM submission_intake').get() as { n: number }).n).toBe(2);
  });
});
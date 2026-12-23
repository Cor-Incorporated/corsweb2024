/**
 * #524: 初回 enqueue 失敗後の formToken 再送、並行再送、投入済み duplicate、ja/en・レガシー直リンク。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ENQUEUE_CLAIM_STALE_SECONDS,
  NOTIFY_ENQUEUE_COMMITTED,
  NOTIFY_ENQUEUE_IN_PROGRESS,
} from '../storage';
import { resetRateLimits } from '../security';
import worker from '../index';
import type { Env, NotificationMessage } from '../types';
import { envFor, openDatabase, post, row, valid } from './document-test-kit';

const TOKEN = 'c'.repeat(32);
const withToken = { ...valid, formToken: TOKEN };
afterEach(() => {
  resetRateLimits();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function formPost(body: Record<string, string>, ip = '198.51.100.70') {
  const params = new URLSearchParams(body);
  return new Request('https://cor-jp.com/api/contact/document-request', {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      origin: 'https://cor-jp.com',
      'cf-connecting-ip': ip,
    },
    body: params.toString(),
  });
}

const noTokenFields: Record<string, string> = {
  name: valid.name,
  email: 'legacy@example.com',
  company: '例株式会社',
  industry: 'medical',
  consent: 'yes',
  website: '',
  locale: 'ja',
  formToken: '',
};

describe('資料請求 enqueue claim (#524)', () => {
  it('初回 enqueue 失敗のあと、同一 formToken の再送だけ enqueue を再試行し pending から queued になる', async () => {
    const errors: string[] = [];
    vi.spyOn(console, 'error').mockImplementation((...args) => {
      errors.push(args.join(' '));
    });
    const db = openDatabase();
    const { env, queue } = envFor(db);
    let sendCount = 0;
    env.CONTACT_NOTIFICATIONS = {
      send: async (message: NotificationMessage) => {
        sendCount += 1;
        if (sendCount === 1) throw new Error('queue down');
        queue.sent.push(message);
      },
    } as unknown as Env['CONTACT_NOTIFICATIONS'];

    const first = await worker.fetch(post(withToken, '198.51.100.71'), env);
    const firstBody = await first.json() as { notification: string; duplicate: boolean };
    expect(first.status).toBe(200);
    expect(firstBody).toMatchObject({ notification: 'pending', duplicate: false });
    expect(queue.sent).toHaveLength(0);
    expect(row(db, "SELECT last_error FROM notification_outbox")).toEqual({ last_error: 'notify_not_enqueued' });

    const retry = await worker.fetch(post(withToken, '198.51.100.71'), env);
    const retryBody = await retry.json() as { notification: string; duplicate: boolean };
    expect(retry.status).toBe(202);
    expect(retryBody).toMatchObject({ notification: 'queued', duplicate: true });
    expect(queue.sent).toHaveLength(1);
    expect(row(db, 'SELECT last_error FROM notification_outbox')).toEqual({ last_error: NOTIFY_ENQUEUE_COMMITTED });
    expect(errors.join('\n')).toContain('notification_enqueue_failed');
    expect(errors.join('\n')).not.toContain('taro@example.com');
    expect(errors.join('\n')).not.toContain(valid.name);
  });

  it('投入済み duplicate は enqueue しない（成功後の同一 formToken 再送）', async () => {
    const db = openDatabase();
    const { env, queue } = envFor(db);
    await worker.fetch(post(withToken, '198.51.100.72'), env);
    expect(queue.sent).toHaveLength(1);
    await worker.fetch(post(withToken, '198.51.100.72'), env);
    expect(queue.sent).toHaveLength(1);
    expect(row(db, 'SELECT last_error FROM notification_outbox')).toEqual({ last_error: NOTIFY_ENQUEUE_COMMITTED });
  });

  it('初回失敗後の並行再送でも enqueue は 1 回だけ', async () => {
    const db = openDatabase();
    const { env, queue } = envFor(db);
    let sendCount = 0;
    env.CONTACT_NOTIFICATIONS = {
      send: async (message: NotificationMessage) => {
        sendCount += 1;
        if (sendCount === 1) throw new Error('queue down');
        queue.sent.push(message);
      },
    } as unknown as Env['CONTACT_NOTIFICATIONS'];

    await worker.fetch(post(withToken, '198.51.100.73'), env);
    await Promise.all([
      worker.fetch(post(withToken, '198.51.100.74'), env),
      worker.fetch(post(withToken, '198.51.100.75'), env),
    ]);
    expect(queue.sent).toHaveLength(1);
  });

  it('英語フォームでも formToken 再送の enqueue claim が同じ規則', async () => {
    const db = openDatabase();
    const { env, queue } = envFor(db);
    const enPayload = { ...withToken, locale: 'en', name: 'Jane Doe', email: 'jane@example.com' };
    let sendCount = 0;
    env.CONTACT_NOTIFICATIONS = {
      send: async (message: NotificationMessage) => {
        sendCount += 1;
        if (sendCount === 1) throw new Error('queue down');
        queue.sent.push(message);
      },
    } as unknown as Env['CONTACT_NOTIFICATIONS'];

    const first = await worker.fetch(post(enPayload, '198.51.100.76'), env);
    expect((await first.json() as { notification: string }).notification).toBe('pending');
    const retry = await worker.fetch(post(enPayload, '198.51.100.76'), env);
    expect((await retry.json() as { notification: string }).notification).toBe('queued');
    expect(queue.sent).toHaveLength(1);
  });

  it('Queue send 失敗後は in_progress を残さず、再 claim できる', async () => {
    const db = openDatabase();
    const kit = envFor(db);
    kit.queue.failing = true;
    await worker.fetch(post(withToken, '198.51.100.78'), kit.env);
    const afterFail = row<{ last_error: string }>(db, 'SELECT last_error FROM notification_outbox');
    expect(afterFail).toEqual({ last_error: 'notify_not_enqueued' });
    expect(afterFail.last_error).not.toBe(NOTIFY_ENQUEUE_IN_PROGRESS);
    kit.queue.failing = false;
    const retry = await worker.fetch(post(withToken, '198.51.100.78'), kit.env);
    expect((await retry.json() as { notification: string }).notification).toBe('queued');
    expect(kit.queue.sent).toHaveLength(1);
  });

  it('古い in_progress は stale 回収のあと再 enqueue できる', async () => {
    const db = openDatabase();
    const kit = envFor(db);
    kit.queue.failing = true;
    await worker.fetch(post(withToken, '198.51.100.79'), kit.env);
    const staleAt = Math.floor(Date.now() / 1000) - ENQUEUE_CLAIM_STALE_SECONDS - 5;
    db.prepare(
      "UPDATE notification_outbox SET last_error=?, updated_at=? WHERE message_type='internal'",
    ).run(NOTIFY_ENQUEUE_IN_PROGRESS, staleAt);
    kit.queue.failing = false;
    const retry = await worker.fetch(post(withToken, '198.51.100.79'), kit.env);
    expect((await retry.json() as { notification: string }).notification).toBe('queued');
    expect(kit.queue.sent).toHaveLength(1);
    expect(row(db, 'SELECT last_error FROM notification_outbox')).toEqual({ last_error: NOTIFY_ENQUEUE_COMMITTED });
  });

  it('トークンなしの再送は従来どおり毎回 enqueue する（レガシー直リンク）', async () => {
    const db = openDatabase();
    const { env, queue } = envFor(db);
    await worker.fetch(formPost({ ...noTokenFields, email: 'legacy2@example.com', industry: '' }, '198.51.100.77'), env);
    await worker.fetch(formPost({ ...noTokenFields, email: 'legacy2@example.com', industry: '' }, '198.51.100.77'), env);
    expect(queue.sent).toHaveLength(2);
    expect(row(db, 'SELECT COUNT(*) AS n FROM submission_intake')).toEqual({ n: 1 });
  });
});
import {
  DOCUMENT_REQUEST_INDUSTRIES as SITE_DOCUMENT_REQUEST_INDUSTRIES,
} from '../../../../src/config/document-request';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { replayHeldDocumentNotice } from '../index';
import { buildDocumentRequestBody } from '../email';
import {
  DOCUMENT_REQUEST_CONSENT_VERSION,
  DOCUMENT_REQUEST_ID,
  DOCUMENT_REQUEST_INDUSTRIES,
  DOCUMENT_REQUEST_VERSION,
} from '../document-request';
import { DOCUMENT_REQUEST_COPY, type DocumentRequestCopy } from '../document-request-copy';
import { documentBucket, LINK_SECRET } from './document-test-kit';
import { resetRateLimits, TURNSTILE_ACTION_DOCUMENT } from '../security';
import { decryptText, purgeExpiredData, tokyoDayKey } from '../storage';
import type { Env, NotificationMessage } from '../types';

afterEach(() => {
  resetRateLimits();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const SECRET = 'storage-secret';
const HMAC = 'hmac-secret';

function openDatabase(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  const migrationsDir = resolve(__dirname, '../../migrations');
  const files = readdirSync(migrationsDir).filter((name) => name.endsWith('.sql')).sort();
  for (const file of files) db.exec(readFileSync(resolve(migrationsDir, file), 'utf8'));
  return db;
}

function asD1(db: DatabaseSync): D1Database {
  return {
    prepare(sql: string) {
      return {
        bind(...bindings: SQLInputValue[]) {
          return {
            sql,
            bindings,
            async first<T>() {
              const row = db.prepare(sql).get(...bindings) as T | undefined;
              return (row ?? null) as T;
            },
            async run() {
              const result = db.prepare(sql).run(...bindings);
              return { meta: { changes: Number(result.changes) } };
            },
          };
        },
      };
    },
    async batch(statements: Array<{ sql: string; bindings: SQLInputValue[] }>) {
      db.exec('BEGIN');
      try {
        for (const statement of statements) {
          db.prepare(statement.sql).run(...statement.bindings);
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      return [];
    },
  } as unknown as D1Database;
}

function envFor(db: DatabaseSync, extra: Record<string, unknown> = {}): { env: Env; sent: NotificationMessage[] } {
  const sent: NotificationMessage[] = [];
  const env = {
    LLM_PROVIDER: 'vertex-gemini',
    ANTHROPIC_API_KEY: '',
    RESEND_API_KEY: '',
    TURNSTILE_SECRET: '',
    CONTACT_TO_EMAIL: 'info@cor-jp.com',
    CONTACT_FROM_EMAIL: 'noreply@cor-jp.com',
    PII_ENCRYPTION_KEY: SECRET,
    PII_HMAC_KEY: HMAC,
    DB: asD1(db),
    DOCUMENTS: documentBucket(),
    DOCUMENT_LINK_SECRET: LINK_SECRET,
    CONTACT_NOTIFICATIONS: {
      send: async (message: NotificationMessage) => {
        sent.push(message);
      },
    },
    ...extra,
  } as unknown as Env;
  return { env, sent };
}

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('https://cor-jp.com/api/contact/document-request', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'https://cor-jp.com',
      'cf-connecting-ip': '198.51.100.40',
      ...headers,
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

const valid = {
  name: '山田太郎',
  email: 'taro@example.com',
  company: '例株式会社',
  industry: 'medical',
  consent: true,
  website: '',
  locale: 'ja',
};

describe('document request intake', () => {
  it('東京の日付で重複の窓を切る', () => {
    expect(tokyoDayKey(new Date('2026-11-08T14:59:00Z'))).toBe('2026-11-08');
    expect(tokyoDayKey(new Date('2026-11-08T15:00:00Z'))).toBe('2026-11-09');
  });

  it('保存し、キューには ID だけを載せ、平文の連絡先は残さない', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const db = openDatabase();
    const { env, sent } = envFor(db);
    const res = await worker.fetch(post(valid), env);
    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect(body).toMatchObject({ ok: true, status: 'stored', notification: 'queued', duplicate: false, delivered: false });
    expect(body.receiptId).toMatch(/^COR-/);
    expect(JSON.stringify(body)).not.toContain('taro@example.com');
    expect(JSON.stringify(body)).not.toContain('山田');
    expect(sent).toEqual([{ submissionId: expect.any(String), messageType: 'internal' }]);
    expect(JSON.stringify(sent)).not.toContain('@');
    expect(fetchSpy).not.toHaveBeenCalled();

    const row = db.prepare('SELECT name_ciphertext, email_ciphertext, message_ciphertext, status, request_kind, industry, document_id, consent_version FROM submission_intake').get() as {
      name_ciphertext: string;
      email_ciphertext: string;
      message_ciphertext: string;
      status: string;
      request_kind: string;
      industry: string;
      document_id: string;
      consent_version: string;
    };
    expect(row.status).toBe('stored');
    expect(row.request_kind).toBe('document');
    expect(row.industry).toBe('medical');
    expect(row.document_id).toBe(DOCUMENT_REQUEST_ID);
    expect(row.consent_version).toBe(DOCUMENT_REQUEST_CONSENT_VERSION);
    expect(row.name_ciphertext).not.toContain('山田');
    expect(row.email_ciphertext).not.toContain('taro@example.com');
    await expect(decryptText(SECRET, row.name_ciphertext)).resolves.toBe('山田太郎');
    await expect(decryptText(SECRET, row.email_ciphertext)).resolves.toBe('taro@example.com');
    await expect(decryptText(SECRET, row.message_ciphertext)).resolves.toBe(DOCUMENT_REQUEST_ID);
    const types = db.prepare('SELECT message_type FROM notification_outbox').all() as Array<{ message_type: string }>;
    expect(types.map((item) => item.message_type)).toEqual(['internal']);
    const audit = db.prepare('SELECT metadata_json FROM audit_events').get() as { metadata_json: string };
    expect(audit.metadata_json).not.toContain('taro@example.com');
    expect(audit.metadata_json).not.toContain('山田');
  });

  it('同じ日の同じメールは同じ受付番号を返し、行は増えない', async () => {
    const db = openDatabase();
    const { env } = envFor(db);
    const first = await worker.fetch(post(valid, { 'cf-connecting-ip': '198.51.100.41' }), env);
    const second = await worker.fetch(post({ ...valid, company: '別の会社' }, { 'cf-connecting-ip': '198.51.100.41' }), env);
    expect(first.status).toBe(200);
    expect(second.status).toBe(202);
    const a = await first.json() as { receiptId: string; duplicate: boolean; delivered: boolean };
    const b = await second.json() as { receiptId: string; duplicate: boolean; status: string };
    expect(b.receiptId).toBe(a.receiptId);
    expect(a.duplicate).toBe(false);
    expect(b.duplicate).toBe(true);
    expect(b.status).toBe('stored');
    expect(a.delivered).toBe(false);
    const count = db.prepare('SELECT COUNT(*) AS n FROM submission_intake').get() as { n: number };
    expect(count.n).toBe(1);
  });

  it('キュー登録に失敗しても記録は残り、送付済みにも受付失敗にもしない', async () => {
    const errors: unknown[] = [];
    vi.spyOn(console, 'error').mockImplementation((...args) => {
      errors.push(args.join(' '));
    });
    const db = openDatabase();
    const { env } = envFor(db, {
      CONTACT_NOTIFICATIONS: {
        send: async () => {
          throw new Error('queue down taro@example.com 山田太郎');
        },
      },
    });
    const res = await worker.fetch(post(valid, { 'cf-connecting-ip': '198.51.100.42' }), env);
    expect(res.status).toBe(200);
    const body = await res.json() as { status: string; notification: string; delivered: boolean; receiptId: string };
    expect(body.status).toBe('stored');
    expect(body.notification).toBe('pending');
    expect(body.delivered).toBe(false);
    expect(body.receiptId).toMatch(/^COR-/);
    const row = db.prepare('SELECT status FROM submission_intake').get() as { status: string };
    expect(row.status).toBe('stored');
    expect(errors.join('\n')).toContain('notification_enqueue_failed');
    expect(errors.join('\n')).not.toContain('taro@example.com');
    expect(errors.join('\n')).not.toContain('山田');
  });

  it('未設定の通知モードでは Resend を呼ばず、記録は stored のまま', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const db = openDatabase();
    const { env, sent } = envFor(db);
    const res = await worker.fetch(post(valid, { 'cf-connecting-ip': '198.51.100.43' }), env);
    expect(res.status).toBe(200);
    const message = sent[0];
    expect(message).toBeDefined();
    let retried = false;
    await worker.queue({
      messages: [{
        body: message,
        ack() {},
        retry() {
          retried = true;
        },
      }],
    } as unknown as MessageBatch<NotificationMessage>, env);
    expect(retried).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
    const submission = db.prepare('SELECT status FROM submission_intake').get() as { status: string };
    const outbox = db.prepare('SELECT status, delivery_status, last_error FROM notification_outbox').get() as {
      status: string;
      delivery_status: string;
      last_error: string;
    };
    expect(submission.status).toBe('stored');
    expect(outbox.delivery_status).toBe('held');
    expect(outbox.last_error).toBe('notify_not_released');
    expect(outbox.last_error).not.toContain('@');
  });

  it('mock でもキュー消費は held のままにし、明示した再処理だけが擬似送信する', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const db = openDatabase();
    const { env, sent } = envFor(db, { DOCUMENT_REQUEST_NOTIFY_MODE: 'mock' });
    await worker.fetch(post(valid, { 'cf-connecting-ip': '198.51.100.44' }), env);
    await worker.queue({
      messages: [{ body: sent[0], ack() {}, retry() { throw new Error('should not retry'); } }],
    } as unknown as MessageBatch<NotificationMessage>, env);
    const held = db.prepare('SELECT status, delivery_status FROM notification_outbox').get() as {
      status: string;
      delivery_status: string;
    };
    expect(held.status).toBe('pending');
    expect(held.delivery_status).toBe('held');
    const submissionId = (db.prepare('SELECT submission_id FROM submission_intake').get() as { submission_id: string }).submission_id;
    await expect(replayHeldDocumentNotice(env, submissionId)).resolves.toBe('replayed');
    expect(fetchSpy).not.toHaveBeenCalled();
    const submission = db.prepare('SELECT status FROM submission_intake').get() as { status: string };
    const outbox = db.prepare('SELECT provider_message_id, status, delivery_status FROM notification_outbox').get() as {
      provider_message_id: string;
      status: string;
      delivery_status: string;
    };
    expect(submission.status).toBe('stored');
    expect(outbox.status).toBe('sent');
    expect(outbox.delivery_status).toBe('accepted');
    expect(outbox.provider_message_id).toBe('mock');
    const text = buildDocumentRequestBody({
      name: '山田太郎',
      email: 'taro@example.com',
      company: '例株式会社',
      industry: 'medical',
      documentId: DOCUMENT_REQUEST_ID,
      consentVersion: DOCUMENT_REQUEST_CONSENT_VERSION,
      receiptId: 'COR-20261108-ABCD1234',
    });
    expect(text).toContain('7日間使えるリンクも自動のメールで送ります');
    expect(text).not.toContain('送付しました');
    expect(text).not.toContain('お送りしました');
  });

  it('hold では鍵があってもキューも再処理も送らず、復号に失敗しても行は残る', async () => {
    // 旧題は「live でも…送らず」。live の社内通知は document-notice.test.ts が担う（解放時刻つきで送る）。
    const fetchSpy = vi.fn(async () => new Response('nope', { status: 502 }));
    vi.stubGlobal('fetch', fetchSpy);
    const db = openDatabase();
    const { env, sent } = envFor(db, {
      DOCUMENT_REQUEST_NOTIFY_MODE: 'hold',
      RESEND_API_KEY: 're_test',
    });
    await worker.fetch(post(valid, { 'cf-connecting-ip': '198.51.100.45' }), env);
    let retried = false;
    await worker.queue({
      messages: [{
        body: sent[0],
        ack() {},
        retry() {
          retried = true;
        },
      }],
    } as unknown as MessageBatch<NotificationMessage>, env);
    expect(retried).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
    const submissionId = (db.prepare('SELECT submission_id FROM submission_intake').get() as { submission_id: string }).submission_id;
    await expect(replayHeldDocumentNotice(env, submissionId)).resolves.toBe('left-held');
    expect(fetchSpy).not.toHaveBeenCalled();
    db.prepare('UPDATE submission_intake SET name_ciphertext = ?').run('broken');
    const mockEnv = { ...env, DOCUMENT_REQUEST_NOTIFY_MODE: 'mock' } as Env;
    await expect(replayHeldDocumentNotice(mockEnv, submissionId)).resolves.toBe('left-held');
    const submission = db.prepare('SELECT status FROM submission_intake').get() as { status: string };
    const outbox = db.prepare('SELECT status, delivery_status FROM notification_outbox').get() as {
      status: string;
      delivery_status: string;
    };
    expect(submission.status).toBe('stored');
    expect(outbox.status).toBe('pending');
    expect(outbox.delivery_status).toBe('held');
    const count = db.prepare('SELECT COUNT(*) AS n FROM submission_intake').get() as { n: number };
    expect(count.n).toBe(1);
  });

  it('メールの大文字小文字が違っても同じ受付番号になる', async () => {
    const db = openDatabase();
    const { env } = envFor(db);
    const lower = await worker.fetch(post(valid, { 'cf-connecting-ip': '198.51.100.52' }), env);
    const upper = await worker.fetch(post(
      { ...valid, email: 'Taro@Example.COM' },
      { 'cf-connecting-ip': '198.51.100.52' },
    ), env);
    expect(lower.status).toBe(200);
    expect(upper.status).toBe(202);
    const first = await lower.json() as { receiptId: string };
    const second = await upper.json() as { receiptId: string; duplicate: boolean; status: string };
    expect(second.receiptId).toBe(first.receiptId);
    expect(second.duplicate).toBe(true);
    expect(second.status).toBe('stored');
    const count = db.prepare('SELECT COUNT(*) AS n FROM submission_intake').get() as { n: number };
    expect(count.n).toBe(1);
  });

  it('別オリジンのフォーム投稿は保存しない。同じオリジンの非JS送信は残る', async () => {
    const db = openDatabase();
    const { env } = envFor(db);
    const cross = await worker.fetch(new Request('https://cor-jp.com/api/contact/document-request', {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        origin: 'https://evil.example',
        'cf-connecting-ip': '198.51.100.53',
      },
      body: new URLSearchParams({
        name: '山田太郎',
        email: 'taro@example.com',
        company: '例株式会社',
        consent: 'yes',
        locale: 'ja',
      }),
    }), env);
    expect(cross.status).toBe(403);
    const none = db.prepare('SELECT COUNT(*) AS n FROM submission_intake').get() as { n: number };
    expect(none.n).toBe(0);
    const same = await worker.fetch(new Request('https://cor-jp.com/api/contact/document-request', {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        origin: 'https://cor-jp.com',
        'cf-connecting-ip': '198.51.100.54',
      },
      body: new URLSearchParams({
        name: '山田太郎',
        email: 'taro@example.com',
        company: '例株式会社',
        consent: 'yes',
        locale: 'ja',
      }),
    }), env);
    expect(same.status).toBe(200);
    expect(await same.text()).toContain('資料の準備ができました');
    const saved = db.prepare('SELECT COUNT(*) AS n FROM submission_intake').get() as { n: number };
    expect(saved.n).toBe(1);
  });

  it.each([
    [{ ...valid, name: ' ' }, 'name'],
    [{ ...valid, email: 'not-an-email' }, 'email'],
    [{ ...valid, consent: false }, 'consent'],
    [{ ...valid, industry: 'finance' }, 'industry'],
  ])('無効な入力 %j は 400 %s で保存しない', async (body, code) => {
    const db = openDatabase();
    const { env, sent } = envFor(db);
    const res = await worker.fetch(post(body, { 'cf-connecting-ip': '198.51.100.46' }), env);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: code });
    const count = db.prepare('SELECT COUNT(*) AS n FROM submission_intake').get() as { n: number };
    expect(count.n).toBe(0);
    expect(sent).toHaveLength(0);
  });

  it('ハニーポットは保存せず、記録したとも送ったとも書かない', async () => {
    const db = openDatabase();
    const { env } = envFor(db);
    const res = await worker.fetch(post({ ...valid, website: 'https://spam.example' }, { 'cf-connecting-ip': '198.51.100.47' }), env);
    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body.receiptId).toBeUndefined();
    expect(body.status).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain('stored');
    const count = db.prepare('SELECT COUNT(*) AS n FROM submission_intake').get() as { n: number };
    expect(count.n).toBe(0);
  });

  it('JavaScript の無いフォーム送信は HTML で受付番号を返し、メールアドレスはエコーしない', async () => {
    const db = openDatabase();
    const { env } = envFor(db);
    const res = await worker.fetch(new Request('https://cor-jp.com/api/contact/document-request', {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        origin: 'https://cor-jp.com',
        'cf-connecting-ip': '198.51.100.48',
      },
      body: new URLSearchParams({
        name: '山田太郎',
        email: 'taro@example.com',
        company: '例株式会社',
        industry: '',
        consent: 'yes',
        locale: 'ja',
      }),
    }), env);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain('資料の準備ができました');
    expect(html).toMatch(/href="\/api\/contact\/document\?t=v1\.COR-[^."]+\.cor-company-profile-ja\./);
    expect(html).toContain('COR-');
    expect(html).not.toContain('taro@example.com');
    expect(html).not.toContain('送付しました');
    expect(html).not.toContain('docs.google.com');
    const row = db.prepare('SELECT industry FROM submission_intake').get() as { industry: string };
    expect(row.industry).toBe('');
  });

  it('期限が切れた資料請求は問い合わせと同じ purge で消える', async () => {
    const db = openDatabase();
    const { env } = envFor(db);
    await worker.fetch(post(valid, { 'cf-connecting-ip': '198.51.100.49' }), env);
    db.prepare('UPDATE submission_intake SET expires_at = ?').run(1);
    await purgeExpiredData(env);
    const count = db.prepare('SELECT COUNT(*) AS n FROM submission_intake').get() as { n: number };
    expect(count.n).toBe(0);
  });

  it('どこで知ったかは空でも送れて、空で記録する', async () => {
    const db = openDatabase();
    const { env } = envFor(db);
    const res = await worker.fetch(post(valid, { 'cf-connecting-ip': '198.51.100.60' }), env);
    expect(res.status).toBe(200);
    const row = db.prepare(
      'SELECT discovery_source, discovery_other_ciphertext FROM submission_intake',
    ).get() as { discovery_source: string; discovery_other_ciphertext: string };
    expect(row.discovery_source).toBe('');
    expect(row.discovery_other_ciphertext).toBe('');
  });

  it('8 つの選択肢をそのまま記録する', async () => {
    const sources = ['x', 'linkedin', 'note', 'qiita', 'search', 'referral', 'event', 'other'];
    for (const [index, source] of sources.entries()) {
      const db = openDatabase();
      const { env } = envFor(db);
      const res = await worker.fetch(
        post({ ...valid, discoverySource: source }, { 'cf-connecting-ip': `198.51.100.${70 + index}` }),
        env,
      );
      expect(res.status).toBe(200);
      const row = db.prepare('SELECT discovery_source FROM submission_intake').get() as {
        discovery_source: string;
      };
      expect(row.discovery_source).toBe(source);
    }
  });

  it('選択肢の外は 400 discovery で弾き、記録しない', async () => {
    const db = openDatabase();
    const { env, sent } = envFor(db);
    const res = await worker.fetch(
      post({ ...valid, discoverySource: 'friend' }, { 'cf-connecting-ip': '198.51.100.61' }),
      env,
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'discovery' });
    const count = db.prepare('SELECT COUNT(*) AS n FROM submission_intake').get() as { n: number };
    expect(count.n).toBe(0);
    expect(sent).toHaveLength(0);
  });

  it('その他の自由記述は 100 文字まで記録し、101 文字は弾く', async () => {
    const db = openDatabase();
    const { env } = envFor(db);
    const text = 'あ'.repeat(100);
    const ok = await worker.fetch(
      post(
        { ...valid, discoverySource: 'other', discoveryOther: text },
        { 'cf-connecting-ip': '198.51.100.62' },
      ),
      env,
    );
    expect(ok.status).toBe(200);
    const row = db.prepare(
      'SELECT discovery_source, discovery_other_ciphertext FROM submission_intake',
    ).get() as { discovery_source: string; discovery_other_ciphertext: string };
    expect(row.discovery_source).toBe('other');
    expect(row.discovery_other_ciphertext).not.toContain(text);
    await expect(decryptText(SECRET, row.discovery_other_ciphertext)).resolves.toBe(text);

    const tooLong = await worker.fetch(
      post(
        { ...valid, email: 'long@example.com', discoverySource: 'other', discoveryOther: 'あ'.repeat(101) },
        { 'cf-connecting-ip': '198.51.100.63' },
      ),
      env,
    );
    expect(tooLong.status).toBe(400);
    expect(await tooLong.json()).toEqual({ error: 'discovery' });
    const count = db.prepare('SELECT COUNT(*) AS n FROM submission_intake').get() as { n: number };
    expect(count.n).toBe(1);
  });

  it('その他以外で送られた自由記述は捨てる', async () => {
    const db = openDatabase();
    const { env } = envFor(db);
    const res = await worker.fetch(
      post(
        { ...valid, discoverySource: 'event', discoveryOther: '会場で聞いた' },
        { 'cf-connecting-ip': '198.51.100.64' },
      ),
      env,
    );
    expect(res.status).toBe(200);
    const row = db.prepare(
      'SELECT discovery_source, discovery_other_ciphertext FROM submission_intake',
    ).get() as { discovery_source: string; discovery_other_ciphertext: string };
    expect(row.discovery_source).toBe('event');
    expect(row.discovery_other_ciphertext).toBe('');
  });

  it.each([
    ['ja', '会社名をご入力ください。'],
    ['en', 'Enter your company name.'],
  ] as const)('%s: 会社名が無い請求は保存せず、その言語で入力を求める', async (locale, message) => {
    const db = openDatabase();
    const { env } = envFor(db);
    const res = await worker.fetch(new Request('https://cor-jp.com/api/contact/document-request', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', origin: 'https://cor-jp.com', 'cf-connecting-ip': '198.51.100.77' },
      body: new URLSearchParams({ name: '山田太郎', email: 'taro@example.com', company: '  ', consent: 'yes', locale }),
    }), env);
    expect(res.status).toBe(400);
    expect(await res.text()).toContain(message);
    expect(db.prepare('SELECT COUNT(*) AS n FROM submission_intake').get()).toMatchObject({ n: 0 });
  });

  it('英語の請求には英語版の PDF を渡す', async () => {
    const { env } = envFor(openDatabase());
    const res = await worker.fetch(new Request('https://cor-jp.com/api/contact/document-request', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', origin: 'https://cor-jp.com', 'cf-connecting-ip': '198.51.100.78' },
      body: new URLSearchParams({ name: 'Taro', email: 'taro@example.com', company: 'Example Inc.', consent: 'yes', locale: 'en' }),
    }), env);
    expect(res.status).toBe(200);
    expect(await res.text()).toMatch(/href="\/api\/contact\/document\?t=v1\.COR-[^."]+\.cor-company-profile-en\./);
  });

  it('画面の文・業種・資料 URL がサイト側と一致する', () => {
    const root = resolve(__dirname, '../../../..');
    const config = readFileSync(resolve(root, 'src/config/document-request.ts'), 'utf8');
    expect(SITE_DOCUMENT_REQUEST_INDUSTRIES).toEqual(DOCUMENT_REQUEST_INDUSTRIES);
    const discovery = [...config.match(/export const DOCUMENT_REQUEST_DISCOVERY_SOURCES = \[([\s\S]*?)\] as const/)![1].matchAll(/'([^']+)'/g)].map((item) => item[1]);
    expect(discovery).toEqual(['x', 'linkedin', 'note', 'qiita', 'search', 'referral', 'event', 'other']);
    expect(config).toContain('DOCUMENT_REQUEST_DISCOVERY_OTHER_MAX = 100');
    expect(config).toContain(`'${DOCUMENT_REQUEST_CONSENT_VERSION}'`);
    expect(config).toContain(`'${DOCUMENT_REQUEST_ID}'`);
    expect(config).toContain(`TURNSTILE_ACTION = '${TURNSTILE_ACTION_DOCUMENT}'`);
    // 資料の版（#537）もサイト側と同じ値。
    expect(config).toContain(`export const DOCUMENT_REQUEST_VERSION = '${DOCUMENT_REQUEST_VERSION}';`);
    for (const locale of ['ja', 'en'] as const) {
      const json = JSON.parse(readFileSync(resolve(root, `src/i18n/locales/${locale}.json`), 'utf8')) as {
        documentRequest: DocumentRequestCopy;
      };
      // 同じ文を 2 か所に持つので、画面と Worker の全部の項目を照らす（pdfLink は画面の pdfDownload）。
      const { pdfLink, ...shared } = DOCUMENT_REQUEST_COPY[locale];
      expect(json.documentRequest).toMatchObject(shared);
      expect((json.documentRequest as unknown as { pdfDownload: string }).pdfDownload).toBe(pdfLink);
      expect(JSON.stringify(json.documentRequest)).not.toMatch(/請求を記録|送っていません|送ったことにはなりません|were not sent|has not been sent/);
      expect(json.documentRequest.success).not.toMatch(/送付しました|already sent/i);
    }
  });
});

import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../index';
import { sendInquiryDigest } from '../inquiry-digest';
import { resetRateLimits } from '../security';
import type { Env, NotificationMessage } from '../types';

const RECEIVED = new Date('2026-12-23T15:00:00+09:00');
const NEXT_MORNING = Date.parse('2026-12-24T09:05:00+09:00') / 1000;
const SALES = '弊社では営業代行サービスを提供しております。貴社の売上に貢献できると考え、ご提案させていただきたくご連絡しました。';
const SPAM = 'Buy backlinks now https://a.example https://b.example https://c.example';
const GENUINE = '図面を社内で探せるようにしたいです。';

function asD1(db: DatabaseSync): D1Database {
  const statement = (sql: string, bindings: SQLInputValue[]) => ({
    sql,
    bindings,
    first: async () => db.prepare(sql).get(...bindings) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...bindings) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...bindings).changes) } }),
  });
  return {
    prepare: (sql: string) => ({ bind: (...bindings: SQLInputValue[]) => statement(sql, bindings) }),
    async batch(items: Array<{ sql: string; bindings: SQLInputValue[] }>) {
      for (const item of items) db.prepare(item.sql).run(...item.bindings);
      return [];
    },
  } as unknown as D1Database;
}

function setup() {
  const db = new DatabaseSync(':memory:');
  const dir = resolve(__dirname, '../../migrations');
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.sql')).sort()) {
    db.exec(readFileSync(resolve(dir, file), 'utf8'));
  }
  const queued: NotificationMessage[] = [];
  const mails: Array<{ to: string; subject: string; text: string; reply_to?: string; key?: string }> = [];
  const state = { failMail: false };
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    if (state.failMail) return new Response('no', { status: 500 });
    const headers = init.headers as Record<string, string>;
    mails.push({ ...JSON.parse(String(init.body)), key: headers['Idempotency-Key'] });
    return new Response(JSON.stringify({ id: `re_${mails.length}` }), { status: 200 });
  }));
  const env = {
    RESEND_API_KEY: 're_test',
    CONTACT_TO_EMAIL: 'inbox@example.com',
    CONTACT_FROM_EMAIL: 'noreply@example.com',
    PII_ENCRYPTION_KEY: 'storage-secret',
    PII_HMAC_KEY: 'hmac-secret',
    DB: asD1(db),
    CONTACT_NOTIFICATIONS: { send: async (message: NotificationMessage) => { queued.push(message); } },
  } as unknown as Env;
  let count = 0;
  const submit = async (message: string, extra: Record<string, unknown> = {}) => {
    count += 1;
    const response = await worker.fetch(new Request('https://cor-jp.com/api/contact/submit', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://cor-jp.com', 'cf-connecting-ip': `198.51.100.${count}` },
      body: JSON.stringify({ name: '山田太郎', email: `sender${count}@example.com`, message, ...extra }),
    }), env);
    expect(response.status).toBe(200);
    return (await response.json() as { receiptId: string }).receiptId;
  };
  const drain = async () => {
    const messages = queued.splice(0).map((body) => ({ body, ack: vi.fn(), retry: vi.fn() }));
    await worker.queue({ messages } as unknown as MessageBatch<NotificationMessage>, env);
  };
  const outbox = () => db.prepare(
    "SELECT status, delivery_status FROM notification_outbox WHERE message_type='internal' ORDER BY rowid",
  ).all().map((row) => ({ ...row }));
  return { db, env, mails, state, submit, drain, outbox };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(RECEIVED);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetRateLimits();
});

describe('営業らしい連絡のまとめ', () => {
  it('相談はすぐ知らせ、売り込みは翌朝の1通にまとめる。受付確認はどちらにも送る', async () => {
    const { env, mails, submit, drain, outbox } = setup();
    await submit(GENUINE);
    const sales = await submit(SALES);
    const spam = await submit(SPAM);
    await drain();

    const internal = mails.filter((mail) => mail.to === 'inbox@example.com');
    expect(internal).toHaveLength(1);
    expect(internal[0].text).toContain(GENUINE);
    expect(mails).toHaveLength(4);

    // その日のうちは送らない。
    expect(await sendInquiryDigest(env, RECEIVED.getTime() / 1000 + 3600)).toBe(0);
    expect(await sendInquiryDigest(env, NEXT_MORNING)).toBe(2);
    const digest = mails.at(-1)!;
    expect(digest.subject).toBe('[お問い合わせのまとめ] 営業らしい連絡 1件、無差別な宣伝 1件');
    expect(digest.reply_to).toBeUndefined();
    for (const part of [sales, spam, SALES, SPAM, 'sender2@example.com', '売り込みの決まり文句']) {
      expect(digest.text).toContain(part);
    }
    expect(digest.text).not.toContain(GENUINE);
    expect(digest.key).toMatch(/^cor-inquiry-digest\/[0-9a-f]{48}$/);
    expect(outbox().every((row) => row.status === 'sent')).toBe(true);
    expect(await sendInquiryDigest(env, NEXT_MORNING + 900)).toBe(0);
  });

  it('同じ送信の再送でも、すぐの知らせに変わらない', async () => {
    const { mails, submit, drain } = setup();
    const extra = { idempotencyKey: 'retry-key' };
    expect(await submit(SALES, extra)).toBe(await submit(SALES, extra));
    await drain();
    expect(mails.filter((mail) => mail.to === 'inbox@example.com')).toHaveLength(0);
  });

  it('送信に失敗したら、次の回に同じ鍵で送り直す', async () => {
    const { env, mails, state, submit, outbox } = setup();
    await submit(SALES);
    state.failMail = true;
    expect(await sendInquiryDigest(env, NEXT_MORNING)).toBe(0);
    expect(outbox()).toEqual([{ status: 'pending', delivery_status: 'digest' }]);
    state.failMail = false;
    expect(await sendInquiryDigest(env, NEXT_MORNING + 900)).toBe(1);
    expect(mails).toHaveLength(1);
  });

  it('途中で止まった行は1時間後に拾い直す', async () => {
    const { db, env, submit } = setup();
    await submit(SALES);
    db.prepare("UPDATE notification_outbox SET status='processing', updated_at=? WHERE message_type='internal'").run(NEXT_MORNING);
    expect(await sendInquiryDigest(env, NEXT_MORNING + 900)).toBe(0);
    expect(await sendInquiryDigest(env, NEXT_MORNING + 3700)).toBe(1);
  });

  it('復号できない行があっても、受付番号は知らせる', async () => {
    const { db, env, mails, submit } = setup();
    const receipt = await submit(SALES);
    db.exec("UPDATE submission_intake SET message_ciphertext='broken'");
    expect(await sendInquiryDigest(env, NEXT_MORNING)).toBe(1);
    expect(mails.at(-1)!.text).toContain(receipt);
    expect(mails.at(-1)!.text).toContain('内容を読み出せませんでした');
  });

  it('ブラウザが送った分類では仕分けない。監査の記録に本文を残さない', async () => {
    const { db, submit, outbox } = setup();
    await submit(GENUINE, { classification: 'spam' });
    expect(outbox()).toEqual([{ status: 'pending', delivery_status: 'queued' }]);
    const metadata = String(db.prepare("SELECT metadata_json AS m FROM audit_events WHERE event_type='submission_queued'").get()!.m);
    expect(JSON.parse(metadata)).toMatchObject({ triage: 'immediate', reasons: [] });
    expect(metadata).not.toContain('図面');
  });

  it('同じ文面は3件目からまとめへ回す', async () => {
    const { submit, outbox } = setup();
    for (let i = 0; i < 3; i += 1) await submit('よろしくお願いします');
    expect(outbox().map((row) => row.delivery_status)).toEqual(['queued', 'queued', 'digest']);
  });
});

// 資料を請求した方への自動返信。実メール・実 D1・実 Turnstile は使わない。
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../index';
import { APPLICANT_MAIL_RETRY_SECONDS } from '../document-mail';
import { DOCUMENT_MAIL_LINK_TTL_SECONDS } from '../document-link';
import { resetRateLimits } from '../security';
import type { Env } from '../types';
import { envFor, openDatabase, post, row, valid } from './document-test-kit';

const NOW = new Date('2026-12-23T06:00:00Z');
type Mail = { from: string; to: string; subject: string; text: string; reply_to?: string; cc?: string[] };
let mails: Array<{ body: Mail; key: string }>;
let failing: boolean;
let human: Record<string, unknown>;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  mails = [];
  failing = false;
  human = { success: true, action: 'document-request', hostname: 'cor-jp.com' };
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    if (url.startsWith('https://challenges.cloudflare.com/')) return Response.json(human);
    expect(url).toBe('https://api.resend.com/emails');
    mails.push({ body: JSON.parse(String(init.body)), key: new Headers(init.headers).get('Idempotency-Key') ?? '' });
    return failing ? new Response('{}', { status: 500 }) : Response.json({ id: `re_${mails.length}` });
  }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetRateLimits();
});

function setup(extra: Record<string, unknown> = {}) {
  const db = openDatabase();
  const { env } = envFor(db, { RESEND_API_KEY: 're_test', TURNSTILE_SECRET: 'turnstile-secret', ...extra });
  return { db, env };
}
const token = (n: number) => n.toString(16).padStart(32, '0');
async function request(env: Env, extra: Record<string, unknown> = {}) {
  const res = await worker.fetch(post({ ...valid, formToken: token(1), turnstileToken: 'ok', ...extra }), env);
  return await res.json() as { ok: boolean; receiptId: string; downloadUrl: string | null; mail: boolean };
}
const state = (db: DatabaseSync) => row<Record<string, unknown>>(db, 'SELECT * FROM document_applicant_mail');
const linkIn = (mail: Mail) => new URL(mail.text.split('\n').find((line) => line.startsWith('https://cor-jp.com/api/'))!);
const downloads = (db: DatabaseSync) => row<{ download_count: number }>(db, 'SELECT download_count FROM submission_intake').download_count;
const tick = (env: Env) => worker.scheduled({} as ScheduledEvent, env);
const advance = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000);

describe('申込者への自動返信', () => {
  it.each([
    ['ja', '【Cor.】ご請求の資料：会社紹介資料', '%PDF-ja', '下のボタンを押すと'],
    ['en', 'Your document from Cor.Inc.: Company profile', '%PDF-en', 'Press the button below'],
  ])('%s: リンクは確認ページを開き、ボタンの POST で PDF を渡す', async (locale, subject, pdf, lead) => {
    const { db, env } = setup();
    const result = await request(env, { locale });
    expect(result.mail).toBe(true);
    expect(mails).toHaveLength(1);
    const { body } = mails[0];
    expect(body).toMatchObject({ to: valid.email, from: 'noreply@cor-jp.com', reply_to: 'info@cor-jp.com', subject });
    expect(body.cc).toBeUndefined();
    expect(body.text).toContain(result.receiptId);
    for (const typed of [valid.name, valid.company, valid.email]) expect(body.text + body.subject).not.toContain(typed);

    const page = await worker.fetch(new Request(linkIn(body)), env);
    expect(page.status).toBe(200);
    expect(page.headers.get('cache-control')).toBe('private, no-store');
    expect(page.headers.get('referrer-policy')).toBe('no-referrer');
    const html = await page.text();
    expect(html).toContain(lead);
    expect(html).toContain('<form method="post">');
    expect(html).not.toContain('<script');
    expect(downloads(db)).toBe(0);

    // no-referrer のページからの POST は、ブラウザが Origin を null にする。
    const file = await worker.fetch(new Request(linkIn(body), { method: 'POST', headers: { origin: 'null' } }), env);
    expect(await file.text()).toBe(pdf);
    expect(file.headers.get('cache-control')).toBe('private, no-store');
    expect(downloads(db)).toBe(1);
    expect(state(db)).toMatchObject({ state: 'sent', attempts: 1 });
    expect(JSON.stringify(state(db))).not.toContain(valid.email);
  });

  it('7 日を過ぎると使えない', async () => {
    const { env } = setup();
    await request(env);
    advance(DOCUMENT_MAIL_LINK_TTL_SECONDS - 1);
    expect((await worker.fetch(new Request(linkIn(mails[0].body)), env)).status).toBe(200);
    advance(1);
    for (const method of ['GET', 'POST']) {
      expect((await worker.fetch(new Request(linkIn(mails[0].body), { method }), env)).status).toBe(410);
    }
  });

  it('鍵の用途は書き換えられず、画面の鍵は POST で使えない', async () => {
    const { env } = setup();
    const { downloadUrl } = await request(env);
    const url = linkIn(mails[0].body);
    url.searchParams.set('t', url.searchParams.get('t')!.replace(/^m1/, 'v1'));
    expect((await worker.fetch(new Request(url), env)).status).toBe(404);
    expect((await worker.fetch(new Request(`https://cor-jp.com${downloadUrl}`, { method: 'POST' }), env)).status).toBe(404);
  });

  it.each([
    ['トークンが無い', { turnstileToken: undefined }, {}, {}],
    ['確認に落ちた', {}, { success: false }, {}],
    ['別の入口のトークン', {}, { action: 'contact-submit' }, {}],
    ['Turnstile が未設定', {}, {}, { TURNSTILE_SECRET: '' }],
    ['メールの設定が無い', {}, {}, { RESEND_API_KEY: '' }],
    ['署名の値が無い', {}, {}, { DOCUMENT_LINK_SECRET: undefined }],
  ])('%sときは、受付だけして送らない', async (_label, payload, verdict, extra) => {
    const { db, env } = setup(extra);
    Object.assign(human, verdict);
    expect(await request(env, payload)).toMatchObject({ ok: true, mail: false });
    expect(mails).toHaveLength(0);
    expect(state(db)).toBeUndefined();
  });

  it('表が無い間も、受付と定期実行は止まらない', async () => {
    const { db, env } = setup();
    db.exec('DROP TABLE document_applicant_mail');
    expect(await request(env)).toMatchObject({ ok: true, mail: false, downloadUrl: expect.any(String) });
    await tick(env);
    expect(mails).toHaveLength(0);
  });

  it('同じ宛先へは 24 時間に 1 通。別の言語の資料は別に数える', async () => {
    const { env } = setup();
    await request(env);
    expect((await request(env)).mail).toBe(false);
    expect((await request(env, { formToken: token(2), email: valid.email.toUpperCase() })).mail).toBe(false);
    expect((await request(env, { formToken: token(3), locale: 'en' })).mail).toBe(true);
    advance(24 * 60 * 60);
    expect((await request(env, { formToken: token(4) })).mail).toBe(true);
    expect(mails).toHaveLength(3);
  });

  it('失敗したら 15 分後に同じ本文で 1 回だけ送り直し、だめなら failed を残す', async () => {
    const { db, env } = setup();
    failing = true;
    expect((await request(env)).mail).toBe(true);
    expect(state(db)).toMatchObject({ state: 'pending', attempts: 1 });
    await tick(env);
    expect(mails).toHaveLength(1);
    advance(APPLICANT_MAIL_RETRY_SECONDS);
    await tick(env);
    expect(mails).toHaveLength(2);
    expect(mails[1]).toEqual(mails[0]);
    expect(state(db)).toMatchObject({ state: 'failed', attempts: 2 });
    advance(APPLICANT_MAIL_RETRY_SECONDS);
    await tick(env);
    expect(mails).toHaveLength(2);
  });

  it('保存期間を過ぎた控えを消す', async () => {
    const { db, env } = setup();
    await request(env);
    advance(91 * 24 * 60 * 60);
    await tick(env);
    expect(state(db)).toBeUndefined();
  });
});

// 資料の期限つきリンク（ADR-0025 の 2026-12-23 の改訂）。実 R2・実 D1 は使わない。
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../index';
import { DOCUMENT_LINK_MAX_DOWNLOADS, DOCUMENT_LINK_TTL_SECONDS, signDocumentLink } from '../document-link';
import { resetRateLimits } from '../security';
import type { Env } from '../types';
import { documentBucket, envFor, openDatabase, post, row, valid } from './document-test-kit';

const NOW = new Date('2026-12-23T06:00:00Z');

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
  resetRateLimits();
  vi.restoreAllMocks();
});

const open = (env: Env, path: string, init?: RequestInit) => worker.fetch(new Request(`https://cor-jp.com${path}`, init), env);
const record = (db: DatabaseSync) => row<{ downloaded_at: number | null; download_count: number }>(db, 'SELECT downloaded_at, download_count FROM submission_intake');

async function request(env: Env, extra: Record<string, unknown> = {}) {
  const res = await worker.fetch(post({ ...valid, ...extra }), env);
  return await res.json() as { ok: boolean; receiptId: string; downloadUrl: string | null; duplicate: boolean };
}

function expectPrivateHeaders(res: Response) {
  expect(res.headers.get('cache-control')).toBe('private, no-store');
  expect(res.headers.get('referrer-policy')).toBe('no-referrer');
  expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
  expect(res.headers.get('x-content-type-options')).toBe('nosniff');
}

describe('資料の期限つきリンク', () => {
  it.each([
    ['ja', 'cor-company-profile-ja', '%PDF-ja'],
    ['en', 'cor-company-profile-en', '%PDF-en'],
  ])('%s の受付のあとに、その言語の PDF を渡し、取得を記録する', async (locale, slug, content) => {
    const db = openDatabase();
    const { env } = envFor(db);
    const { downloadUrl } = await request(env, { locale });
    expect(record(db)).toEqual({ downloaded_at: null, download_count: 0 });
    const res = await open(env, downloadUrl!);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('content-disposition')).toBe(`attachment; filename="${slug}.pdf"`);
    expectPrivateHeaders(res);
    expect(await res.text()).toBe(content);
    expect(record(db)).toEqual({ downloaded_at: NOW.getTime() / 1000, download_count: 1 });
  });

  it('URL には受付番号だけを入れ、名前・会社名・メールは入れない', async () => {
    const { env } = envFor(openDatabase());
    const { downloadUrl, receiptId } = await request(env);
    const decoded = decodeURIComponent(downloadUrl!);
    expect(decoded).toContain(receiptId);
    for (const value of [valid.name, valid.company, valid.email]) expect(decoded).not.toContain(value);
  });

  it('同じ内容の再送でも、使えるリンクを返す', async () => {
    const { env } = envFor(openDatabase());
    await request(env);
    const second = await request(env);
    expect(second.duplicate).toBe(true);
    expect((await open(env, second.downloadUrl!)).status).toBe(200);
  });

  it('1 時間を過ぎると、その言語で入力し直す案内を返し、取得に数えない', async () => {
    const db = openDatabase();
    const { env } = envFor(db);
    const { downloadUrl } = await request(env, { locale: 'en' });
    vi.setSystemTime(NOW.getTime() + DOCUMENT_LINK_TTL_SECONDS * 1000);
    const res = await open(env, downloadUrl!);
    expect(res.status).toBe(410);
    expectPrivateHeaders(res);
    const html = await res.text();
    expect(html).toContain('This link is no longer valid.');
    expect(html).toContain('href="/en/contact/materials/"');
    expect(record(db).download_count).toBe(0);
  });

  it('上限の回数まで渡し、並行して開かれても超えない', async () => {
    const db = openDatabase();
    const { env } = envFor(db);
    const { downloadUrl } = await request(env);
    const statuses = await Promise.all(
      Array.from({ length: DOCUMENT_LINK_MAX_DOWNLOADS + 3 }, async () => (await open(env, downloadUrl!)).status),
    );
    expect(statuses.filter((status) => status === 200)).toHaveLength(DOCUMENT_LINK_MAX_DOWNLOADS);
    expect(statuses.filter((status) => status === 410)).toHaveLength(3);
    expect(record(db).download_count).toBe(DOCUMENT_LINK_MAX_DOWNLOADS);
  });

  it('書き換えた鍵、別の値で署名した鍵、鍵なしでは開けない', async () => {
    const db = openDatabase();
    const { env } = envFor(db);
    const { downloadUrl, receiptId } = await request(env);
    const expiresAt = NOW.getTime() / 1000 + 600;
    const forged = await signDocumentLink('another-secret-value-that-is-long-enough', { usage: 'screen', receiptId, slug: 'cor-company-profile-ja', expiresAt });
    const key = new URL(downloadUrl!, 'https://cor-jp.com').searchParams.get('t')!;
    const [version, receipt, slug, expires, signature] = key.split('.');
    const tampered = [
      forged,
      [version, receipt, 'cor-company-profile-en', expires, signature].join('.'),
      [version, receipt, 'grift-pitch-deck-ja', expires, signature].join('.'),
      [version, receipt, slug, String(Number(expires) + 1), signature].join('.'),
      [version, 'COR-20260101-00000000', slug, expires, signature].join('.'),
      [version, receipt, slug, expires, ''].join('.'),
      `${key}.x`,
      'x'.repeat(5000),
      '',
    ];
    for (const value of tampered) {
      const res = await open(env, `/api/contact/document?t=${encodeURIComponent(value)}`);
      expect(res.status, value.slice(0, 80)).toBe(404);
      expectPrivateHeaders(res);
    }
    expect((await open(env, '/api/contact/document')).status).toBe(404);
    expect(record(db).download_count).toBe(0);
  });

  it('受付の記録が消えたあとは、期限内の鍵でも渡さない', async () => {
    const db = openDatabase();
    const { env } = envFor(db);
    const { downloadUrl } = await request(env);
    db.exec("UPDATE submission_intake SET request_kind = 'contact'");
    expect((await open(env, downloadUrl!)).status).toBe(410);
  });

  it('PDF が置かれていないときは 503 を返し、取得に数えない', async () => {
    const db = openDatabase();
    const { env } = envFor(db, { DOCUMENTS: documentBucket({}) });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { downloadUrl } = await request(env);
    const res = await open(env, downloadUrl!);
    expect(res.status).toBe(503);
    expectPrivateHeaders(res);
    expect(await res.text()).toContain('資料を表示できませんでした');
    expect(log).toHaveBeenCalledWith('contact-chat:document_download_unavailable');
    expect(record(db).download_count).toBe(0);
  });

  it.each([
    ['R2 が無い', { DOCUMENTS: undefined }],
    ['署名の値が無い', { DOCUMENT_LINK_SECRET: undefined }],
    ['署名の値が短い', { DOCUMENT_LINK_SECRET: 'short' }],
  ])('%sときも受付は残し、リンクは渡さない', async (_label, extra) => {
    const db = openDatabase();
    const { env } = envFor(db, extra);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const body = await request(env);
    expect(body).toMatchObject({ ok: true, downloadUrl: null });
    expect(log).toHaveBeenCalledWith('contact-chat:document_link_unavailable');
    expect(row<{ n: number }>(db, 'SELECT COUNT(*) AS n FROM submission_intake').n).toBe(1);
  });

  it('おとり欄に入力があった送信には、リンクを返さない', async () => {
    const { env } = envFor(openDatabase());
    const res = await worker.fetch(post({ ...valid, website: 'https://spam.example' }), env);
    expect(await res.text()).not.toContain('/api/contact/document?t=');
  });

  it('GET 以外では渡さない', async () => {
    const { env } = envFor(openDatabase());
    const { downloadUrl } = await request(env);
    const res = await open(env, downloadUrl!, { method: 'POST', headers: { origin: 'https://cor-jp.com' } });
    expect(res.status).toBe(404);
  });
});

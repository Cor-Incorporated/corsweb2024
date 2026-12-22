/**
 * 資料請求フォームの受付 → 控え（document_notice）→ 送り役 → Slack の代わりの受け口、までの試験。
 * 送り役は本物のコードを binding で呼び、Slack への fetch だけを差し替える。本物の Slack へは出ない。
 */
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DOCUMENT_NOTICE_FIRST_RETRY_SECONDS,
  DOCUMENT_NOTICE_INTAKE_LABEL,
  DOCUMENT_NOTICE_SLACK_RELAY_URL,
  purgeExpiredDocumentNotices,
} from '../document-notice-slack';
import { DOCUMENT_REQUEST_ID } from '../document-request';
import { DOCUMENT_TITLES, INTAKE_LABEL } from '../../../notice-slack-relay/src/schema';
import { handleRelayRequest } from '../../../notice-slack-relay/src/relay';
import { RETRY_DELAYS_SECONDS } from '../../../notice-slack-relay/src/retry';
import { stubSlack, TEST_RELAY_SECRET, testEnv } from '../../../notice-slack-relay/src/__tests__/test-kit';
import type { DocumentNoticeSlackRelayBinding, Env } from '../types';
import { resetRateLimits } from '../security';
import { createTestExecutionContext } from './test-execution-context';
import { envFor, openDatabase, post, runCron, valid } from './document-test-kit';
import worker from '../index';

const input = { ...valid, pagePath: '/industries/manufacturing/', formToken: 'a'.repeat(32) };

type NoticeRow = { receipt_id: string; state: string; attempts: number; next_attempt_at: number; last_error: string; meta_json: string; created_at: number };

afterEach(() => {
  resetRateLimits();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const relayBinding: DocumentNoticeSlackRelayBinding = {
  fetch: async (url, init) => handleRelayRequest(new Request(url as string, init), testEnv()),
};

function slackEnv(db: DatabaseSync, relay: DocumentNoticeSlackRelayBinding = relayBinding): Env {
  return envFor(db, {
    DOCUMENT_REQUEST_NOTICE_SLACK_MODE: 'intake',
    DOCUMENT_REQUEST_NOTICE_SLACK_RELAY: relay,
    DOCUMENT_REQUEST_NOTICE_SLACK_RELAY_SECRET: TEST_RELAY_SECRET,
  }).env;
}

async function submit(env: Env, body: Record<string, unknown> = input): Promise<{ status: number; receiptId: string }> {
  const ctx = createTestExecutionContext();
  const response = await worker.fetch(post(body), env, ctx);
  await ctx.drainBackground();
  return { status: response.status, receiptId: ((await response.json()) as { receiptId: string }).receiptId };
}

const notices = (db: DatabaseSync) => db.prepare('SELECT * FROM document_notice').all() as unknown as NoticeRow[];

describe('資料請求の Slack 通知（受付の時点）', () => {
  it('送り役と、ラベル・資料・最初の再送までの時間がそろっている', () => {
    expect(DOCUMENT_NOTICE_INTAKE_LABEL).toBe(INTAKE_LABEL);
    expect(DOCUMENT_TITLES['cor-jp.com']).toHaveProperty(DOCUMENT_REQUEST_ID);
    expect(DOCUMENT_NOTICE_FIRST_RETRY_SECONDS).toBe(RETRY_DELAYS_SECONDS[0]);
  });

  it('既定（env 未設定）は、控えも作らず、送り役も呼ばない', async () => {
    const slack = stubSlack();
    const db = openDatabase();
    expect((await submit(envFor(db).env)).status).toBe(200);
    expect(notices(db)).toEqual([]);
    expect(slack.calls).toEqual([]);
  });

  it('会社名・来たページ・受付番号が届き、氏名とメールアドレスは出ない', async () => {
    const slack = stubSlack();
    const db = openDatabase();
    const { receiptId } = await submit(slackEnv(db));
    expect(slack.calls).toHaveLength(1);
    const { text } = JSON.parse(slack.calls[0]!.body) as { text: string };
    expect(text).toContain('【資料請求】会社紹介資料（日本語）');
    expect(text).toContain('会社：例株式会社');
    expect(text).toContain('来たページ：/industries/manufacturing/');
    expect(text).toContain(receiptId);
    expect(slack.calls[0]!.body).not.toMatch(/山田太郎|taro@example\.com/);
    expect(notices(db)).toMatchObject([{ receipt_id: receiptId, state: 'sent', attempts: 0 }]);
  });

  it('控えに会社名・氏名・メールアドレスを残さない', async () => {
    stubSlack();
    const db = openDatabase();
    await submit(slackEnv(db));
    expect(JSON.stringify(notices(db))).not.toMatch(/例株式会社|山田太郎|taro@example\.com/);
    expect(JSON.parse(notices(db)[0]!.meta_json)).toEqual({
      document: DOCUMENT_REQUEST_ID,
      locale: 'ja',
      role: '',
      purpose: '',
      entryPath: '/industries/manufacturing/',
      requestedAt: expect.any(Number),
    });
  });

  it('会社名の <!channel> は、ただの文字になる', async () => {
    const slack = stubSlack();
    const db = openDatabase();
    await submit(slackEnv(db), { ...input, company: '<!channel> @here <https://evil.example|契約書>' });
    const { text } = JSON.parse(slack.calls[0]!.body) as { text: string };
    expect(text).not.toMatch(/[<>@]|https:\/\//);
    expect(text).toContain('&lt;!channel&gt;');
  });

  it('送るのは応答のあと。控えは応答の前に残っている', async () => {
    const slack = stubSlack();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const db = openDatabase();
    const env = slackEnv(db, { fetch: async (url, init) => { await gate; return relayBinding.fetch(url, init); } });
    const ctx = createTestExecutionContext();
    const response = await worker.fetch(post(input), env, ctx);
    expect(response.status).toBe(200);
    expect(slack.calls).toHaveLength(0);
    expect(notices(db)).toMatchObject([{ state: 'pending', attempts: 0 }]);
    release();
    await ctx.drainBackground();
    expect(notices(db)).toMatchObject([{ state: 'sent' }]);
  });

  it.each([
    ['500', { status: 500, body: 'error' }, 'slack_delivery_failed'],
    ['打ち切り', { throwTimeout: true }, 'slack_timeout'],
    ['429', { status: 429 }, 'slack_rate_limited'],
  ])('受け口が %s なら、受付は成功のまま、控えに残して 15 分後に送り直す', async (_name, options, error) => {
    stubSlack(options);
    const db = openDatabase();
    const before = Math.floor(Date.now() / 1000);
    expect((await submit(slackEnv(db))).status).toBe(200);
    const [row] = notices(db);
    expect(row).toMatchObject({ state: 'pending', attempts: 1, last_error: error });
    expect(row!.next_attempt_at).toBeGreaterThanOrEqual(before + DOCUMENT_NOTICE_FIRST_RETRY_SECONDS);
  });

  it('送り役を呼べなくても、受付は成功のまま控えに残る', async () => {
    const db = openDatabase();
    const env = slackEnv(db, { fetch: async () => { throw new Error('binding down'); } });
    expect((await submit(env)).status).toBe(200);
    expect(notices(db)).toMatchObject([{ state: 'pending', attempts: 1, last_error: 'relay_unreachable' }]);
  });

  it('同じ申込みの送り直しでは、2 通目を送らない', async () => {
    const slack = stubSlack();
    const db = openDatabase();
    const env = slackEnv(db);
    const first = await submit(env);
    const second = await submit(env);
    expect(second).toEqual({ status: 202, receiptId: first.receiptId });
    expect(slack.calls).toHaveLength(1);
    expect(notices(db)).toHaveLength(1);
  });

  it('控えの表がまだ無くても、受付と通知は通る', async () => {
    const slack = stubSlack();
    const db = openDatabase();
    db.exec('DROP TABLE document_notice');
    expect((await submit(slackEnv(db))).status).toBe(200);
    expect(slack.calls).toHaveLength(1);
  });

  it('宛先は送り役の内部 URL だけ', async () => {
    stubSlack();
    const seen: string[] = [];
    const db = openDatabase();
    await submit(slackEnv(db, { fetch: async (url, init) => { seen.push(String(url)); return relayBinding.fetch(url, init); } }));
    expect(seen).toEqual([DOCUMENT_NOTICE_SLACK_RELAY_URL]);
  });

  it('90 日を過ぎた控えを消し、期限内の控えは残す', async () => {
    const db = openDatabase();
    const now = Math.floor(Date.now() / 1000);
    const insert = db.prepare('INSERT INTO document_notice (receipt_id, next_attempt_at, created_at) VALUES (?, 0, ?)');
    insert.run('COR-20260901-AAAAAAAA', now - 91 * 86400);
    insert.run('COR-20261221-BBBBBBBB', now - 86400);
    await runCron(envFor(db).env);
    expect(notices(db).map((row) => row.receipt_id)).toEqual(['COR-20261221-BBBBBBBB']);
  });

  it('控えの表が無い環境の定期実行は、失敗を記録しない', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const db = openDatabase();
    db.exec('DROP TABLE document_notice');
    await purgeExpiredDocumentNotices(envFor(db).env, 1);
    expect(error).not.toHaveBeenCalled();
  });
});

/**
 * #524 R15: 実フォーム受付 → D1 保存後に同一 receiptId を intake Slack へ（既定 OFF、fixture のみ）。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as intakeSlack from '../document-notice-slack';
import {
  DOCUMENT_NOTICE_INTAKE_DOCUMENT_ID,
  DOCUMENT_NOTICE_SLACK_RELAY_URL,
  RETIRED_SYNTHETIC_RECEIPT_ID,
  scheduleDocumentNoticeIntakeSlack,
} from '../document-notice-slack';
import { attemptDocumentNoticeIntakeSlack } from '../document-notice-slack';
import { d1SyntheticClaimGetState } from '../document-notice-slack-claim-d1';
import { DOCUMENT_INTAKE_DOCUMENT_ID } from '../../../notice-slack-relay/src/schema';
import { handleRelayRequest } from '../../../notice-slack-relay/src/relay';
import { stubSlack, TEST_RELAY_SECRET, testEnv } from '../../../notice-slack-relay/src/__tests__/test-kit';
import type { DocumentNoticeSlackRelayBinding, Env } from '../types';
import { resetRateLimits } from '../security';
import { createTestExecutionContext } from './test-execution-context';
import { deliver, envFor, openDatabase, post, stubResend, valid } from './document-test-kit';
import worker from '../index';

const SECRET = TEST_RELAY_SECRET;

afterEach(() => {
  resetRateLimits();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function createRelayServiceBinding(): DocumentNoticeSlackRelayBinding {
  return {
    fetch: async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      return handleRelayRequest(new Request(url, init), testEnv());
    },
  };
}

function intakeSlackEnv(db: ReturnType<typeof openDatabase>, binding: DocumentNoticeSlackRelayBinding): Env {
  const base = envFor(db);
  return {
    ...base.env,
    DOCUMENT_REQUEST_NOTICE_SLACK_MODE: 'intake',
    DOCUMENT_REQUEST_NOTICE_SLACK_RELAY: binding,
    DOCUMENT_REQUEST_NOTICE_SLACK_RELAY_SECRET: SECRET,
  };
}

async function waitForClaim(
  env: Env,
  receiptId: string,
  state: 'delivered' | 'ambiguous_hold',
): Promise<void> {
  await vi.waitFor(
    async () => {
      const current = await d1SyntheticClaimGetState(env, receiptId);
      expect(current).not.toBe('unclaimed');
      expect(current).toBe(state);
    },
    { timeout: 5_000, interval: 20 },
  );
}

describe('資料請求 intake Slack (R15)', () => {
  it('パリティ: 資料種別 ID', () => {
    expect(DOCUMENT_NOTICE_INTAKE_DOCUMENT_ID).toBe(DOCUMENT_INTAKE_DOCUMENT_ID);
  });

  it('env 未設定は disabled（フォーム応答は従来どおり）', async () => {
    stubResend();
    const db = openDatabase();
    const { env, queue } = envFor(db);
    const res = await worker.fetch(post(valid), env);
    const body = (await res.json()) as { receiptId: string; notification: string };
    expect(body.notification).toBe('queued');
    await deliver(env, queue.sent[0]!);
    expect(await attemptDocumentNoticeIntakeSlack(env, body.receiptId, DOCUMENT_NOTICE_INTAKE_DOCUMENT_ID)).toBe(
      'disabled',
    );
    expect(await d1SyntheticClaimGetState(env, body.receiptId)).toBe('unclaimed');
  });

  it('waitUntil: 応答は binding 完了前に返り、背景で delivered になる', async () => {
    const slack = stubSlack();
    let releaseRelay!: () => void;
    const relayGate = new Promise<void>((resolve) => {
      releaseRelay = resolve;
    });
    const binding: DocumentNoticeSlackRelayBinding = {
      fetch: async (input, init) => {
        await relayGate;
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        return handleRelayRequest(new Request(url, init), testEnv());
      },
    };
    const db = openDatabase();
    const env = intakeSlackEnv(db, binding);
    const ctx = createTestExecutionContext();
    const res = await worker.fetch(post(valid), env, ctx);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { receiptId: string };
    expect(await d1SyntheticClaimGetState(env, body.receiptId)).toBe('in_flight');
    expect(slack.calls).toHaveLength(0);
    releaseRelay();
    await ctx.drainBackground();
    await waitForClaim(env, body.receiptId, 'delivered');
  });

  it('waitUntil: attempt の reject は握りつぶす', async () => {
    const ctx = createTestExecutionContext();
    vi.spyOn(intakeSlack, 'attemptDocumentNoticeIntakeSlack').mockRejectedValueOnce(new Error('simulated'));
    scheduleDocumentNoticeIntakeSlack(ctx, {} as Env, 'COR-20261221-11111111', DOCUMENT_NOTICE_INTAKE_DOCUMENT_ID);
    await expect(ctx.drainBackground()).resolves.toBeUndefined();
  });

  it('POST /api/contact/document-request 後に同一 receiptId で 1 回 delivered', async () => {
    stubSlack();
    const db = openDatabase();
    const env = intakeSlackEnv(db, createRelayServiceBinding());
    const ctx = createTestExecutionContext();
    const res = await worker.fetch(post(valid), env, ctx);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { receiptId: string };
    await ctx.drainBackground();
    await waitForClaim(env, body.receiptId, 'delivered');
    expect(await attemptDocumentNoticeIntakeSlack(env, body.receiptId, DOCUMENT_NOTICE_INTAKE_DOCUMENT_ID)).toBe(
      'duplicate_delivered',
    );
  });

  it('duplicate 受付では Slack を呼ばない', async () => {
    stubSlack();
    const db = openDatabase();
    const env = intakeSlackEnv(db, createRelayServiceBinding());
    const ctx = createTestExecutionContext();
    const first = await worker.fetch(post(valid), env, ctx);
    const firstBody = (await first.json()) as { receiptId: string };
    await ctx.drainBackground();
    await waitForClaim(env, firstBody.receiptId, 'delivered');
    const second = await worker.fetch(post(valid), env, createTestExecutionContext());
    expect(second.status).toBe(202);
    const rows = db
      .prepare('SELECT receipt_id FROM submission_intake ORDER BY rowid')
      .all() as Array<{ receipt_id: string }>;
    expect(rows).toHaveLength(1);
    expect(await d1SyntheticClaimGetState(env, firstBody.receiptId)).toBe('delivered');
  });

  it('wire は receiptId と資料種別のみ', async () => {
    const slack = stubSlack();
    const seen: string[] = [];
    const binding: DocumentNoticeSlackRelayBinding = {
      fetch: async (input, init) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        seen.push(url);
        expect(url).toBe(DOCUMENT_NOTICE_SLACK_RELAY_URL);
        const wire = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
        expect(wire).toEqual({
          receiptId: expect.stringMatching(/^COR-\d{8}-[0-9A-F]{8}$/),
          label: DOCUMENT_INTAKE_DOCUMENT_ID,
        });
        return handleRelayRequest(new Request(url, init), testEnv());
      },
    };
    const db = openDatabase();
    const env = intakeSlackEnv(db, binding);
    const ctx = createTestExecutionContext();
    await worker.fetch(post(valid), env, ctx);
    await ctx.drainBackground();
    const receiptId = (
      await db.prepare('SELECT receipt_id FROM submission_intake LIMIT 1').get() as { receipt_id: string }
    ).receipt_id;
    await waitForClaim(env, receiptId, 'delivered');
    expect(slack.calls).toHaveLength(1);
    expect(seen).toHaveLength(1);
    expect(JSON.stringify(seen)).not.toMatch(/email|name|company|@/i);
  });

  it('来歴なし receipt は skipped_no_provenance（固定合成番号の送出禁止）', async () => {
    stubSlack();
    const db = openDatabase();
    const env = intakeSlackEnv(db, createRelayServiceBinding());
    expect(
      await attemptDocumentNoticeIntakeSlack(env, RETIRED_SYNTHETIC_RECEIPT_ID, DOCUMENT_NOTICE_INTAKE_DOCUMENT_ID),
    ).toBe('invalid_fixture');
    expect(
      await attemptDocumentNoticeIntakeSlack(env, 'COR-20261220-00000000', DOCUMENT_NOTICE_INTAKE_DOCUMENT_ID),
    ).toBe('skipped_no_provenance');
  });

  it('POST 失敗後は ambiguous_hold（並列再送も ambiguous_hold のまま）', async () => {
    const binding: DocumentNoticeSlackRelayBinding = {
      fetch: async () => new Response('{"ok":false}', { status: 502 }),
    };
    const db = openDatabase();
    const { env: storedOnly } = envFor(db);
    const res = await worker.fetch(post(valid, '198.51.100.160'), storedOnly);
    expect(res.status).toBe(200);
    const receiptId = (
      db.prepare('SELECT receipt_id FROM submission_intake LIMIT 1').get() as { receipt_id: string }
    ).receipt_id;
    expect(receiptId).toMatch(/^COR-\d{8}-[0-9A-F]{8}$/);
    const env = intakeSlackEnv(db, binding);
    expect(
      await attemptDocumentNoticeIntakeSlack(env, receiptId, DOCUMENT_NOTICE_INTAKE_DOCUMENT_ID),
    ).toBe('failed');
    expect(await d1SyntheticClaimGetState(env, receiptId)).toBe('ambiguous_hold');
    const parallel = await Promise.all([
      attemptDocumentNoticeIntakeSlack(env, receiptId, DOCUMENT_NOTICE_INTAKE_DOCUMENT_ID),
      attemptDocumentNoticeIntakeSlack(env, receiptId, DOCUMENT_NOTICE_INTAKE_DOCUMENT_ID),
    ]);
    expect(parallel).toEqual(['ambiguous_hold', 'ambiguous_hold']);
  });
});
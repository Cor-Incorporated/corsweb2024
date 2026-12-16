/**
 * #524 R14: 本番コード（index export → D1 クレーム → binding）の E2E。fixture のみ。実 Slack なし。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DOCUMENT_NOTICE_SLACK_RELAY_URL,
  RETIRED_SYNTHETIC_RECEIPT_ID,
} from '../document-notice-slack';
import { attemptDocumentNoticeSyntheticSlack, replayHeldDocumentNotice } from '../index';
import { d1SyntheticClaimGetState } from '../document-notice-slack-claim-d1';
import type { DocumentNoticeSlackRelayBinding, Env } from '../types';
import { MOCK_ALLOWLIST_RECEIPT_ID } from '../../../notice-slack-relay/src/__tests__/test-kit';
import { handleRelayRequest } from '../../../notice-slack-relay/src/relay';
import { SYNTHETIC_LABEL } from '../../../notice-slack-relay/src/schema';
import { stubSlack, TEST_RELAY_SECRET, testEnv } from '../../../notice-slack-relay/src/__tests__/test-kit';
import { deliver, envFor, openDatabase, post, stubResend, valid } from './document-test-kit';
import worker from '../index';

const SECRET = TEST_RELAY_SECRET;
const T0_SEC = Math.floor(new Date('2026-11-12T00:00:00Z').getTime() / 1000);

const liveNotify = (): Record<string, unknown> => ({
  DOCUMENT_REQUEST_NOTIFY_MODE: 'live',
  RESEND_API_KEY: 're_test',
  DOCUMENT_REQUEST_NOTIFY_RELEASED_AT: String(T0_SEC - 3600),
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function createRelayServiceBinding(): DocumentNoticeSlackRelayBinding {
  return {
    fetch: async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (!url.includes('cor-notice-slack-relay.internal')) {
        throw new Error(`unexpected_relay_url:${url}`);
      }
      return handleRelayRequest(new Request(url, init), testEnv());
    },
  };
}

function slackEnv(db: ReturnType<typeof openDatabase>, binding: DocumentNoticeSlackRelayBinding): Env {
  const base = envFor(db, liveNotify());
  return {
    ...base.env,
    DOCUMENT_REQUEST_NOTICE_SLACK_MODE: 'mock',
    DOCUMENT_REQUEST_NOTICE_SLACK_ALLOWLIST_RECEIPT: MOCK_ALLOWLIST_RECEIPT_ID,
    DOCUMENT_REQUEST_NOTICE_SLACK_RELAY: binding,
    DOCUMENT_REQUEST_NOTICE_SLACK_RELAY_SECRET: SECRET,
  };
}

describe('合成 Slack 本番経路 (R14)', () => {
  it('env 未設定は disabled（Queue メールは従来どおり）', async () => {
    const resend = stubResend();
    const db = openDatabase();
    const { env, queue } = envFor(db, liveNotify());
    const res = await worker.fetch(post(valid), env);
    const body = (await res.json()) as { receiptId: string; notification: string };
    expect(body.notification).toBe('queued');
    await deliver(env, queue.sent[0]!);
    expect(resend.calls).toHaveLength(1);
    expect(await attemptDocumentNoticeSyntheticSlack(env, MOCK_ALLOWLIST_RECEIPT_ID)).toBe('disabled');
  });

  it('binding 経由で 1 回 delivered、2 回目は duplicate_delivered', async () => {
    stubSlack();
    const db = openDatabase();
    const env = slackEnv(db, createRelayServiceBinding());
    expect(await attemptDocumentNoticeSyntheticSlack(env, MOCK_ALLOWLIST_RECEIPT_ID)).toBe('delivered');
    expect(await attemptDocumentNoticeSyntheticSlack(env, MOCK_ALLOWLIST_RECEIPT_ID)).toBe(
      'duplicate_delivered',
    );
    expect(await d1SyntheticClaimGetState(env, MOCK_ALLOWLIST_RECEIPT_ID)).toBe('delivered');
  });

  it('POST 失敗後は ambiguous_hold（再 POST なし）', async () => {
    const binding: DocumentNoticeSlackRelayBinding = {
      fetch: async () => new Response('{"ok":false}', { status: 502 }),
    };
    const db = openDatabase();
    const env = slackEnv(db, binding);
    expect(await attemptDocumentNoticeSyntheticSlack(env, MOCK_ALLOWLIST_RECEIPT_ID)).toBe('failed');
    expect(await attemptDocumentNoticeSyntheticSlack(env, MOCK_ALLOWLIST_RECEIPT_ID)).toBe('ambiguous_hold');
    expect(await d1SyntheticClaimGetState(env, MOCK_ALLOWLIST_RECEIPT_ID)).toBe('ambiguous_hold');
  });

  it('退役 receipt と allowlist 外は invalid_fixture／skipped', async () => {
    stubSlack();
    const db = openDatabase();
    const env = slackEnv(db, createRelayServiceBinding());
    expect(await attemptDocumentNoticeSyntheticSlack(env, RETIRED_SYNTHETIC_RECEIPT_ID)).toBe('invalid_fixture');
    expect(await attemptDocumentNoticeSyntheticSlack(env, 'COR-20261220-00000000')).toBe('skipped_receipt');
  });

  it('リレーまで届く wire（ラベル・URL）', async () => {
    const slack = stubSlack();
    const seen: string[] = [];
    const binding: DocumentNoticeSlackRelayBinding = {
      fetch: async (input, init) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        seen.push(url);
        expect(url).toBe(DOCUMENT_NOTICE_SLACK_RELAY_URL);
        const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
        expect(body).toEqual({ receiptId: MOCK_ALLOWLIST_RECEIPT_ID, label: SYNTHETIC_LABEL });
        return handleRelayRequest(new Request(url, init), testEnv());
      },
    };
    const db = openDatabase();
    const env = slackEnv(db, binding);
    expect(await attemptDocumentNoticeSyntheticSlack(env, MOCK_ALLOWLIST_RECEIPT_ID)).toBe('delivered');
    expect(slack.calls).toHaveLength(1);
    expect(seen).toHaveLength(1);
  });

  it('replayHeldDocumentNotice は Slack 経路を呼ばない', async () => {
    stubSlack();
    const db = openDatabase();
    const { env, queue } = envFor(db, liveNotify());
    const res = await worker.fetch(post(valid), env);
    const body = (await res.json()) as { receiptId: string };
    await deliver(env, queue.sent[0]!);
    const submissionId = (
      await db.prepare('SELECT submission_id FROM submission_intake LIMIT 1').get() as { submission_id: string }
    ).submission_id;
    const slackEnvOnly = slackEnv(db, createRelayServiceBinding());
    Object.assign(env, slackEnvOnly);
    await expect(replayHeldDocumentNotice(env, submissionId)).resolves.toBe('left-held');
    expect(await d1SyntheticClaimGetState(env, MOCK_ALLOWLIST_RECEIPT_ID)).toBe('unclaimed');
  });
});
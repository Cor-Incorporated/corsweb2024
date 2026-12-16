import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildSlackMessage, buildSlackPayload } from '../message';
import { handleRelayRequest } from '../relay';
import { DOCUMENT_INTAKE_DOCUMENT_ID, RETIRED_SYNTHETIC_RECEIPT_ID, SYNTHETIC_LABEL } from '../schema';
import { SLACK_FETCH_TIMEOUT_MS } from '../webhook';
import {
  postRelay,
  stubSlack,
  TEST_WEBHOOK_URL,
  VALID_RECEIPT,
  bearerHeaders,
  testEnv,
} from './test-kit';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const validBody = { receiptId: VALID_RECEIPT, label: SYNTHETIC_LABEL };

describe('notice-slack-relay', () => {
  it('Slack へ送る本文は受付番号と固定ラベルだけ（PII キーが無い）', async () => {
    const slack = stubSlack();
    const res = await handleRelayRequest(postRelay(validBody), testEnv());
    expect(res.status).toBe(200);
    expect(slack.calls).toHaveLength(1);
    expect(slack.calls[0]!.url).toBe(TEST_WEBHOOK_URL);
    const posted = JSON.parse(slack.calls[0]!.body) as { text: string };
    expect(posted.text).toBe(buildSlackMessage({ receiptId: VALID_RECEIPT, label: SYNTHETIC_LABEL }));
    expect(posted.text).toContain(VALID_RECEIPT);
    expect(posted.text).toContain(SYNTHETIC_LABEL);
    expect(posted.text).not.toMatch(/email|name|company|@/i);
    const keys = Object.keys(JSON.parse(slack.calls[0]!.body) as object);
    expect(keys).toEqual(['text']);
  });

  it('成功時は {ok, ts} を返し、JSON の ts を渡す', async () => {
    stubSlack({ body: JSON.stringify({ ok: true, ts: '1234567890.000100' }) });
    const res = await handleRelayRequest(postRelay(validBody), testEnv());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, ts: '1234567890.000100', receiptId: VALID_RECEIPT });
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('incoming webhook の "ok" 本文は ts 空で成功', async () => {
    stubSlack({ body: 'ok' });
    const res = await handleRelayRequest(postRelay(validBody), testEnv());
    expect(await res.json()).toEqual({ ok: true, ts: '', receiptId: VALID_RECEIPT });
  });

  it('200 でも ok:false は失敗', async () => {
    stubSlack({ body: JSON.stringify({ ok: false, error: 'channel_not_found' }) });
    const res = await handleRelayRequest(postRelay(validBody), testEnv());
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ ok: false, error: 'slack_delivery_failed' });
  });

  it('非 2xx は失敗', async () => {
    stubSlack({ status: 500, body: 'error' });
    const res = await handleRelayRequest(postRelay(validBody), testEnv());
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ ok: false, error: 'slack_delivery_failed' });
  });

  it('リダイレクトは追わず失敗', async () => {
    stubSlack({ redirectStatus: 302 });
    const res = await handleRelayRequest(postRelay(validBody), testEnv());
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ ok: false, error: 'slack_redirect' });
  });

  it('タイムアウトは slack_timeout', async () => {
    stubSlack({ throwTimeout: true });
    const res = await handleRelayRequest(postRelay(validBody), testEnv());
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ ok: false, error: 'slack_timeout' });
  });

  it('fetch に AbortSignal.timeout が付き 10 秒', async () => {
    const spy = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.redirect).toBe('manual');
      const signal = init?.signal;
      expect(signal).toBeDefined();
      return new Response('ok', { status: 200 });
    });
    vi.stubGlobal('fetch', spy);
    await handleRelayRequest(postRelay(validBody), testEnv());
    expect(SLACK_FETCH_TIMEOUT_MS).toBe(10_000);
  });

  it('Bearer 無しは 401', async () => {
    stubSlack();
    const req = new Request('https://relay.internal/notify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(validBody),
    });
    const res = await handleRelayRequest(req, testEnv());
    expect(res.status).toBe(401);
  });

  it('Bearer 誤りは 401', async () => {
    stubSlack();
    const res = await handleRelayRequest(postRelay(validBody, 'wrong-wrong-wrong-wrong-wrong-wrong!!'), testEnv());
    expect(res.status).toBe(401);
  });

  it('余分なフィールドは 400', async () => {
    const slack = stubSlack();
    const res = await handleRelayRequest(
      postRelay({ ...validBody, email: 'leak@example.com' }),
      testEnv(),
    );
    expect(res.status).toBe(400);
    expect(slack.calls).toHaveLength(0);
  });

  it('PII だけの body は 400', async () => {
    stubSlack();
    const res = await handleRelayRequest(
      postRelay({ name: 'x', email: 'a@b.c', company: 'c' } as Record<string, unknown>),
      testEnv(),
    );
    expect(res.status).toBe(400);
  });

  it('COR 形式でも固定 fixture 以外の receiptId は 400（Slack へ届かない）', async () => {
    const slack = stubSlack();
    const res = await handleRelayRequest(
      postRelay({ receiptId: 'COR-20261214-ABCD1234', label: SYNTHETIC_LABEL }),
      testEnv(),
    );
    expect(res.status).toBe(400);
    expect(slack.calls).toHaveLength(0);
  });

  it('小文字 hex の receiptId は 400', async () => {
    const slack = stubSlack();
    const res = await handleRelayRequest(
      postRelay({ receiptId: 'COR-20261214-abcdef12', label: SYNTHETIC_LABEL }),
      testEnv(),
    );
    expect(res.status).toBe(400);
    expect(slack.calls).toHaveLength(0);
  });

  it('退役した preview 合成番号は 400', async () => {
    const slack = stubSlack();
    const res = await handleRelayRequest(
      postRelay({ receiptId: RETIRED_SYNTHETIC_RECEIPT_ID, label: SYNTHETIC_LABEL }),
      testEnv(),
    );
    expect(res.status).toBe(400);
    expect(slack.calls).toHaveLength(0);
  });

  it('合成 allowlist 未設定は合成ラベルを 400', async () => {
    const slack = stubSlack();
    const res = await handleRelayRequest(
      postRelay(validBody),
      testEnv({ SLACK_SYNTHETIC_ALLOWLIST_RECEIPT: undefined }),
    );
    expect(res.status).toBe(400);
    expect(slack.calls).toHaveLength(0);
  });

  it('実受付ラベルは合成 allowlist が無くても受理する', async () => {
    const intakeReceipt = 'COR-20261221-ABCD1234';
    const slack = stubSlack();
    const res = await handleRelayRequest(
      postRelay({ receiptId: intakeReceipt, label: DOCUMENT_INTAKE_DOCUMENT_ID }),
      testEnv({ SLACK_SYNTHETIC_ALLOWLIST_RECEIPT: undefined }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, ts: '', receiptId: intakeReceipt });
    expect(slack.calls).toHaveLength(1);
    const posted = JSON.parse(slack.calls[0]!.body) as { text: string };
    expect(posted.text).toContain('資料請求を受付');
    expect(posted.text).toContain(intakeReceipt);
    expect(posted.text).toContain(DOCUMENT_INTAKE_DOCUMENT_ID);
  });

  it('label が許可外は 400', async () => {
    stubSlack();
    const res = await handleRelayRequest(
      postRelay({ receiptId: VALID_RECEIPT, label: 'other-label' }),
      testEnv(),
    );
    expect(res.status).toBe(400);
  });

  it('GET は 405、別パスは 404', async () => {
    stubSlack();
    const get = new Request('https://relay.internal/notify', { method: 'GET', headers: bearerHeaders() });
    expect((await handleRelayRequest(get, testEnv())).status).toBe(405);
    const other = new Request('https://relay.internal/other', {
      method: 'POST',
      headers: bearerHeaders(),
      body: JSON.stringify(validBody),
    });
    expect((await handleRelayRequest(other, testEnv())).status).toBe(404);
  });

  it('webhook URL 未設定は 500', async () => {
    stubSlack();
    const res = await handleRelayRequest(postRelay(validBody), testEnv({ SLACK_WEBHOOK_URL: undefined }));
    expect(res.status).toBe(500);
  });

  it('buildSlackPayload は wire の 2 キーだけから組み立てる', () => {
    expect(buildSlackPayload({ receiptId: VALID_RECEIPT, label: SYNTHETIC_LABEL })).toBe(
      JSON.stringify({ text: `${SYNTHETIC_LABEL} receipt=${VALID_RECEIPT}` }),
    );
    expect(buildSlackPayload({ receiptId: VALID_RECEIPT, label: DOCUMENT_INTAKE_DOCUMENT_ID })).toBe(
      JSON.stringify({ text: `資料請求を受付 receipt=${VALID_RECEIPT} document=${DOCUMENT_INTAKE_DOCUMENT_ID}` }),
    );
  });
});
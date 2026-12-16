/**
 * contact-chat の service binding 形と notice-slack-relay の POST /notify ゲートを、
 * 1 件の合成受付番号でつなぐローカル統合試験（network / 実 Slack なし）。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DOCUMENT_NOTICE_SLACK_RELAY_URL,
  DOCUMENT_NOTICE_SYNTHETIC_LABEL,
  documentNoticeSlackRelayFromEnv,
  postDocumentNoticeSynthetic,
} from '../../../contact-chat/src/document-notice-slack';
import type { DocumentNoticeSlackRelayBinding, Env } from '../../../contact-chat/src/types';
import { handleRelayRequest } from '../relay';
import { SYNTHETIC_LABEL } from '../schema';
import {
  stubSlack,
  TEST_RELAY_SECRET,
  TEST_WEBHOOK_URL,
  VALID_RECEIPT,
  testEnv,
} from './test-kit';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function createRelayServiceBinding(): DocumentNoticeSlackRelayBinding {
  return {
    fetch: async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url !== DOCUMENT_NOTICE_SLACK_RELAY_URL && !url.includes('cor-notice-slack-relay.internal')) {
        throw new Error(`unexpected_relay_url:${url}`);
      }
      return handleRelayRequest(new Request(url, init), testEnv());
    },
  };
}

describe('contact-chat × notice-slack-relay ローカル統合', () => {
  it('合成受付 1 件が binding → /notify ゲート → stub Slack まで届く（public fetch 不要）', async () => {
    const slack = stubSlack();
    const binding = createRelayServiceBinding();
    const env = {
      DOCUMENT_REQUEST_NOTICE_SLACK_MODE: 'mock',
      DOCUMENT_REQUEST_NOTICE_SLACK_ALLOWLIST_RECEIPT: VALID_RECEIPT,
      DOCUMENT_REQUEST_NOTICE_SLACK_RELAY: binding,
      DOCUMENT_REQUEST_NOTICE_SLACK_RELAY_SECRET: TEST_RELAY_SECRET,
    } as Env;
    const config = documentNoticeSlackRelayFromEnv(env);
    expect(config?.url).toBe(DOCUMENT_NOTICE_SLACK_RELAY_URL);

    const outcome = await postDocumentNoticeSynthetic(config!, VALID_RECEIPT);
    expect(outcome).toBe('delivered');
    expect(slack.calls).toHaveLength(1);
    expect(slack.calls[0]!.url).toBe(TEST_WEBHOOK_URL);
    const posted = JSON.parse(slack.calls[0]!.body) as { text: string };
    expect(posted.text).toContain(VALID_RECEIPT);
    expect(posted.text).toContain(SYNTHETIC_LABEL);
    expect(SYNTHETIC_LABEL).toBe(DOCUMENT_NOTICE_SYNTHETIC_LABEL);
    expect(Object.keys(posted)).toEqual(['text']);
  });

  it('リレーは /notify 以外を 404（ルートゲート）', async () => {
    stubSlack();
    const binding = createRelayServiceBinding();
    const res = await binding.fetch('https://cor-notice-slack-relay.internal/other', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${TEST_RELAY_SECRET}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ receiptId: VALID_RECEIPT, label: SYNTHETIC_LABEL }),
    });
    expect(res.status).toBe(404);
  });
});
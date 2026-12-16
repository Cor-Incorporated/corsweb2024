import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DOCUMENT_NOTICE_SLACK_RELAY_URL,
  DOCUMENT_NOTICE_SYNTHETIC_LABEL,
  RETIRED_SYNTHETIC_RECEIPT_ID,
  documentNoticeSlackRelayFromEnv,
  parseNoticeSlackAllowlistReceipt,
  postDocumentNoticeSynthetic,
} from '../document-notice-slack';
import { MOCK_ALLOWLIST_RECEIPT_ID } from '../../../notice-slack-relay/src/__tests__/test-kit';
import type { DocumentNoticeSlackRelayBinding, Env } from '../types';

const VALID_RECEIPT = MOCK_ALLOWLIST_RECEIPT_ID;
const OTHER_COR_RECEIPT = 'COR-20261214-ABCD1234';
const SECRET = 'RelayTest-Secret-32chars-min-ok-1234';

function createFakeRelay(
  response: Response = new Response(JSON.stringify({ ok: true, ts: '', receiptId: VALID_RECEIPT }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  }),
): {
  binding: DocumentNoticeSlackRelayBinding;
  posts: { url: string; init?: RequestInit }[];
  publicFetchCalls: number;
} {
  const posts: { url: string; init?: RequestInit }[] = [];
  let publicFetchCalls = 0;
  const binding: DocumentNoticeSlackRelayBinding = {
    fetch: async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url === DOCUMENT_NOTICE_SLACK_RELAY_URL || url.includes('cor-notice-slack-relay.internal')) {
        posts.push({ url, init });
        return response;
      }
      publicFetchCalls += 1;
      return fetch(input, init);
    },
  };
  return { binding, posts, publicFetchCalls };
}

function mockEnv(
  overrides: Partial<Env> & Pick<Env, 'DOCUMENT_REQUEST_NOTICE_SLACK_RELAY'>,
): Env {
  return {
    DOCUMENT_REQUEST_NOTICE_SLACK_MODE: 'mock',
    DOCUMENT_REQUEST_NOTICE_SLACK_ALLOWLIST_RECEIPT: VALID_RECEIPT,
    DOCUMENT_REQUEST_NOTICE_SLACK_RELAY_SECRET: SECRET,
    ...overrides,
  } as Env;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('document-notice Slack relay binding', () => {
  it('退役 fixture を allowlist に設定できない', () => {
    expect(parseNoticeSlackAllowlistReceipt(RETIRED_SYNTHETIC_RECEIPT_ID)).toBeNull();
  });

  it('binding+secret+allowlist は internal URL 経由で relay.fetch のみ（global fetch 禁止）', async () => {
    const fake = createFakeRelay();
    vi.stubGlobal('fetch', () => {
      throw new Error('public_fetch_forbidden');
    });
    const config = documentNoticeSlackRelayFromEnv(mockEnv({ DOCUMENT_REQUEST_NOTICE_SLACK_RELAY: fake.binding }));
    expect(config?.allowlistReceipt).toBe(VALID_RECEIPT);
    await postDocumentNoticeSynthetic(config!, VALID_RECEIPT);
    expect(fake.posts).toHaveLength(1);
    expect(fake.publicFetchCalls).toBe(0);
    const body = JSON.parse(String(fake.posts[0]!.init?.body)) as Record<string, string>;
    expect(Object.keys(body)).toEqual(['receiptId', 'label']);
    expect(body).toEqual({ receiptId: VALID_RECEIPT, label: DOCUMENT_NOTICE_SYNTHETIC_LABEL });
    expect(JSON.stringify(body)).not.toMatch(/email|name|company|@/i);
  });

  it('allowlist 外の receiptId は送出しない', async () => {
    const fake = createFakeRelay();
    const config = documentNoticeSlackRelayFromEnv(mockEnv({ DOCUMENT_REQUEST_NOTICE_SLACK_RELAY: fake.binding }));
    expect(await postDocumentNoticeSynthetic(config!, OTHER_COR_RECEIPT)).toBe('skipped');
    expect(fake.posts).toHaveLength(0);
  });

  it('ack は application/json の ok:true と receiptId 一致のみ（プレーン ok 本文は失敗・フォールバックなし）', async () => {
    const fake = createFakeRelay(new Response('ok', { status: 200 }));
    const config = documentNoticeSlackRelayFromEnv(mockEnv({ DOCUMENT_REQUEST_NOTICE_SLACK_RELAY: fake.binding }));
    expect(await postDocumentNoticeSynthetic(config!, VALID_RECEIPT)).toBe('failed');
  });

  it('binding が reject しても failed のみ返す（例外を外に漏らさない）', async () => {
    const abortBinding: DocumentNoticeSlackRelayBinding = {
      fetch: async () => {
        throw new DOMException('The operation timed out.', 'TimeoutError');
      },
    };
    const config = documentNoticeSlackRelayFromEnv(mockEnv({ DOCUMENT_REQUEST_NOTICE_SLACK_RELAY: abortBinding }))!;
    await expect(postDocumentNoticeSynthetic(config!, VALID_RECEIPT)).resolves.toBe('failed');
  });

  it('ack の receiptId が allowlist と違えば failed', async () => {
    const fake = createFakeRelay(
      new Response(JSON.stringify({ ok: true, ts: '', receiptId: OTHER_COR_RECEIPT }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const config = documentNoticeSlackRelayFromEnv(mockEnv({ DOCUMENT_REQUEST_NOTICE_SLACK_RELAY: fake.binding }));
    expect(await postDocumentNoticeSynthetic(config!, VALID_RECEIPT)).toBe('failed');
  });

  it('allowlist 未設定は fail-closed で null', () => {
    const fake = createFakeRelay();
    expect(
      documentNoticeSlackRelayFromEnv(
        mockEnv({
          DOCUMENT_REQUEST_NOTICE_SLACK_RELAY: fake.binding,
          DOCUMENT_REQUEST_NOTICE_SLACK_ALLOWLIST_RECEIPT: undefined,
        }),
      ),
    ).toBeNull();
  });

  it('binding と NOTICE_SLACK_URL の併用は mismatch で null', () => {
    const fake = createFakeRelay();
    expect(
      documentNoticeSlackRelayFromEnv(
        mockEnv({
          DOCUMENT_REQUEST_NOTICE_SLACK_RELAY: fake.binding,
          DOCUMENT_REQUEST_NOTICE_SLACK_URL: 'https://public-relay.example/notify',
        }),
      ),
    ).toBeNull();
  });

  it('binding のみ（secret なし）は fail-closed で null', () => {
    const fake = createFakeRelay();
    expect(
      documentNoticeSlackRelayFromEnv({
        DOCUMENT_REQUEST_NOTICE_SLACK_MODE: 'mock',
        DOCUMENT_REQUEST_NOTICE_SLACK_ALLOWLIST_RECEIPT: VALID_RECEIPT,
        DOCUMENT_REQUEST_NOTICE_SLACK_RELAY: fake.binding,
      } as Env),
    ).toBeNull();
  });

  it('live モードでは binding があっても null', () => {
    const fake = createFakeRelay();
    expect(
      documentNoticeSlackRelayFromEnv(
        mockEnv({
          DOCUMENT_REQUEST_NOTICE_SLACK_MODE: 'live',
          DOCUMENT_REQUEST_NOTICE_SLACK_RELAY: fake.binding,
        }),
      ),
    ).toBeNull();
  });

  it('未設定（binding なし）は null', () => {
    expect(documentNoticeSlackRelayFromEnv({} as Env)).toBeNull();
  });
});
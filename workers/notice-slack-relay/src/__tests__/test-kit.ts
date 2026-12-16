import { vi } from 'vitest';
import type { DocumentNoticeSlackRelayBinding } from '../../../contact-chat/src/types';
import { waitForAbort } from './abort-aware-transport';
import type { RelayEnv } from '../env';

/** 試験専用の架空 allowlist（本番 wrangler には書かない）。COR-20261214-ABCDEF12 は使わない。 */
export const MOCK_ALLOWLIST_RECEIPT_ID = 'COR-20261220-5100E9A1';

export const TEST_RELAY_SECRET = 'RelayTest-Secret-32chars-min-ok-1234';
export const TEST_WEBHOOK_URL =
  'https://hooks.slack.com/services/T000/B000/XXXXXXXXXXXXXXXXXXXXXXXX';

export const VALID_RECEIPT = MOCK_ALLOWLIST_RECEIPT_ID;

export function testEnv(overrides: Partial<RelayEnv> = {}): RelayEnv {
  return {
    SLACK_RELAY_SECRET: TEST_RELAY_SECRET,
    SLACK_WEBHOOK_URL: TEST_WEBHOOK_URL,
    SLACK_SYNTHETIC_ALLOWLIST_RECEIPT: MOCK_ALLOWLIST_RECEIPT_ID,
    ...overrides,
  };
}

export interface SlackCall {
  url: string;
  body: string;
}

/** global fetch を Slack 投稿だけに差し替える（Resend スタブと同型）。 */
export function stubSlack(
  options: {
    status?: number;
    body?: string;
    redirectStatus?: number;
    delayMs?: number;
    throwTimeout?: boolean;
  } = {},
): { calls: SlackCall[] } {
  const calls: SlackCall[] = [];
  const status = options.status ?? 200;
  const body = options.body ?? 'ok';
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (options.throwTimeout) {
        const err = new DOMException('The operation timed out.', 'TimeoutError');
        throw err;
      }
      if (options.delayMs !== undefined && options.delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, options.delayMs));
      }
      calls.push({ url: String(url), body: String(init?.body ?? '') });
      if (options.redirectStatus !== undefined) {
        return new Response('', { status: options.redirectStatus, headers: { location: 'https://evil.example/' } });
      }
      return new Response(body, { status });
    }),
  );
  return { calls };
}

export function bearerHeaders(secret = TEST_RELAY_SECRET): Record<string, string> {
  return {
    authorization: `Bearer ${secret}`,
    'content-type': 'application/json',
  };
}

/** caller の AbortSignal が発火したら reject（ネットワークなし）。 */
export function createAbortAwareRejectBinding(): DocumentNoticeSlackRelayBinding {
  return {
    fetch: async (_input, init) => waitForAbort(init?.signal ?? undefined),
  };
}

export function postRelay(
  body: Record<string, unknown>,
  secret = TEST_RELAY_SECRET,
): Request {
  return new Request(`https://relay.internal/notify`, {
    method: 'POST',
    headers: bearerHeaders(secret),
    body: JSON.stringify(body),
  });
}
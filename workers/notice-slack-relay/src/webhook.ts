const WEBHOOK_HOST = 'hooks.slack.com';
const WEBHOOK_PATH_PATTERN = /^\/services\/[A-Za-z0-9/_-]{1,200}$/;
const WEBHOOK_MAX_LENGTH = 512;
export const SLACK_FETCH_TIMEOUT_MS = 10_000;
const MAX_RESPONSE_BYTES = 4096;

export function validateWebhookUrl(raw: string | undefined): string | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > WEBHOOK_MAX_LENGTH) {
    return null;
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  if (url.hostname !== WEBHOOK_HOST) return null;
  if (url.port !== '') return null;
  if (url.username !== '' || url.password !== '') return null;
  if (url.search !== '' || url.hash !== '') return null;
  if (!WEBHOOK_PATH_PATTERN.test(url.pathname)) return null;
  return url.toString();
}

export type SlackPostOutcome =
  | { readonly ok: true; readonly ts: string }
  | {
      readonly ok: false;
      readonly reason: 'slack_delivery_failed' | 'slack_rate_limited' | 'slack_timeout' | 'slack_redirect';
      /** Slack が 429 で返した待ち時間（秒）。 */
      readonly retryAfterSeconds?: number;
    };

const MAX_RETRY_AFTER_SECONDS = 6 * 60 * 60;

function parseRetryAfter(raw: string | null): number | undefined {
  if (raw === null || !/^\d{1,6}$/.test(raw.trim())) return undefined;
  return Math.min(Number(raw.trim()), MAX_RETRY_AFTER_SECONDS);
}

async function readBoundedResponseBody(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value?.length) continue;
      total += value.length;
      if (total > MAX_RESPONSE_BYTES) {
        try {
          await reader.cancel();
        } catch {
          /* 捨てる */
        }
        return '';
      }
      chunks.push(value);
    }
  } catch {
    return '';
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return new TextDecoder().decode(bytes);
}

function classifySlackBody(status: number, bodyText: string): SlackPostOutcome {
  if (status < 200 || status > 299) {
    return { ok: false, reason: 'slack_delivery_failed' };
  }
  const trimmed = bodyText.trim();
  if (trimmed.startsWith('{')) {
    try {
      const json = JSON.parse(trimmed) as { ok?: boolean; ts?: string; error?: string };
      if (json.ok === false) {
        return { ok: false, reason: 'slack_delivery_failed' };
      }
      if (json.ok === true) {
        const ts = typeof json.ts === 'string' ? json.ts : '';
        return { ok: true, ts };
      }
    } catch {
      return { ok: false, reason: 'slack_delivery_failed' };
    }
  }
  if (trimmed === 'ok') {
    return { ok: true, ts: '' };
  }
  if (trimmed.length > 0) {
    return { ok: false, reason: 'slack_delivery_failed' };
  }
  return { ok: true, ts: '' };
}

export async function postToSlack(webhookUrl: string, payload: string): Promise<SlackPostOutcome> {
  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: payload,
      redirect: 'manual',
      signal: AbortSignal.timeout(SLACK_FETCH_TIMEOUT_MS),
    });
    if (response.status >= 300 && response.status < 400) {
      try {
        await response.body?.cancel();
      } catch {
        /* 捨てる */
      }
      return { ok: false, reason: 'slack_redirect' };
    }
    if (response.status === 429) {
      try {
        await response.body?.cancel();
      } catch {
        /* 捨てる */
      }
      const retryAfterSeconds = parseRetryAfter(response.headers.get('retry-after'));
      return { ok: false, reason: 'slack_rate_limited', ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }) };
    }
    const bodyText = await readBoundedResponseBody(response);
    return classifySlackBody(response.status, bodyText);
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      return { ok: false, reason: 'slack_timeout' };
    }
    if (error instanceof DOMException && error.name === 'AbortError') {
      return { ok: false, reason: 'slack_timeout' };
    }
    return { ok: false, reason: 'slack_delivery_failed' };
  }
}

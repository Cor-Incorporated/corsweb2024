import { authenticate } from './auth';
import type { RelayEnv } from './env';
import { relayResponses } from './http';
import { buildSlackPayload } from './message';
import { parseAllowlistReceipt, parseRelayRequest } from './schema';
import { postToSlack, validateWebhookUrl } from './webhook';

const ROUTE_PATH = '/notify';

export async function handleRelayRequest(request: Request, env: RelayEnv): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname !== ROUTE_PATH || url.search !== '') return relayResponses.notFound();
  if (request.method !== 'POST') return relayResponses.methodNotAllowed();
  if (!authenticate(request, env)) return relayResponses.unauthorized();
  const webhookUrl = validateWebhookUrl(env.SLACK_WEBHOOK_URL);
  if (webhookUrl === null) return relayResponses.unavailable();
  const allowlistReceipt = parseAllowlistReceipt(env.SLACK_SYNTHETIC_ALLOWLIST_RECEIPT);
  const parsed = await parseRelayRequest(request, allowlistReceipt);
  if (!parsed.ok) return relayResponses.invalidRequest();
  const payload = buildSlackPayload(parsed.body);
  const outcome = await postToSlack(webhookUrl, payload);
  if (!outcome.ok) return relayResponses.deliveryFailed(outcome.reason);
  return relayResponses.delivered(outcome.ts, parsed.body.receiptId);
}

const worker = {
  fetch(request: Request, env: RelayEnv): Promise<Response> {
    return handleRelayRequest(request, env);
  },
};

export default worker;
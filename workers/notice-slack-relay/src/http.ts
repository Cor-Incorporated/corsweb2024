const BASE_HEADERS: Record<string, string> = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};

function jsonResponse(status: number, body: string): Response {
  return new Response(body, { status, headers: { ...BASE_HEADERS } });
}

export const relayResponses = {
  notFound: (): Response => jsonResponse(404, '{"error":"not_found"}'),
  methodNotAllowed: (): Response => jsonResponse(405, '{"error":"method_not_allowed"}'),
  unauthorized: (): Response => jsonResponse(401, '{"error":"unauthorized"}'),
  invalidRequest: (): Response => jsonResponse(400, '{"error":"invalid_request"}'),
  unavailable: (): Response => jsonResponse(500, '{"error":"relay_unavailable"}'),
  delivered: (ts: string, receiptId: string): Response =>
    jsonResponse(200, JSON.stringify({ ok: true, ts, receiptId })),
  deliveryFailed: (error: 'slack_delivery_failed' | 'slack_timeout' | 'slack_redirect'): Response =>
    jsonResponse(502, JSON.stringify({ ok: false, error })),
} as const;
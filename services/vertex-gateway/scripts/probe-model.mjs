#!/usr/bin/env node
// 署名付きの要求を Gateway へ 1 本送り、指定したモデルを受け付けるか（HTTP 200）を確かめる。
// Worker を配る前と、Gateway を戻す前に流す。HTTP 200 以外（転送の 3xx を含む）は終了コード 1。
//
//   VERTEX_GATEWAY_URL=https://<Gateway の URL>/generateContent \
//   VERTEX_GATEWAY_SECRET="$(gcloud secrets versions access latest --secret cloudia-gateway-hmac --project cor-jp-web)" \
//   node services/vertex-gateway/scripts/probe-model.mjs gemini-4-hydrogen
//
// 1 本につき Vertex を 1 回呼ぶ。秘密は表示しない。
// 生成設定は、Worker（workers/contact-chat/src/llm.ts の buildGenerationConfig）が実際に送る形に合わせる。
// 出力の上限は Worker の MAX_OUTPUT_TOKENS と同じ値（src/config/__tests__/vertex-model-pair.test.ts が結ぶ）。
import { createHmac, randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const PROBE_MAX_OUTPUT_TOKENS = 4096;
const HYDROGEN = 'gemini-4-hydrogen';

export function buildProbeBody(model) {
  const generationConfig = model === HYDROGEN
    ? { maxOutputTokens: PROBE_MAX_OUTPUT_TOKENS, responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: 'LOW' } }
    : { maxOutputTokens: PROBE_MAX_OUTPUT_TOKENS, temperature: 0.3, responseMimeType: 'application/json' };
  return JSON.stringify({
    project: 'cor-jp-web',
    location: 'global',
    model,
    systemInstruction: { parts: [{ text: 'Reply with a short JSON object like {"ok":true}.' }] },
    contents: [{ role: 'user', parts: [{ text: 'ping' }] }],
    generationConfig,
  });
}

export async function probeModel({ url, secret, model, fetchImpl = globalThis.fetch }) {
  if (!url || !secret || !model) throw new Error('url・secret・model が要ります');
  const body = buildProbeBody(model);
  const timestamp = String(Date.now());
  const nonce = randomUUID();
  const signature = createHmac('sha256', secret).update(`${timestamp}.${nonce}.${body}`).digest('hex');
  const response = await fetchImpl(url, {
    method: 'POST',
    // 転送（3xx）を追わない。転送先の GET が 200 を返しても成功にしない。
    redirect: 'manual',
    headers: {
      'content-type': 'application/json',
      'x-cloudia-timestamp': timestamp,
      'x-cloudia-nonce': nonce,
      'x-cloudia-signature': signature,
    },
    body,
  });
  return { model, status: response.status, ok: response.status === 200 };
}

// 終了コードを返す（0: 200、1: それ以外）。CLI は process.exit(await main()) で呼ぶ。
export async function main({ env = process.env, argv = process.argv, fetchImpl = globalThis.fetch, log = console.log } = {}) {
  const model = argv[2];
  const result = await probeModel({
    url: env.VERTEX_GATEWAY_URL?.trim(),
    secret: env.VERTEX_GATEWAY_SECRET?.trim(),
    model,
    fetchImpl,
  }).catch((error) => ({ model, status: 0, ok: false, error: error.message }));
  log(JSON.stringify(result));
  return result.ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(await main());
}

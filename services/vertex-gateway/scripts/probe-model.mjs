#!/usr/bin/env node
// 署名付きの要求を Gateway へ 1 本送り、指定したモデルを受け付けるか（HTTP 200）を確かめる。
// Worker を配る前と、Gateway を戻す前に流す。HTTP 200 以外は終了コード 1。
//
//   VERTEX_GATEWAY_URL=https://<Gateway の URL>/generateContent \
//   VERTEX_GATEWAY_SECRET="$(gcloud secrets versions access latest --secret cloudia-gateway-hmac --project cor-jp-web)" \
//   node services/vertex-gateway/scripts/probe-model.mjs gemini-4-hydrogen
//
// 1 本につき Vertex を 1 回呼ぶ（出力は 16 token まで）。秘密は表示しない。
import { createHmac, randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export async function probeModel({ url, secret, model, fetchImpl = globalThis.fetch }) {
  if (!url || !secret || !model) throw new Error('url・secret・model が要ります');
  const body = JSON.stringify({
    project: 'cor-jp-web',
    location: 'global',
    model,
    systemInstruction: { parts: [{ text: 'probe' }] },
    contents: [{ role: 'user', parts: [{ text: 'ping' }] }],
    generationConfig: { maxOutputTokens: 16 },
  });
  const timestamp = String(Date.now());
  const nonce = randomUUID();
  const signature = createHmac('sha256', secret).update(`${timestamp}.${nonce}.${body}`).digest('hex');
  const response = await fetchImpl(url, {
    method: 'POST',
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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const model = process.argv[2];
  const result = await probeModel({
    url: process.env.VERTEX_GATEWAY_URL?.trim(),
    secret: process.env.VERTEX_GATEWAY_SECRET?.trim(),
    model,
  }).catch((error) => ({ model, status: 0, ok: false, error: error.message }));
  console.log(JSON.stringify(result));
  process.exit(result.ok ? 0 : 1);
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHandler, resetNonces } from '../src/server.js';
import { probeModel } from '../scripts/probe-model.mjs';

process.env.VERTEX_GATEWAY_SECRET = 'test-secret';
test.beforeEach(() => resetNonces());

// Gateway 自身の外向き通信（metadata token と Vertex）だけを差し替える。probe の要求は本物の fetch で、手元の Gateway へ送る。
function stubOutbound(t) {
  const realFetch = globalThis.fetch;
  const outbound = [];
  globalThis.fetch = async (url) => {
    outbound.push(String(url));
    if (String(url).includes('metadata.google.internal')) return Response.json({ access_token: 't', expires_in: 3600 });
    return Response.json({ candidates: [{ finishReason: 'STOP' }] });
  };
  t.after(() => { globalThis.fetch = realFetch; });
  return { realFetch, outbound };
}

function listen(handler) {
  return new Promise((resolve, reject) => {
    const server = createServer(handler);
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/generateContent` }));
  });
}

test('probe: a gateway that allows the model answers 200', async (t) => {
  const { realFetch } = stubOutbound(t);
  const { server, url } = await listen(createHandler());
  t.after(() => server.close());
  for (const model of ['gemini-4-hydrogen', 'gemini-3.5-flash']) {
    const result = await probeModel({ url, secret: 'test-secret', model, fetchImpl: realFetch });
    assert.deepEqual(result, { model, status: 200, ok: true });
  }
});

test('probe: a gateway from before Hydrogen was allowed answers 400 and sends nothing to Vertex', async (t) => {
  const { realFetch, outbound } = stubOutbound(t);
  const { server, url } = await listen(createHandler({ allowedModels: new Set(['gemini-3.5-flash']) }));
  t.after(() => server.close());
  const result = await probeModel({ url, secret: 'test-secret', model: 'gemini-4-hydrogen', fetchImpl: realFetch });
  assert.deepEqual(result, { model: 'gemini-4-hydrogen', status: 400, ok: false });
  assert.deepEqual(outbound, []);
  const older = await probeModel({ url, secret: 'test-secret', model: 'gemini-3.5-flash', fetchImpl: realFetch });
  assert.equal(older.ok, true);
});

test('probe: a wrong secret is not ok', async (t) => {
  const { realFetch } = stubOutbound(t);
  const { server, url } = await listen(createHandler());
  t.after(() => server.close());
  const result = await probeModel({ url, secret: 'wrong', model: 'gemini-4-hydrogen', fetchImpl: realFetch });
  assert.deepEqual(result, { model: 'gemini-4-hydrogen', status: 401, ok: false });
});

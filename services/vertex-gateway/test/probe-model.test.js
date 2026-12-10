import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHandler, resetNonces } from '../src/server.js';
import { buildProbeBody, main, probeModel } from '../scripts/probe-model.mjs';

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

test('probe: a redirect is not ok even if the target would answer 200', async (t) => {
  const { realFetch } = stubOutbound(t);
  const target = await listen((req, res) => { res.writeHead(200); res.end('{}'); });
  t.after(() => target.server.close());
  const redirector = await listen((req, res) => { res.writeHead(302, { location: target.url }); res.end(); });
  t.after(() => redirector.server.close());
  const result = await probeModel({ url: redirector.url, secret: 'test-secret', model: 'gemini-4-hydrogen', fetchImpl: realFetch });
  assert.deepEqual(result, { model: 'gemini-4-hydrogen', status: 302, ok: false });
});

test('probe: the request has the shape the Worker sends (LOW thinking for Hydrogen, temperature 0.3 for 3.5 Flash)', () => {
  const hydrogen = JSON.parse(buildProbeBody('gemini-4-hydrogen'));
  assert.deepEqual(hydrogen.generationConfig, {
    maxOutputTokens: 4096,
    responseMimeType: 'application/json',
    thinkingConfig: { thinkingLevel: 'LOW' },
  });
  const flash = JSON.parse(buildProbeBody('gemini-3.5-flash'));
  assert.deepEqual(flash.generationConfig, { maxOutputTokens: 4096, temperature: 0.3, responseMimeType: 'application/json' });
  for (const body of [hydrogen, flash]) {
    assert.equal(body.project, 'cor-jp-web');
    assert.equal(body.location, 'global');
    assert.deepEqual(body.contents, [{ role: 'user', parts: [{ text: 'ping' }] }]);
  }
});

test('probe CLI: the exit code is 0 for 200 and 1 for 400, 401 or a missing setting', async (t) => {
  const { realFetch } = stubOutbound(t);
  const current = await listen(createHandler());
  t.after(() => current.server.close());
  const legacy = await listen(createHandler({ allowedModels: new Set(['gemini-3.5-flash']) }));
  t.after(() => legacy.server.close());
  const run = async (env, model) => {
    const lines = [];
    const code = await main({ env, argv: ['node', 'probe-model.mjs', model], fetchImpl: realFetch, log: (line) => lines.push(line) });
    return { code, out: lines.join('\n') };
  };
  const ok = await run({ VERTEX_GATEWAY_URL: current.url, VERTEX_GATEWAY_SECRET: 'test-secret' }, 'gemini-4-hydrogen');
  assert.equal(ok.code, 0);
  const rejected = await run({ VERTEX_GATEWAY_URL: legacy.url, VERTEX_GATEWAY_SECRET: 'test-secret' }, 'gemini-4-hydrogen');
  assert.equal(rejected.code, 1);
  assert.match(rejected.out, /"status":400/);
  const unauthorized = await run({ VERTEX_GATEWAY_URL: current.url, VERTEX_GATEWAY_SECRET: 'wrong' }, 'gemini-4-hydrogen');
  assert.equal(unauthorized.code, 1);
  const missing = await run({}, 'gemini-4-hydrogen');
  assert.equal(missing.code, 1);
  for (const { out } of [ok, rejected, unauthorized, missing]) assert.doesNotMatch(out, /test-secret|wrong/, '秘密を表示してはいけない');
});

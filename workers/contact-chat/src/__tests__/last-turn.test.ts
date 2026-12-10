import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../index';
import { resetRateLimits } from '../security';
import type { Env } from '../types';

// Hydrogen は、履歴が model の発話で終わる要求を受け付けない。入口の検査は Hydrogen の設定のときだけ働き、
// VERTEX_MODEL を戻す（gemini-3.5-flash）と、従来どおり末尾が assistant の履歴を受け付ける。
afterEach(() => {
  resetRateLimits();
  vi.unstubAllGlobals();
});

const ORIGIN = 'https://cor-jp.com';
const BASE = {
  LLM_PROVIDER: 'vertex-gemini',
  VERTEX_GATEWAY_URL: 'https://gateway.example/generateContent',
  VERTEX_GATEWAY_SECRET: 'gateway-test',
} as Env;

function post(messages: unknown[]): Request {
  return new Request('https://cor-jp.com/api/contact/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': '198.51.100.91' },
    body: JSON.stringify({ messages, mode: 'intake', locale: 'ja', source: 'cloudia' }),
  });
}

const endsWithAssistant = [
  { role: 'user', content: '業務の相談です。' },
  { role: 'assistant', content: 'どの業務でしょうか？' },
];

function stubVertex() {
  const fetchMock = vi.fn(async () => Response.json({
    candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({
      reply: '承知しました。', summary: '業務の相談', classification: 'genuine', readyForContact: false,
    }) }] } }],
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('末尾が assistant の履歴', () => {
  it.each([
    ['既定（Hydrogen）', {}],
    ['明示した gemini-4-hydrogen', { VERTEX_MODEL: 'gemini-4-hydrogen' }],
  ])('%s では 400 で止め、Gateway へ送らない', async (_label, vars) => {
    const fetchMock = stubVertex();
    const response = await worker.fetch(post(endsWithAssistant), { ...BASE, ...vars } as Env);
    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('戻し先の gemini-3.5-flash では、従来どおり受け付けて Gateway へ 1 回送る', async () => {
    const fetchMock = stubVertex();
    const response = await worker.fetch(post(endsWithAssistant), { ...BASE, VERTEX_MODEL: 'gemini-3.5-flash' } as Env);
    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.model).toBe('gemini-3.5-flash');
  });
});

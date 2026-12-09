import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../index';
import { CONTACT_LOG_EVENTS, logContactFailure, notificationFailureCode } from '../log';
import { resetRateLimits } from '../security';
import type { Env, NotificationMessage } from '../types';
import { asD1, openDatabase } from './document-test-kit';

afterEach(() => {
  resetRateLimits();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const LEAK = 'https://tenant.example/acme/cases/CASE-9 submission 11111111-1111-1111-1111-111111111111 sk-live-secret 山田太郎 yamada@example.com';

const ENV = {
  LLM_PROVIDER: 'vertex-gemini',
  ANTHROPIC_API_KEY: '',
  RESEND_API_KEY: 're_test',
  TURNSTILE_SECRET: '',
  CONTACT_TO_EMAIL: 'info@cor-jp.com',
  CONTACT_FROM_EMAIL: 'noreply@cor-jp.com',
  VERTEX_GATEWAY_URL: 'https://gateway.example/generateContent',
  VERTEX_GATEWAY_SECRET: 'secret',
  PII_ENCRYPTION_KEY: 'storage-secret',
  PII_HMAC_KEY: 'hmac-secret',
} as unknown as Env;

function posted(path: string, body: unknown, ip: string): Request {
  return new Request(`https://cor-jp.com${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'https://cor-jp.com',
      'cf-connecting-ip': ip,
    },
    body: JSON.stringify(body),
  });
}

function captureLogs(): { lines: () => string } {
  const lines: string[] = [];
  for (const level of ['debug', 'info', 'log', 'warn', 'error'] as const) {
    vi.spyOn(console, level).mockImplementation((...parts: unknown[]) => {
      lines.push(parts.map(String).join(' '));
    });
  }
  return { lines: () => lines.join('\n') };
}

function expectFixedLog(logged: string): void {
  expect(logged.length).toBeGreaterThan(0);
  for (const line of logged.split('\n')) {
    expect(line.startsWith('contact-chat:')).toBe(true);
    expect(CONTACT_LOG_EVENTS).toContain(line.slice('contact-chat:'.length));
  }
  expect(logged).not.toContain('tenant.example');
  expect(logged).not.toContain('CASE-9');
  expect(logged).not.toContain('11111111');
  expect(logged).not.toContain('sk-live');
  expect(logged).not.toContain('山田');
  expect(logged).not.toContain('yamada@example.com');
  expect(logged).not.toMatch(/https?:\/\//);
}

describe('ログは固定コードだけ', () => {
  it('notificationFailureCode は status 以外を捨てる', () => {
    expect(notificationFailureCode(new Error(`メール送信に失敗しました（status 502） ${LEAK}`))).toBe('provider_status_502');
    expect(notificationFailureCode(new Error(LEAK))).toBe('notification_failed');
    expect(notificationFailureCode('provider_status_404')).toBe('provider_status_404');
  });

  it('列挙以外は出さない', () => {
    const logs = captureLogs();
    logContactFailure('llm_failed');
    expect(logs.lines()).toBe('contact-chat:llm_failed');
  });

  it('LLM 失敗のログに本文を含めない', async () => {
    const logs = captureLogs();
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new Error(LEAK);
    }));
    const res = await worker.fetch(posted('/api/contact/chat', {
      messages: [{ role: 'user', content: '相談です' }],
    }, '198.51.100.41'), ENV);
    expect(res.status).toBe(503);
    expectFixedLog(logs.lines());
    // この ENV には D1 の binding が無いので、1 日の上限を掛けずに呼んだことの記録が先に 1 行出る。
    expect(logs.lines()).toBe('contact-chat:daily_cap_without_db\ncontact-chat:llm_failed');
  });

  it.each([
    ['llm_gateway_http_failed', () => new Response(LEAK, { status: 502 })],
    ['llm_gateway_invalid_response', () => new Response(LEAK)],
    ['llm_gateway_invalid_response', () => Response.json(null)],
    ['llm_gateway_invalid_response', () => Response.json({ candidates: [{ finishReason: LEAK }] })],
    ['llm_gateway_invalid_response', () => Response.json({
      candidates: [{ finishReason: 'STOP', content: { parts: { text: LEAK } } }],
    })],
    ['llm_output_missing', () => Response.json({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ thought: true, text: LEAK }, { text: ' ' }] } }],
    })],
    ['llm_output_unreadable', () => Response.json({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: LEAK }] } }],
    })],
    ['llm_output_unreadable', () => Response.json({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"reply":"  ","readyForContact":true}' }] } }],
    })],
    ['llm_output_max_tokens', () => Response.json({
      candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: LEAK }] } }],
    })],
    ['llm_output_blocked', () => Response.json({
      candidates: [{ finishReason: 'SAFETY', content: { parts: [{ text: LEAK }] } }],
    })],
    ['llm_output_blocked', () => Response.json({ promptFeedback: { blockReason: 'PROHIBITED_CONTENT', blockReasonMessage: LEAK } })],
  ])('Vertex の応答障害は %s として記録する', async (code, gatewayResponse) => {
    const logs = captureLogs();
    const fetchMock = vi.fn(async () => gatewayResponse());
    vi.stubGlobal('fetch', fetchMock);
    const res = await worker.fetch(posted('/api/contact/chat', {
      messages: [{ role: 'user', content: LEAK }],
    }, '198.51.100.41'), ENV);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      error: 'AIが一時的に利用できません。時間をおいて再試行してください',
      fallback: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expectFixedLog(logs.lines());
    expect(logs.lines()).toBe(`contact-chat:daily_cap_without_db\ncontact-chat:${code}`);
  });

  it('LLM の設定が無いときのログに、本文も設定の名前も含めない', async () => {
    const logs = captureLogs();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const env = { ...ENV, VERTEX_GATEWAY_URL: '' } as Env;
    const res = await worker.fetch(posted('/api/contact/chat', {
      messages: [{ role: 'user', content: LEAK }],
    }, '198.51.100.42'), env);
    expect(res.status).toBe(503);
    expectFixedLog(logs.lines());
    expect(logs.lines()).toBe('contact-chat:llm_not_configured');
    expect(logs.lines()).not.toContain('VERTEX_GATEWAY');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('メール送信失敗のログに本文を含めない', async () => {
    const logs = captureLogs();
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new Error(LEAK);
    }));
    const res = await worker.fetch(posted('/api/contact/submit', {
      name: '太郎',
      email: 'taro@example.com',
      message: '相談です',
    }, '198.51.100.42'), ENV);
    expect(res.status).toBe(502);
    expectFixedLog(logs.lines());
    expect(logs.lines()).toBe('contact-chat:email_send_failed');
  });

  it('想定外の例外もコードだけ', async () => {
    const logs = captureLogs();
    const req = {
      method: 'POST',
      url: 'https://cor-jp.com/api/contact/chat',
      headers: {
        get: () => {
          throw new Error(LEAK);
        },
      },
    } as unknown as Request;
    const res = await worker.fetch(req, ENV);
    expect(res.status).toBe(500);
    expectFixedLog(logs.lines());
    expect(logs.lines()).toBe('contact-chat:unhandled');
  });

  it('保存失敗のログに D1 のメッセージを含めない', async () => {
    const logs = captureLogs();
    const db = {
      prepare() {
        return {
          bind() {
            return {
              run: async () => {
                throw new Error(LEAK);
              },
            };
          },
        };
      },
    };
    const res = await worker.fetch(posted('/api/contact/chat/start', {
      start: true,
      intent: 'contract-dev',
    }, '198.51.100.43'), { ...ENV, DB: db } as unknown as Env);
    expect(res.status).toBe(503);
    expectFixedLog(logs.lines());
    expect(logs.lines()).toBe('contact-chat:session_storage_failed');
  });

  it('キュー失敗のログと last_error に送信 ID や PII を出さない', async () => {
    const logs = captureLogs();
    let stored = '';
    const db = {
      prepare(sql: string) {
        return {
          bind(...bindings: unknown[]) {
            return {
              run: async () => {
                if (sql.includes('last_error')) {
                  stored = String(bindings[0]);
                  return { meta: { changes: 1 } };
                }
                throw new Error(`status 503 ${LEAK}`);
              },
              first: async () => null,
            };
          },
        };
      },
    };
    const message = {
      body: { submissionId: 'submission-1', messageType: 'internal' } as NotificationMessage,
      ack: vi.fn(),
      retry: vi.fn(),
    };
    await worker.queue({ messages: [message] } as unknown as MessageBatch<NotificationMessage>, {
      ...ENV,
      DB: db,
    } as unknown as Env);
    expect(message.retry).toHaveBeenCalled();
    expect(stored).toBe('provider_status_503');
    expectFixedLog(logs.lines());
    expect(logs.lines()).toBe('contact-chat:notification_failed');
  });

  it('保持期間の削除失敗もコードだけ', async () => {
    const logs = captureLogs();
    const db = {
      batch: async () => {
        throw new Error(LEAK);
      },
    };
    await worker.scheduled({} as ScheduledEvent, { ...ENV, DB: db } as unknown as Env);
    expectFixedLog(logs.lines());
    expect(logs.lines()).toBe('contact-chat:retention_cleanup_failed');
  });
});

const EMPTY_USAGE = {
  max_tokens_hits: 0,
  prompt_tokens: 0,
  candidates_tokens: 0,
  thoughts_tokens: 0,
  max_candidates_tokens: 0,
  max_thoughts_tokens: 0,
  prompt_reported_calls: 0,
  usage_reported_calls: 0,
  thoughts_reported_calls: 0,
};

const REPLY = 'ご相談の内容を確認しました。';
const AI_UNAVAILABLE = {
  error: 'AIが一時的に利用できません。時間をおいて再試行してください',
  fallback: true,
};

describe('応答の使用量の日次集計とログ', () => {
  let db: ReturnType<typeof openDatabase>;
  let binding: D1Database;

  beforeEach(() => {
    db = openDatabase();
    binding = asD1(db);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2030-01-01T14:59:59Z'));
  });

  afterEach(() => {
    db.close();
    vi.useRealTimers();
  });

  async function chat(finishReason: 'STOP' | 'MAX_TOKENS', metadata?: string, onRequest?: () => void): Promise<Response> {
    const text = JSON.stringify({ reply: REPLY, summary: '業務の相談', classification: 'genuine', readyForContact: false });
    const candidates = JSON.stringify([{ finishReason, content: { parts: [{ text }] } }]);
    const usage = metadata === undefined ? '' : `,"usageMetadata":${metadata}`;
    const fetchMock = vi.fn(async () => {
      onRequest?.();
      return new Response(`{"candidates":${candidates}${usage}}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    const response = await worker.fetch(posted('/api/contact/chat', {
      messages: [{ role: 'user', content: '相談です' }],
    }, '198.51.100.44'), { ...ENV, DB: binding });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    return response;
  }

  async function expectReply(response: Response): Promise<void> {
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ reply: REPLY, classification: 'genuine', readyForContact: false });
  }

  function expectUsage(calls: number, values: Partial<typeof EMPTY_USAGE> = {}): void {
    expect(db.prepare('SELECT * FROM chat_daily_usage').all()).toEqual([expect.objectContaining({
      day: '2030-01-01', model_calls: calls, ...EMPTY_USAGE, ...values,
    })]);
  }

  function watchUsageUpdates(): () => number {
    const prepare = vi.spyOn(binding, 'prepare');
    return () => prepare.mock.calls.filter(([sql]) => /^\s*UPDATE\s+chat_daily_usage\b/i.test(sql)).length;
  }

  it('STOP の使用量を予約した日へ足し、出力と考える分の最大を別々に残す', async () => {
    const logs = captureLogs();
    const updates = watchUsageUpdates();
    const updatesAtRequest: number[] = [];
    await expectReply(await chat('STOP', '{"promptTokenCount":13,"candidatesTokenCount":8,"thoughtsTokenCount":2}', () => {
      updatesAtRequest.push(updates());
    }));
    await expectReply(await chat('STOP', '{"promptTokenCount":17,"candidatesTokenCount":5,"thoughtsTokenCount":4}', () => {
      updatesAtRequest.push(updates());
      vi.setSystemTime(new Date('2030-01-01T15:00:00Z'));
    }));
    expectUsage(2, {
      prompt_tokens: 30, candidates_tokens: 13, thoughts_tokens: 6,
      max_candidates_tokens: 8, max_thoughts_tokens: 4, prompt_reported_calls: 2, usage_reported_calls: 2, thoughts_reported_calls: 2,
    });
    expect(updatesAtRequest).toEqual([0, 1]);
    expect(updates()).toBe(2);
    expect(logs.lines()).toBe('');
  });

  it('使用量の欄が無い応答でも会話を続け、集計を更新しない', async () => {
    const updates = watchUsageUpdates();
    await expectReply(await chat('STOP'));
    expectUsage(1);
    expect(updates()).toBe(0);
  });

  it('考える分の欄が無いときは、読めた欄だけを足す', async () => {
    await expectReply(await chat('STOP', '{"promptTokenCount":6,"candidatesTokenCount":2,"thoughtsTokenCount":5}'));
    await expectReply(await chat('STOP', '{"promptTokenCount":4,"candidatesTokenCount":3}'));
    expectUsage(2, {
      prompt_tokens: 10, candidates_tokens: 5, thoughts_tokens: 5,
      max_candidates_tokens: 3, max_thoughts_tokens: 5, prompt_reported_calls: 2, usage_reported_calls: 2, thoughts_reported_calls: 1,
    });
  });

  it('分母を欄ごとに数え、値が 0 の回も分母に足す', async () => {
    await expectReply(await chat('STOP', '{"promptTokenCount":6,"thoughtsTokenCount":0,"totalTokenCount":6}'));
    expectUsage(1, { prompt_tokens: 6, prompt_reported_calls: 1, thoughts_reported_calls: 1 });
    await expectReply(await chat('STOP', '{"candidatesTokenCount":0}'));
    expectUsage(2, { prompt_tokens: 6, prompt_reported_calls: 1, usage_reported_calls: 1, thoughts_reported_calls: 1 });
  });

  it.each([
    ['数値ではない', '"7"'],
    ['負', '-1'],
    ['小数', '1.5'],
    ['非有限', '1e309'],
  ])('使用量が読めない（%s）ときは合計にも分母にも足さない', async (_label, value) => {
    const updates = watchUsageUpdates();
    await expectReply(await chat('STOP', `{"promptTokenCount":${value},"candidatesTokenCount":${value},"thoughtsTokenCount":${value}}`));
    expectUsage(1);
    expect(updates()).toBe(0);
  });

  it.each([
    {
      label: '使用量あり', metadata: '{"promptTokenCount":13,"candidatesTokenCount":8,"thoughtsTokenCount":2}',
      values: { prompt_tokens: 13, candidates_tokens: 8, thoughts_tokens: 2,
        max_candidates_tokens: 8, max_thoughts_tokens: 2, prompt_reported_calls: 1, usage_reported_calls: 1, thoughts_reported_calls: 1 },
    },
    { label: '使用量なし', metadata: undefined, values: {} },
  ])('MAX_TOKENS（$label）の打ち切りを数えて 503 を返す', async ({ metadata, values }) => {
    const logs = captureLogs();
    const updates = watchUsageUpdates();
    const response = await chat('MAX_TOKENS', metadata);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual(AI_UNAVAILABLE);
    expectUsage(1, { max_tokens_hits: 1, ...values });
    expect(updates()).toBe(1);
    expectFixedLog(logs.lines());
    expect(logs.lines()).toBe('contact-chat:llm_output_max_tokens');
  });

  it.each(['STOP', 'MAX_TOKENS'] as const)('使用量の保存が失敗しても %s の応答を返し、固定コードを出す', async (finishReason) => {
    const logs = captureLogs();
    const updates = watchUsageUpdates();
    db.exec(`CREATE TRIGGER reject_usage BEFORE UPDATE OF prompt_tokens ON chat_daily_usage
      BEGIN SELECT RAISE(ABORT, '53127 ${LEAK}'); END;`);
    const response = await chat(finishReason, '{"promptTokenCount":53127,"candidatesTokenCount":8,"thoughtsTokenCount":2}');
    expectUsage(1);
    expect(updates()).toBe(1);
    expectFixedLog(logs.lines());
    if (finishReason === 'STOP') {
      await expectReply(response);
      expect(logs.lines()).toBe('contact-chat:usage_storage_failed');
    } else {
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual(AI_UNAVAILABLE);
      expect(logs.lines().split('\n').sort()).toEqual([
        'contact-chat:llm_output_max_tokens', 'contact-chat:usage_storage_failed',
      ]);
    }
  });
});

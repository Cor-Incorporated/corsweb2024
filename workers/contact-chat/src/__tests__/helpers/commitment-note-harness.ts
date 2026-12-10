import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { SQLInputValue } from 'node:sqlite';
import { expect, it, vi } from 'vitest';
import { COMMITMENT_STATE_KEYS } from '../../commitment-state';
import worker from '../../index';
import { resetRateLimits } from '../../security';
import { decryptText } from '../../storage';
import type { ChatLocale, ChatMessage, ChatMode, ContactIntent, Env } from '../../types';
import { envFor, openDatabase, SECRET } from '../document-test-kit';

export interface ChatInput {
  sessionId?: string;
  locale?: ChatLocale;
  mode?: ChatMode;
  source?: string;
  intent?: ContactIntent;
  messages?: ChatMessage[];
}

interface ChatOptions {
  enabled?: string;
  path?: '/api/contact/chat' | '/api/contact/chat/start';
  ip?: string;
  useDb?: boolean;
  commitmentWrites?: number[];
}

const SITE = 'https://cor-jp.com';
const GATEWAY = 'https://gateway.example.test/generate';

export function createChatHarness(fields: Record<string, unknown> = {}, beforeReply?: () => Promise<void>) {
  resetRateLimits();
  const db = openDatabase();
  const { env } = envFor(db, {
    GOOGLE_CLOUD_PROJECT: 'test-project',
    VERTEX_GATEWAY_URL: GATEWAY,
    VERTEX_GATEWAY_SECRET: 'test-signing-key',
    // 栓が off のときの本文は、同じモデルで機能の前と同じ（golden）。golden は戻し先のモデルで固定する。
    VERTEX_MODEL: 'gemini-3.5-flash',
  });
  const requestBodies: string[] = [];
  const commitmentWrites: number[] = [];
  const requestWrites = new AsyncLocalStorage<number[] | undefined>();
  const binding = env.DB!;
  const prepare = binding.prepare.bind(binding);
  binding.prepare = (sql) => {
    const original = prepare(sql);
    if (!/^\s*UPDATE\s+contact_sessions\b/i.test(sql) || !sql.includes(COMMITMENT_STATE_KEYS.askedAt)) return original;
    const bind = original.bind.bind(original);
    original.bind = (...values) => {
      const bound = bind(...values);
      bound.run = async <T>() => {
        const statement = db.prepare(sql);
        const bindings = values as SQLInputValue[];
        const result = /\?\d+/.test(sql)
          ? statement.run(Object.fromEntries(bindings.map((value, index) => [String(index + 1), value])))
          : statement.run(...bindings);
        const changes = Number(result.changes);
        commitmentWrites.push(changes);
        requestWrites.getStore()?.push(changes);
        return { meta: { changes } } as D1Result<T>;
      };
      return bound;
    };
    return original;
  };

  const defaults = {
    reply: 'ご相談の内容を確認しました。',
    summary: '業務の相談',
    classification: 'genuine',
    readyForContact: false,
    contactKind: 'new-consultation',
  };
  let reply = { ...defaults, ...fields };
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input) !== GATEWAY || typeof init?.body !== 'string') {
      throw new Error('Unexpected outgoing request');
    }
    requestBodies.push(init.body);
    const text = JSON.stringify(reply);
    await beforeReply?.();
    return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] });
  }));

  return {
    db,
    requestBodies,
    commitmentWrites,
    setReply(next: Record<string, unknown>) {
      reply = { ...defaults, ...next };
    },
    chat(input: ChatInput | string, options: ChatOptions = {}) {
      const request = new Request(SITE + (options.path ?? '/api/contact/chat'), {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: SITE,
          'cf-connecting-ip': options.ip ?? '198.51.100.42',
        },
        body: typeof input === 'string' ? input : JSON.stringify(input),
      });
      const requestEnv = {
        ...env,
        DB: options.useDb === false ? undefined : binding,
        COMMITMENT_QUESTIONS_ENABLED: options.enabled,
      };
      return requestWrites.run(options.commitmentWrites, () => worker.fetch(request, requestEnv));
    },
    async readSession(sessionId: string) {
      const row = db.prepare(`
        SELECT structured_lead_json, summary_text, conversation_excerpt_ciphertext
        FROM contact_sessions WHERE session_id = ?
      `).get(sessionId) as {
        structured_lead_json: string;
        summary_text: string;
        conversation_excerpt_ciphertext: string;
      } | undefined;
      if (!row) throw new Error('Expected a saved session');
      return {
        structuredLeadJson: row.structured_lead_json,
        summary: row.summary_text,
        excerpt: await decryptText(SECRET, row.conversation_excerpt_ciphertext),
      };
    },
    close() {
      db.close();
      resetRateLimits();
      vi.unstubAllGlobals();
    },
  };
}

const GOLDEN_INPUTS: Record<string, ChatInput> = {
  'ja-single': {
    locale: 'ja',
    messages: [{ role: 'user', content: '社内の書類を検索しやすくしたいです。' }],
  },
  'en-single': {
    locale: 'en',
    messages: [{ role: 'user', content: 'Can you help us organize our maintenance records?' }],
  },
  'ja-industry-history': {
    locale: 'ja',
    source: 'industry-manufacturing',
    messages: [
      { role: 'user', content: '工場の申し送りをまとめる仕組みを相談したいです。' },
      { role: 'assistant', content: 'どのような記録をまとめたいですか？' },
      { role: 'user', content: '交代勤務の点検記録です。' },
    ],
  },
  'en-intent-history': {
    locale: 'en',
    intent: 'contract-dev',
    messages: [
      { role: 'user', content: 'We would like to build an internal approval tool.' },
      { role: 'assistant', content: 'What would your team use it to approve?' },
      { role: 'user', content: 'Requests to purchase replacement parts.' },
    ],
  },
};

export function registerGoldenRequestBodyTest(): void {
  it('off request body matches the golden', async () => {
    const harness = createChatHarness();
    try {
      const fingerprints: string[] = [];
      for (const [label, input] of Object.entries(GOLDEN_INPUTS)) {
        const countBefore = harness.requestBodies.length;
        const response = await harness.chat(input, { enabled: 'false' });
        expect(response.status, label).toBe(200);
        expect(harness.requestBodies, label).toHaveLength(countBefore + 1);
        const bytes = new TextEncoder().encode(harness.requestBodies[countBefore]);
        const hash = createHash('sha256').update(bytes).digest('hex');
        fingerprints.push(`${label}\t${bytes.byteLength}\t${hash}`);
      }

      if (process.env.PRINT_COMMITMENT_GOLDEN === '1') {
        console.log(['BEGIN_REQUEST_BODY_GOLDEN', ...fingerprints, 'END_REQUEST_BODY_GOLDEN'].join('\n'));
        return;
      }

      const expected = readFileSync(new URL('../fixtures/request-body-golden.txt', import.meta.url), 'utf8')
        .trimEnd().split('\n').filter((line) => !line.startsWith('#'));
      expect(fingerprints).toEqual(expected);
    } finally {
      harness.close();
    }
  });
}

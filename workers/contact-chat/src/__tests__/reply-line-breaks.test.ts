import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { parseChatResult } from '../index';
import { restoreEscapedLineBreaks, restoreEscapedLineBreaksInValues } from '../reply-text';
import { resetRateLimits } from '../security';
import { decryptText } from '../storage';
import { SECRET, envFor, openDatabase } from './document-test-kit';

afterEach(() => {
  resetRateLimits();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// バックスラッシュ + n の 2 字。model が改行を二重に escape したときに、parse の後に残る字。
const BS_N = '\\n';
const LF = '\n';

// 箇条書きの長い返事の形。段落の区切り・行頭の「・」・文の頭と尻の改行を含む。
const LONG_REPLY_LINES = [
  'ご質問ありがとうございます。',
  '',
  '主な特徴は以下の通りです。',
  '・項目A：説明の文です。',
  '・項目B：説明の文です。',
];
const LONG_REPLY_ESCAPED = BS_N + LONG_REPLY_LINES.join(BS_N) + BS_N; // 頭と尻にも 2 字
const LONG_REPLY_EXPECTED = LONG_REPLY_LINES.join(LF); // 戻して trim した形

/** model が改行を二重に escape した JSON の文字列。JSON.stringify に「2 字入りの文字列」を渡すと、この形になる。 */
function doubleEscapedModelText(fields: Record<string, unknown>): string {
  return JSON.stringify({ classification: 'genuine', readyForContact: false, ...fields });
}

describe('restoreEscapedLineBreaks — 戻す物・戻さない物', () => {
  it.each([
    ['LF の 2 字', `a${BS_N}b`, `a${LF}b`],
    ['CRLF の 4 字', `a\\r${BS_N}b`, `a${LF}b`],
    ['連続', `a${BS_N}${BS_N}b`, `a${LF}${LF}b`],
    ['文の頭と尻', `${BS_N}a${BS_N}`, `${LF}a${LF}`],
    ['CRLF と LF が混ざる', `a\\r${BS_N}b${BS_N}c`, `a${LF}b${LF}c`],
  ])('戻す: %s', (_label, input, expected) => {
    expect(restoreEscapedLineBreaks(input)).toBe(expected);
  });

  it.each([
    ['すでに escape された字面（バックスラッシュ 2 つ + n）', `a\\${BS_N}b`],
    ['tab の 2 字', 'a\\tb'],
    ['単独の CR の 2 字', 'a\\rb'],
    ['本物の改行', `a${LF}b`],
    ['本物の CRLF', 'a\r\nb'],
    ['バックスラッシュの無い文', '改行の無い短い返事です。'],
    ['空', ''],
  ])('戻さない: %s', (_label, input) => {
    expect(restoreEscapedLineBreaks(input)).toBe(input);
  });

  it('既知の取りこぼし: C:\\new のようにバックスラッシュの直後が n の綴りは、改行に変わる（PR の本文に明記した範囲）', () => {
    expect(restoreEscapedLineBreaks('C:\\new')).toBe(`C:${LF}ew`);
  });

  it('構造化の欄: 文字列の値だけ戻し、元の object は変えず、object でない値はそのまま返す', () => {
    const source = { purpose: `業務の整理${BS_N}詳細`, count: 3, nested: { keep: `x${BS_N}y` } };
    const out = restoreEscapedLineBreaksInValues(source) as Record<string, unknown>;
    expect(out.purpose).toBe(`業務の整理${LF}詳細`);
    expect(out.count).toBe(3);
    expect(out.nested).toEqual({ keep: `x${BS_N}y` });
    expect(source.purpose).toBe(`業務の整理${BS_N}詳細`);
    expect(restoreEscapedLineBreaksInValues('文字列')).toBe('文字列');
    expect(restoreEscapedLineBreaksInValues(null)).toBeNull();
    expect(restoreEscapedLineBreaksInValues([`a${BS_N}b`])).toEqual([`a${BS_N}b`]);
  });
});

describe('parseChatResult — 二重に escape された改行', () => {
  it('reply: 2 字が残らず、本物の改行になり、頭と尻は trim される', () => {
    const r = parseChatResult(doubleEscapedModelText({ reply: LONG_REPLY_ESCAPED }));
    expect(r.reply).not.toContain(BS_N);
    expect(r.reply).toBe(LONG_REPLY_EXPECTED);
  });

  it('summary: 2 字が残らない', () => {
    const r = parseChatResult(doubleEscapedModelText({
      reply: '確認しました。',
      summary: `目的を確認済み${BS_N}時期は未定`,
    }));
    expect(r.summary).not.toContain(BS_N);
    expect(r.summary).toBe(`目的を確認済み${LF}時期は未定`);
  });

  it('structuredLead の値: 2 字が残らない', () => {
    const r = parseChatResult(doubleEscapedModelText({
      reply: '確認しました。',
      structuredLead: { purpose: `業務の整理${BS_N}詳細は後日` },
    }));
    expect(r.structuredLead?.purpose).toBe(`業務の整理${LF}詳細は後日`);
  });

  it('要約の検査をすり抜けない: 2 字の後ろに役割ラベル行を隠した要約は、戻した後の検査で捨てられる', () => {
    const r = parseChatResult(doubleEscapedModelText({
      reply: '確認しました。',
      summary: `目的を確認済み${BS_N}ユーザー: 相談内容の続き`,
    }));
    expect(r.summary).not.toContain(BS_N);
    expect(r.summary).not.toContain('ユーザー');
    expect(r.summary).toContain('決定的fallback');
  });

  it('本物の改行（単一の escape）は、そのまま残る', () => {
    const r = parseChatResult(JSON.stringify({ reply: LONG_REPLY_LINES.join(LF), classification: 'genuine', readyForContact: false }));
    expect(r.reply).toBe(LONG_REPLY_EXPECTED);
  });

  it('改行の無い短い返事は変わらない', () => {
    const r = parseChatResult(doubleEscapedModelText({ reply: 'こんにちは。ご用件をお聞かせください。', summary: '挨拶のみ' }));
    expect(r.reply).toBe('こんにちは。ご用件をお聞かせください。');
    expect(r.summary).toBe('挨拶のみ');
  });
});

let ipCounter = 0;
function post(path: string, body: unknown): Request {
  ipCounter += 1;
  return new Request(`https://cor-jp.com${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'https://cor-jp.com',
      'cf-connecting-ip': `198.51.100.${(ipCounter % 200) + 20}`,
    },
    body: JSON.stringify(body),
  });
}

/** gateway が返す形（Worker が受け取る JSON の包み）の偽の応答。実の model は呼ばない。 */
function stubGateway(modelText: string) {
  const fetchMock = vi.fn(async (url: string) => {
    if (String(url).includes('generateContent')) {
      return new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: modelText }] } }] }), { status: 200 });
    }
    throw new Error(`unexpected fetch ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('handler を通す: gateway の包みの中の二重に escape された改行', () => {
  const gatewayEnv = {
    VERTEX_GATEWAY_URL: 'https://gateway.example/generateContent',
    VERTEX_GATEWAY_SECRET: 'gateway-secret',
    RESEND_API_KEY: 're_test',
  };

  it('客に返る reply・保存する要約・提出した要約に 2 字が残らず、本物の改行は残る', async () => {
    const db = openDatabase();
    const { env } = envFor(db, gatewayEnv);
    stubGateway(doubleEscapedModelText({
      reply: LONG_REPLY_ESCAPED,
      summary: `目的を確認済み${BS_N}時期は未定`,
      structuredLead: { purpose: `業務の整理${BS_N}詳細は後日` },
    }));

    const started = await worker.fetch(post('/api/contact/chat/start', {
      start: true, event: 'intent_selected', intent: 'contract-dev', source: 'cloudia', locale: 'ja',
    }), env);
    const { sessionId } = await started.json() as { sessionId: string };

    const chatted = await worker.fetch(post('/api/contact/chat', {
      sessionId, intent: 'contract-dev', source: 'cloudia', locale: 'ja',
      messages: [{ role: 'user', content: '御社の製品について教えてください' }],
    }), env);
    expect(chatted.status).toBe(200);
    const body = await chatted.json() as { reply: string; summary: string; structuredLead?: { purpose?: string } };
    // 客に返る文（画面はこの reply をそのまま吹き出しに入れる）
    expect(body.reply).not.toContain(BS_N);
    expect(body.reply).toBe(LONG_REPLY_EXPECTED);
    expect(body.summary).not.toContain(BS_N);
    expect(body.structuredLead?.purpose).toBe(`業務の整理${LF}詳細は後日`);

    // D1 に保存する会話の要約・欄
    const session = db.prepare('SELECT summary_text, structured_lead_json FROM contact_sessions WHERE session_id = ?')
      .get(sessionId) as { summary_text: string; structured_lead_json: string };
    expect(session.summary_text).not.toContain(BS_N);
    expect(session.summary_text).toBe(`目的を確認済み${LF}時期は未定`);
    expect((JSON.parse(session.structured_lead_json) as { purpose?: string }).purpose).toBe(`業務の整理${LF}詳細は後日`);

    // 提出した問い合わせに保存する要約（メールの要約の元）
    const submitted = await worker.fetch(post('/api/contact/submit', {
      sessionId, name: '山田太郎', email: 'taro@example.com', message: '相談です',
      intent: 'contract-dev', source: 'cloudia',
    }), env);
    expect(submitted.status).toBe(200);
    const { receiptId } = await submitted.json() as { receiptId: string };
    const stored = db.prepare('SELECT summary_ciphertext FROM submission_intake WHERE receipt_id = ?')
      .get(receiptId) as { summary_ciphertext: string };
    const summary = await decryptText(SECRET, stored.summary_ciphertext);
    expect(summary).not.toContain(BS_N);
    expect(summary).toBe(`目的を確認済み${LF}時期は未定`);
  });

  it('客が打った文は書き換えない: 客の文の中の 2 字は、model に渡す文にも残る', async () => {
    const db = openDatabase();
    const { env } = envFor(db, gatewayEnv);
    const fetchMock = stubGateway(doubleEscapedModelText({ reply: '確認しました。' }));
    const started = await worker.fetch(post('/api/contact/chat/start', {
      start: true, event: 'intent_selected', intent: 'contract-dev', source: 'cloudia', locale: 'ja',
    }), env);
    const { sessionId } = await started.json() as { sessionId: string };
    const visitorText = `改行の書き方は${BS_N}です`;
    const chatted = await worker.fetch(post('/api/contact/chat', {
      sessionId, intent: 'contract-dev', source: 'cloudia', locale: 'ja',
      messages: [{ role: 'user', content: visitorText }],
    }), env);
    expect(chatted.status).toBe(200);
    const sent = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body)) as {
      contents: Array<{ parts: Array<{ text: string }> }>;
    };
    expect(sent.contents.at(-1)?.parts[0]?.text).toBe(visitorText);
  });
});

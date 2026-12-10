import { expect, it, vi } from 'vitest';
import { COMMITMENT_NOTE_TEXTS } from '../../commitment-note';
import type { ChatMessage, ChatResult } from '../../types';
import { MAX_MESSAGE_LEN, MAX_MESSAGES } from '../../validate';
import { createChatHarness, type ChatInput } from './commitment-note-harness';

const LIMIT = 64 * 1024;
const OFF = { enabled: 'false' };
const ON = { enabled: 'true' };
const REPLY = '対象の検査記録は、現在どこに保管されていますか？';
const PURPOSE = '工場の検査記録を検索できる仕組みを作る';
const EXACT_NOTE = ['\n', COMMITMENT_NOTE_TEXTS.ja.marker, ...COMMITMENT_NOTE_TEXTS.ja.items].join('\n');
const FIRST_USER = '検査記録を検索する仕組みの開発を相談したいです。';
const LAST_USER = 'まずは製造ラインの日報を探せるようにしたいです。';
const NEXT_USER = '日報は部署の共有フォルダに保管しています。';
const TEST_ADDRESS = `住所：${'例'.repeat(40)}。`;

type Harness = ReturnType<typeof createChatHarness>;
type GatewayBody = {
  contents: Array<{ parts: Array<{ text: string }> }>;
  generationConfig: { responseSchema?: { properties: Record<string, unknown> } };
  systemInstruction: { parts: Array<{ text: string }> };
};

function byteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

function padHistory(messages: ChatMessage[], extraBytes: number, chunk: string): ChatMessage[] {
  expect(extraBytes, '履歴を増やすためのバイト数').toBeGreaterThan(0);
  const perMessage = Math.floor(extraBytes / messages.length);
  const remainder = extraBytes % messages.length;
  const chunkBytes = byteLength(chunk);
  return messages.map((message, index) => {
    const targetBytes = perMessage + (index < remainder ? 1 : 0);
    const tail = targetBytes % chunkBytes;
    const content = message.content + chunk.repeat(Math.floor(targetBytes / chunkBytes))
      + '例'.repeat(Math.floor(tail / 3)) + 'x'.repeat(tail % 3);
    expect(content.length).toBeLessThanOrEqual(MAX_MESSAGE_LEN);
    return { ...message, content };
  });
}

function conversation(length: number): ChatMessage[] {
  return Array.from({ length }, (_, index) => index % 2 === 0
    ? { role: 'assistant', content: '内容を確認しました。検査記録についてお聞かせください。' }
    : { role: 'user', content: index === length - 1 ? LAST_USER : FIRST_USER });
}

async function newSession(harness: Harness): Promise<string> {
  const response = await harness.chat({ messages: [], locale: 'ja' }, { path: '/api/contact/chat/start' });
  expect(response.status).toBe(200);
  const { sessionId } = await response.json() as { sessionId: string };
  expect(sessionId).toBeTypeOf('string');
  return sessionId;
}

async function observe(harness: Harness, input: ChatInput, options: typeof ON) {
  const fetchCount = vi.mocked(fetch).mock.calls.length;
  const bodyCount = harness.requestBodies.length;
  const response = await harness.chat(input, options);
  expect.soft(response.status, '通常の受付を続ける').toBe(200);
  expect.soft(vi.mocked(fetch).mock.calls.length - fetchCount, '受付のための呼び出しは一度').toBe(1);
  const raw = harness.requestBodies[bodyCount];
  expect.soft(raw, '送信された本文を記録する').toBeDefined();
  if (raw) expect.soft(byteLength(raw), '送信された本文は上限以下').toBeLessThanOrEqual(LIMIT);
  const visible = await response.json() as Partial<ChatResult>;
  expect.soft(visible).toMatchObject({
    classification: 'genuine',
    readyForContact: false,
    stage: 'qualifying',
    structuredLead: { purpose: PURPOSE },
  });
  return { raw, body: raw ? JSON.parse(raw) as GatewayBody : undefined, visible };
}

async function checkBrowserLimit(harness: Harness): Promise<void> {
  const sessionId = await newSession(harness);
  const base = { locale: 'ja', mode: 'intake', sessionId } as const;
  const prior = conversation(MAX_MESSAGES - 2);
  const withReply = (history: ChatMessage[], reply: string) => ({
    ...base,
    messages: [...history, { role: 'assistant' as const, content: reply }],
  });
  const nextInput = (history: ChatMessage[], reply: string): ChatInput => ({
    ...base,
    messages: [...withReply(history, reply).messages, { role: 'user', content: NEXT_USER }],
  });
  // 受付に届く本文と送信される本文の境界を別々に測れるよう、伏せられる架空の住所を含める。
  const history = padHistory(prior, LIMIT - byteLength(JSON.stringify(nextInput(prior, REPLY))), TEST_ADDRESS);
  // 次の訪問者の発言を含めず、履歴と追記付きの返答だけで上限を超える。
  expect(byteLength(JSON.stringify(withReply(history, REPLY)))).toBeLessThan(LIMIT);
  expect(byteLength(JSON.stringify(withReply(history, REPLY + EXACT_NOTE)))).toBeGreaterThan(LIMIT);
  expect(byteLength(JSON.stringify(nextInput(history, REPLY)))).toBe(LIMIT);
  expect((REPLY + EXACT_NOTE).length).toBeLessThanOrEqual(MAX_MESSAGE_LEN);

  const first = await observe(harness, { ...base, messages: history }, ON);
  expect.soft(first.body?.generationConfig.responseSchema?.properties).toHaveProperty('contactKind');
  expect.soft(first.visible.reply, '次の本文が上限を超えるときは通常の返答を維持する').toBe(REPLY);
  if (first.visible.reply !== undefined) {
    await observe(harness, nextInput(history, first.visible.reply), ON);
  }
}

async function checkGatewayLimit(harness: Harness): Promise<void> {
  const messages = conversation(MAX_MESSAGES);
  const off = await observe(harness, { messages, sessionId: await newSession(harness) }, OFF);
  const on = await observe(harness, { messages, sessionId: await newSession(harness) }, ON);
  expect.soft(off.body?.generationConfig.responseSchema?.properties).not.toHaveProperty('contactKind');
  expect.soft(on.body?.generationConfig.responseSchema?.properties).toHaveProperty('contactKind');
  expect.soft(on.body?.systemInstruction.parts.some(part => part.text.includes('contactKind')),
    '栓がオンなら判定欄の指示を送る').toBe(true);
  expect.soft(on.visible.reply, 'スキーマ付きの経路では三つの確認事項を添える').toBe(REPLY + EXACT_NOTE);
  if (off.raw === undefined || on.raw === undefined) return;

  const offBytes = byteLength(off.raw);
  const onBytes = byteLength(on.raw);
  expect.soft(onBytes, '指示と判定欄を追加した本文は従来の本文より長い').toBeGreaterThan(offBytes);

  const oldLimit = padHistory(messages, LIMIT - offBytes, '例');
  const oldAtLimit = await observe(harness, { messages: oldLimit, sessionId: await newSession(harness) }, OFF);
  expect.soft(oldAtLimit.raw && byteLength(oldAtLimit.raw)).toBe(LIMIT);
  expect.soft(oldAtLimit.body?.generationConfig.responseSchema, '栓がオフなら 64 KiB ちょうどでスキーマを保つ').toBeDefined();

  const extraBytes = LIMIT + 1 - onBytes;
  const long = padHistory(messages, extraBytes, '例');
  const longInput = (sessionId: string) => ({ messages: long, sessionId });
  const offInput = longInput(await newSession(harness));
  expect(byteLength(JSON.stringify(offInput))).toBeLessThan(LIMIT);
  const offNearLimit = await observe(harness, offInput, OFF);
  const onAtLimit = await observe(harness, longInput(await newSession(harness)), ON);
  expect.soft(offNearLimit.body?.generationConfig.responseSchema !== undefined,
    '栓がオフなら従来の本文の長さでスキーマの有無が決まる').toBe(offBytes + extraBytes <= LIMIT);
  expect.soft(onAtLimit.body?.generationConfig.responseSchema, 'スキーマを含む本文が上限を一バイト超える').toBeUndefined();
  expect.soft(onAtLimit.body?.contents.map(turn => turn.parts[0].text).join('\n') === long.map(turn => turn.content).join('\n'),
    'スキーマなしでも履歴を保持する').toBe(true);
  expect.soft(onAtLimit.visible.reply, '相談に該当する分類が返ってもスキーマなしでは添えない').toBe(REPLY);
}

export function registerCommitmentNoteBoundaryTest(): void {
  it('6. 64 KiB の前後で受付を維持し、スキーマなしの返答には確認事項を添えない', async () => {
    const harness = createChatHarness({
      reply: REPLY,
      contactKind: 'new-consultation',
      structuredLead: { purpose: PURPOSE },
    });
    try {
      await checkBrowserLimit(harness);
      await checkGatewayLimit(harness);
    } finally {
      harness.close();
    }
  });
}

export function registerCommitmentNoteHeadroomTests(): void {
  it.each([
    ['既存 ID で次の発言が上限ちょうどなら追記する', true, 0],
    ['初回で次の発言と新しい ID が上限ちょうどなら追記する', false, 0],
    ['既存 ID で次の発言が上限を 1 バイト超えるなら追記せず次の発言を受け付ける', true, 1],
    ['初回で次の発言と新しい ID が上限を 1 バイト超えるなら追記せず次の発言を受け付ける', false, 1],
  ] as const)('%s', async (_name, hasSessionId, excess) => {
    const harness = createChatHarness({
      reply: REPLY,
      contactKind: 'new-consultation',
      structuredLead: { purpose: PURPOSE },
    });
    try {
      const sessionId = hasSessionId ? await newSession(harness) : undefined;
      const base = { locale: 'ja', mode: 'intake', sessionId } as const;
      const nextSessionId = sessionId ?? '00000000-0000-4000-8000-000000000000';
      const prior = conversation(MAX_MESSAGES - 2);
      // 対になる文字のないサロゲートは JSON で 1 コード単位が 6 バイトになる。
      const visitor: ChatMessage = { role: 'user', content: '\ud800'.repeat(MAX_MESSAGE_LEN) };
      const withReply = (history: ChatMessage[], reply: string): ChatMessage[] => [
        ...history, { role: 'assistant', content: reply },
      ];
      const nextInput = (history: ChatMessage[], reply: string, issuedId: string): ChatInput => ({
        ...base,
        sessionId: issuedId,
        messages: [...withReply(history, reply), visitor],
      });
      const extendedReply = REPLY + EXACT_NOTE;
      const bytes = (input: ChatInput) => byteLength(JSON.stringify(input));
      const history = padHistory(prior, LIMIT + excess - bytes(nextInput(prior, extendedReply, nextSessionId)), TEST_ADDRESS);
      expect(bytes({ ...base, messages: withReply(history, extendedReply) })).toBeLessThan(LIMIT);
      expect(bytes(nextInput(history, extendedReply, nextSessionId))).toBe(LIMIT + excess);
      expect(bytes(nextInput(history, REPLY, nextSessionId))).toBeLessThan(LIMIT);

      const first = await observe(harness, { ...base, messages: history }, ON);
      expect(first.body?.generationConfig.responseSchema?.properties).toHaveProperty('contactKind');
      expect.soft(first.visible.reply, '次の発言の余りに応じて追記する').toBe(excess === 0 ? extendedReply : REPLY);
      const { reply, sessionId: issuedId } = first.visible;
      if (reply === undefined || issuedId === undefined) throw new Error('返答とセッション ID が必要です');

      const following = await harness.chat(nextInput(history, reply, issuedId), ON);
      expect.soft(following.status, '返答を含む次の発言を受け付ける').toBe(200);
    } finally {
      harness.close();
    }
  });
}

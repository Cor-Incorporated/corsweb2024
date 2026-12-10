import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COMMITMENT_STATE_KEYS } from '../commitment-state';
import { CONTACT_LOG_EVENTS } from '../log';
import * as storage from '../storage';
import type { ChatResult } from '../types';
import * as testKit from './document-test-kit';
import { createChatHarness, type ChatInput } from './helpers/commitment-note-harness';

const { askedAt, nonConsultationPurposeHash } = COMMITMENT_STATE_KEYS;
const ON = { enabled: 'true' };
const reply = '集計した記録はどこで使いますか？';
const purpose = '点検記録の転記を減らす';
const consultation = {
  messages: [
    { role: 'user', content: '点検記録を集計する仕組みを開発したいです。' },
    { role: 'assistant', content: '今はどのように集計していますか？' },
    { role: 'user', content: '毎週、紙の記録を表に転記しています。' },
  ],
} satisfies ChatInput;
const existingMatter = {
  messages: [{ role: 'user', content: '以前お願いした点検記録の件について確認したいです。' }],
} satisfies ChatInput;
const consultationResult = {
  reply,
  contactKind: 'new-consultation',
  structuredLead: { purpose },
};
const existingMatterResult = { ...consultationResult, contactKind: 'existing-matter' };

type ChatHarness = ReturnType<typeof createChatHarness>;

async function accepted(response: Response): Promise<ChatResult & { sessionId: string }> {
  expect(response.status).toBe(200);
  const result = await response.json() as ChatResult;
  expect(result.sessionId).toEqual(expect.any(String));
  return result as ChatResult & { sessionId: string };
}

async function savedLead(harness: ChatHarness, sessionId: string): Promise<Record<string, unknown>> {
  const saved = await harness.readSession(sessionId);
  return JSON.parse(saved.structuredLeadJson);
}

describe('任意の確認事項の予約と前の用件', () => {
  let harness: ChatHarness | undefined;

  function useChat(fields: Record<string, unknown> = consultationResult, beforeReply?: () => Promise<void>): ChatHarness {
    harness = createChatHarness(fields, beforeReply);
    return harness;
  }

  afterEach(() => {
    harness?.close();
    harness = undefined;
    vi.restoreAllMocks();
  });

  it('会話を読んだ後に別の要求が同じ用件を記録すると、予約の SQL が止める', async () => {
    let interleave: (() => Promise<void>) | undefined;
    const chat = useChat(consultationResult, async () => {
      const pending = interleave;
      interleave = undefined;
      await pending?.();
    });
    const { sessionId } = await accepted(await chat.chat({ messages: [] }, { path: '/api/contact/chat/start' }));
    expect(await savedLead(chat, sessionId)).not.toHaveProperty(nonConsultationPurposeHash);

    interleave = async () => {
      chat.setReply(existingMatterResult);
      const previous = await accepted(await chat.chat({ ...existingMatter, sessionId }, { ...ON, ip: '198.51.100.43' }));
      expect(previous.sessionId).toBe(sessionId);
      expect(await savedLead(chat, sessionId)).toHaveProperty(nonConsultationPurposeHash, expect.any(String));
    };
    const result = await accepted(await chat.chat({ ...consultation, sessionId }, ON));

    expect(result.reply).toBe(reply);
    expect(chat.commitmentWrites).toEqual([0]);
    expect(await savedLead(chat, sessionId)).not.toHaveProperty(askedAt);
  });

  it('読み取り時点で前の用件と一致する場合は、予約を試みない', async () => {
    const chat = useChat(existingMatterResult);
    const reserve = vi.spyOn(storage, 'reserveCommitmentNote');
    const { sessionId } = await accepted(await chat.chat(existingMatter, ON));
    expect(await savedLead(chat, sessionId)).toHaveProperty(nonConsultationPurposeHash, expect.any(String));

    chat.setReply(consultationResult);
    const result = await accepted(await chat.chat({ ...consultation, sessionId }, ON));

    expect(result.reply).toBe(reply);
    expect(reserve).not.toHaveBeenCalled();
  });

  it('前の用件のハッシュは PII_HMAC_KEY で作る', async () => {
    const chat = useChat(existingMatterResult);
    const { sessionId } = await accepted(await chat.chat(existingMatter, ON));
    const expectedHash = createHmac('sha256', testKit.HMAC).update(purpose).digest('hex').slice(0, 32);

    expect(await savedLead(chat, sessionId)).toEqual({ purpose, [nonConsultationPurposeHash]: expectedHash });
  });

  it.each([
    { title: '既存の件の用件を記録しない', input: existingMatter, fields: existingMatterResult },
    { title: '新しい相談の追記を予約しない', input: consultation, fields: consultationResult },
  ])('鍵が無いときは$title', async ({ input, fields }) => {
    const { envFor } = testKit;
    vi.spyOn(testKit, 'envFor').mockImplementation((db, extra) => envFor(db, { ...extra, PII_HMAC_KEY: undefined }));
    const chat = useChat(fields);
    const reserve = vi.spyOn(storage, 'reserveCommitmentNote');
    const record = vi.spyOn(storage, 'recordNonConsultationPurpose');
    const result = await accepted(await chat.chat(input, ON));

    expect(result.reply).toBe(reply);
    expect(await savedLead(chat, result.sessionId)).toEqual({ purpose });
    expect(reserve).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
  });

  it('DB が無いときは追記しない', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = await accepted(await useChat().chat(consultation, { ...ON, useDb: false }));

    expect(result.reply).toBe(reply);
    expect(result.stage).toBe('qualifying');
    expect(result.readyForContact).toBe(false);
  });

  it.each([
    { title: '追記予約', field: askedAt, input: consultation, fields: consultationResult, ready: false, stage: 'qualifying' },
    { title: '前の用件の記録', field: nonConsultationPurposeHash, input: existingMatter, fields: existingMatterResult, ready: true, stage: 'ready' },
  ])('$title の更新に失敗しても、200 の応答は変えず、固定コードだけを警告する', async ({ field, input, fields, ready, stage }) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const chat = useChat({ ...fields, readyForContact: ready });
    const baseline = await accepted(await chat.chat(input, { enabled: 'false' }));
    chat.db.exec(`
      CREATE TRIGGER reject_commitment_update
      BEFORE UPDATE OF structured_lead_json ON contact_sessions
      WHEN json_extract(NEW.structured_lead_json, '$.${field}') IS NOT json_extract(OLD.structured_lead_json, '$.${field}')
      BEGIN
        SELECT RAISE(ABORT, 'private record 12345');
      END;
    `);

    const result = await accepted(await chat.chat({ ...input, sessionId: baseline.sessionId }, ON));

    expect(baseline).toMatchObject({ reply, stage, readyForContact: ready });
    expect(result).toEqual(baseline);
    expect(warn.mock.calls).toEqual([['contact-chat:commitment_state_failed']]);
    expect(error).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();
    expect(CONTACT_LOG_EVENTS).toContain('commitment_state_failed');
    expect(await savedLead(chat, result.sessionId)).toEqual({ purpose });
  });
});

import { describe, expect, it, vi } from 'vitest';
import { COMMITMENT_NOTE_TEXTS } from '../commitment-note';
import { COMMITMENT_STATE_KEYS } from '../commitment-state';
import worker from '../index';
import * as storage from '../storage';
import type { ChatResult } from '../types';
import { deliver, envFor, stubResend } from './document-test-kit';
import { createChatHarness, type ChatInput } from './helpers/commitment-note-harness';

const { askedAt, nonConsultationPurposeHash } = COMMITMENT_STATE_KEYS;
const enabled = { enabled: 'true' };
const previousPurpose = '納品済みの管理画面を確認する';
const currentPurpose = '点検記録の転記を減らす';
const messages = [
  { role: 'user', content: '点検記録の集計を楽にする仕組みを開発したいです。' },
  { role: 'assistant', content: '今はどのように集計していますか？' },
  { role: 'user', content: '毎週、紙の記録を表に転記しています。' },
] satisfies NonNullable<ChatInput['messages']>;

type ChatHarness = ReturnType<typeof createChatHarness>;

async function accepted(response: Response): Promise<ChatResult & { sessionId: string }> {
  expect(response.status).toBe(200);
  const result = await response.json() as ChatResult;
  expect(result.sessionId).toEqual(expect.any(String));
  return result as ChatResult & { sessionId: string };
}

async function sessionWithBothKeys(harness: ChatHarness): Promise<string> {
  harness.setReply({ contactKind: 'existing-matter', structuredLead: { purpose: previousPurpose } });
  const previous = await accepted(await harness.chat({
    messages: [{ role: 'user', content: '納品済みの管理画面について確認したいです。' }],
  }, enabled));
  harness.setReply({ contactKind: 'new-consultation', structuredLead: { purpose: currentPurpose } });
  const current = await accepted(await harness.chat({ sessionId: previous.sessionId, messages }, enabled));
  expect(current.sessionId).toBe(previous.sessionId);
  expect(current.reply).toContain(COMMITMENT_NOTE_TEXTS.ja.marker);
  const saved = await harness.readSession(current.sessionId);
  expect(JSON.parse(saved.structuredLeadJson)).toEqual({
    purpose: currentPurpose,
    [askedAt]: expect.any(Number),
    [nonConsultationPurposeHash]: expect.stringMatching(/^[a-f0-9]{32}$/),
  });
  return current.sessionId;
}

describe('任意の確認事項の予約キー', () => {
  it('提出時に組み直したリード・受付記録・社内通知から予約キーを除く', async () => {
    const harness = createChatHarness();
    const createSubmission = vi.spyOn(storage, 'createSubmission');
    try {
      const sessionId = await sessionWithBothKeys(harness);
      const { env, queue } = envFor(harness.db, { RESEND_API_KEY: 'test-mail-key' });
      const mail = stubResend();
      const submitted = await worker.fetch(new Request('https://cor-jp.com/api/contact/submit', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'https://cor-jp.com', 'cf-connecting-ip': '198.51.100.42' },
        body: JSON.stringify({
          sessionId,
          name: '山田太郎',
          email: 'visitor@example.test',
          message: '点検記録の転記について相談したいです。',
          shareConversation: true,
          structuredLead: { industryRole: '工場の設備管理', [askedAt]: 1, [nonConsultationPurposeHash]: 'browser-value' },
        }),
      }), env);
      expect(submitted.status).toBe(200);
      const { receiptId } = await submitted.json() as { receiptId: string };
      const expectedLead = { purpose: currentPurpose, industryRole: '工場の設備管理' };
      expect(createSubmission).toHaveBeenCalledOnce();
      expect(createSubmission.mock.calls[0][1].structuredLead).toEqual(expectedLead);

      const intake = harness.db.prepare('SELECT structured_lead_json FROM submission_intake WHERE receipt_id = ?')
        .get(receiptId) as { structured_lead_json: string };
      expect(JSON.parse(intake.structured_lead_json)).toEqual(expectedLead);
      const notification = queue.sent.find(({ messageType }) => messageType === 'internal');
      if (!notification) throw new Error('Expected an internal notification');
      expect(await deliver(env, notification)).toEqual({ acked: 1, retried: 0 });
      expect(mail.calls).toHaveLength(1);
      expect(mail.calls[0].text).toContain(currentPurpose);
      expect(mail.calls[0].text).toContain(expectedLead.industryRole);
      expect(mail.calls[0].text).not.toContain(askedAt);
      expect(mail.calls[0].text).not.toContain(nonConsultationPurposeHash);
    } finally {
      createSubmission.mockRestore();
      harness.close();
    }
  });

  it('後続の会話でリードの一部を保存しても両方の予約キーを保つ', async () => {
    const harness = createChatHarness();
    try {
      const sessionId = await sessionWithBothKeys(harness);
      const before = await harness.readSession(sessionId);
      const updatedLead = { industryRole: '設備管理の担当者' };
      harness.setReply({ structuredLead: updatedLead });
      const next = await accepted(await harness.chat({ sessionId, messages }, enabled));
      expect(next.sessionId).toBe(sessionId);
      expect(next.structuredLead).toEqual(updatedLead);
      const after = await harness.readSession(sessionId);
      expect(JSON.parse(after.structuredLeadJson)).toEqual({ ...JSON.parse(before.structuredLeadJson), ...updatedLead });
    } finally {
      harness.close();
    }
  });

  it('不正な JSON と空文字の行は予約キーの更新前に保存が失敗し 503 を返す', async () => {
    const harness = createChatHarness();
    const reserve = vi.spyOn(storage, 'reserveCommitmentNote');
    const record = vi.spyOn(storage, 'recordNonConsultationPurpose');
    try {
      const corrupt = harness.db.prepare('UPDATE contact_sessions SET structured_lead_json = ? WHERE session_id = ?');
      for (const contactKind of ['new-consultation', 'existing-matter'] as const) {
        harness.setReply({ contactKind, structuredLead: { purpose: currentPurpose } });
        for (const invalid of ['', '{']) {
          const label = `${contactKind} / ${invalid || '空文字'}`;
          const active = await accepted(await harness.chat({ messages: [] }, { path: '/api/contact/chat/start' }));
          corrupt.run(invalid, active.sessionId);
          const callsBefore = harness.requestBodies.length;
          const response = await harness.chat({ sessionId: active.sessionId, messages }, enabled);
          expect(harness.requestBodies, label).toHaveLength(callsBefore + 1);
          expect(response.status, label).toBe(503);
          expect(await response.json(), label).toEqual({ error: 'チャットを保存できません。時間をおいて再試行してください' });
          expect((await harness.readSession(active.sessionId)).structuredLeadJson, label).toBe(invalid);
        }
      }
      expect(reserve).not.toHaveBeenCalled();
      expect(record).not.toHaveBeenCalled();
    } finally {
      reserve.mockRestore();
      record.mockRestore();
      harness.close();
    }
  });
});

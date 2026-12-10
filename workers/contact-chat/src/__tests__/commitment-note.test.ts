import { describe, expect, it } from 'vitest';
import { buildCommitmentNote, COMMITMENT_NOTE_TEXTS, stripCommitmentNote } from '../commitment-note';
import type { ChatLocale, ChatMessage, ChatResult } from '../types';
import { MAX_CONVERSATION_TURN_LEN, MAX_MESSAGE_LEN } from '../validate';
import { registerCommitmentNoteScoringTest } from './commitment-note-scoring.cases';
import { registerCommitmentNoteBoundaryTest } from './helpers/commitment-note-boundary';
import { createChatHarness, registerGoldenRequestBodyTest, type ChatInput } from './helpers/commitment-note-harness';

const ON = { enabled: 'true' };
const OFF = { enabled: 'false' };
const reply = '集計した記録をどこで使うか教えてください。';
const summary = '点検記録の集計作業に関する相談';
const currentPurpose = '紙の点検記録の集計作業を減らす';
const consultation = {
  locale: 'ja',
  messages: [
    { role: 'user', content: '点検記録を集計する仕組みを開発したいです。' },
    { role: 'assistant', content: '今、どの作業に時間がかかっていますか？' },
    { role: 'user', content: '毎週、紙の点検記録を表に転記しています。この作業を減らしたいです。' },
  ],
} satisfies ChatInput;
const consultationResult = {
  reply,
  summary,
  classification: 'genuine',
  readyForContact: false,
  contactKind: 'new-consultation',
  structuredLead: { purpose: currentPurpose },
};
const japaneseNote = {
  marker: 'あわせて、差し支えなければ次の点も教えてください（お答えにならなくても、ご相談は進められます）。',
  items: [
    '① 時期と、ご予算の目安',
    '② 最初のお話に、導入を決める方が同席できそうか',
    '③ 社内で担当をお決めいただけそうか',
  ],
};
const japaneseFinalReply = reply + '\n\n' + japaneseNote.marker + '\n' + japaneseNote.items.join('\n');
const englishReply = 'Where will your team use the compiled records?';
const englishFinalReply = englishReply + '\n\n' + [
  'If you are comfortable sharing, a few more points would help (you can skip any of them and we can still proceed).',
  '1) Your timing and rough budget',
  '2) Whether a decision-maker can join the first conversation',
  '3) Whether someone inside your company can be assigned to carry the work',
].join('\n');
const englishConsultation = {
  locale: 'en',
  messages: [
    { role: 'user', content: 'We want to automate how we compile our inspection records.' },
    { role: 'assistant', content: 'How do you compile them today?' },
    { role: 'user', content: 'We retype the paper records every week.' },
  ],
} satisfies ChatInput;
const englishConsultationResult = {
  ...consultationResult,
  reply: englishReply,
  summary: 'Compiling inspection records',
  structuredLead: { purpose: 'Automate compilation of inspection records' },
};

function note(locale: ChatLocale): string {
  const { marker, items } = COMMITMENT_NOTE_TEXTS[locale];
  return `\n\n${[marker, ...items].join('\n')}`;
}

async function accepted(response: Response): Promise<ChatResult & { sessionId: string }> {
  expect(response.status).toBe(200);
  const result = await response.json() as ChatResult;
  expect(result.sessionId).toEqual(expect.any(String));
  return result as ChatResult & { sessionId: string };
}

function sentMessages(body: string): string[] {
  const request = JSON.parse(body) as { contents: { parts: { text: string }[] }[] };
  return request.contents.flatMap(({ parts }) => parts.map(({ text }) => text));
}

describe('任意の確認事項', () => {
  it('1. 日英の追記だけを送信履歴と保存した抜粋から取り除く', async () => {
    const h = createChatHarness(consultationResult);
    try {
      for (const locale of ['ja', 'en'] as const) {
        const { marker, items } = COMMITMENT_NOTE_TEXTS[locale];
        const base = locale === 'ja' ? '点検記録について確認しました。' : 'I understand how you use inspection records.';
        const longReply = (locale === 'ja' ? '記録を確認しました。' : 'I reviewed the records. ').repeat(MAX_MESSAGE_LEN);
        const markerFragment = marker.slice(0, 17);
        const numberedFragment = items[0].slice(0, 1);
        const cutAtEnd = (suffix: string): string => longReply.slice(0, MAX_MESSAGE_LEN - suffix.length - 1) + '。';
        const beforeMarker = cutAtEnd(`\n\n${markerFragment}`);
        const beforeNumber = cutAtEnd(`\n\n${marker}\n${numberedFragment}`);
        const ordinaryReply = `${base}\n\n${markerFragment}`;
        const samples = [
          { name: '目印の途中', content: beforeMarker + note(locale), kept: beforeMarker },
          { name: '番号の途中', content: beforeNumber + note(locale), kept: beforeNumber },
          { name: '追記の全文', content: base + note(locale), kept: base },
          { name: '同じ接頭辞で終わる通常文', content: ordinaryReply, kept: ordinaryReply },
        ];
        const firstVisitor = locale === 'ja' ? '点検記録の集計について相談したいです。' : 'I need help compiling inspection records.';
        const lastVisitor = locale === 'ja' ? '集計した表は毎週の会議で使います。' : 'We use the compiled records at our weekly meeting.';
        for (const options of [ON, OFF]) {
          const requestLocale = options === ON ? locale : (locale === 'ja' ? 'en' : 'ja');
          for (const { name, content, kept } of samples) {
            const response = await h.chat({
              locale: requestLocale,
              messages: [
                { role: 'user', content: firstVisitor },
                { role: 'assistant', content },
                { role: 'user', content: lastVisitor },
              ],
            }, options);
            const result = await accepted(response);
            const label = `${locale} / ${options.enabled} / ${name}`;
            const sent = sentMessages(h.requestBodies.at(-1)!);
            expect.soft([sent.length, sent[0], sent[2]], label).toEqual([3, firstVisitor, lastVisitor]);
            expect.soft(sent[1]?.slice(0, kept.length) === kept, `${label} / 残す本文`).toBe(true);
            expect.soft(sent[1]?.slice(kept.length), `${label} / 余分な末尾`).toBe('');
            const saved = await h.readSession(result.sessionId);
            const assistantExcerpt = kept.replace(/\s+/g, ' ').trim().slice(0, MAX_CONVERSATION_TURN_LEN);
            const excerpt = `訪問者: ${firstVisitor}\nCloudia: ${assistantExcerpt}\n訪問者: ${lastVisitor}`;
            expect.soft(saved.excerpt, label).toBe(excerpt);
            expect.soft(saved.summary, label).toBe(summary);
          }
        }
        const messages: ChatMessage[] = [{ role: 'assistant', content: base }];
        const built = buildCommitmentNote(locale);
        expect.soft(built, locale).toBe(note(locale));
        expect.soft(stripCommitmentNote([{ role: 'assistant', content: base + built }]), locale).toEqual(messages);
      }
    } finally {
      h.close();
    }
  });

  it('2. 現在の用件が未定か既存客の追加発注なら追記しない', async () => {
    const h = createChatHarness(consultationResult);
    try {
      const oldPurpose = '採用候補者の開発履歴を確認する';
      h.setReply({ ...consultationResult, contactKind: 'other', structuredLead: { purpose: oldPurpose } });
      const first: ChatMessage = { role: 'user', content: '採用候補者の開発履歴を確認する製品について聞きたいです。' };
      const old = await accepted(await h.chat({ messages: [first] }, ON));
      expect.soft(old.reply, '製品の問い合わせ').toBe(reply);
      h.setReply({ ...consultationResult, structuredLead: { purpose: oldPurpose } });
      const changed = await accepted(await h.chat({
        sessionId: old.sessionId,
        messages: [
          first,
          { role: 'assistant', content: old.reply },
          { role: 'user', content: '別件で、AIを使った開発も相談したいです。用途はまだ決まっていません。' },
        ],
      }, ON));
      expect.soft(changed.reply, '前の件の目的しかない').toBe(reply);

      h.setReply({ ...consultationResult, contactKind: 'existing-matter' });
      const existing = await accepted(await h.chat({
        intent: 'contract-dev',
        messages: [
          { role: 'user', content: '今、御社に在庫システムの保守をお願いしています。' },
          { role: 'assistant', content: '今日はどの件でのご連絡ですか？' },
          { role: 'user', content: '別件で、工場の点検記録を集計する仕組みを発注したいです。' },
        ],
      }, ON));
      expect.soft(existing.reply, '保守中の客の追加発注').toBe(reply);

      h.setReply(consultationResult);
      const fresh = await accepted(await h.chat(consultation, ON));
      expect.soft(fresh.reply, '今の用件が分かっている新規相談').toBe(reply + note('ja'));
    } finally {
      h.close();
    }
  });

  it('3. 辞退とフォーム希望を尊重し、フォーム開発の相談では追記する', async () => {
    const h = createChatHarness();
    try {
      const examples = [
        {
          name: '前の発言での辞退', locale: 'ja', add: false,
          first: '点検記録を集計したいです。予算や決裁の話は今は答えたくないです。',
          middle: '今の集計の流れを教えてください。',
          last: '毎週、紙の点検記録を表に転記しています。',
          purpose: currentPurpose, answer: reply,
        },
        {
          name: '英語の予算の辞退', locale: 'en', add: false,
          first: 'We want to automate how we compile our inspection records.',
          middle: 'How do you compile them today?',
          last: 'We retype the paper records. I would prefer not to discuss our budget.',
          purpose: 'Automate compilation of inspection records', answer: 'Where will your team use the compiled records?',
        },
        {
          name: '英語のフォーム希望', locale: 'en', add: false,
          first: 'We want to automate how we compile our inspection records.',
          middle: 'How do you compile them today?',
          last: 'We retype the paper records. Could you take me to the form, please?',
          purpose: 'Automate compilation of inspection records', answer: 'I understand how you compile the records.',
        },
        {
          name: '入力フォームの開発', locale: 'ja', add: true,
          first: '工場で使う入力フォームを開発したいです。',
          middle: 'どんな内容を入力するフォームですか？',
          last: '設備の点検結果を現場で入力できるフォームを作りたいです。',
          purpose: '設備の点検結果を現場で記録する', answer: '入力した記録を確認する流れを教えてください。',
        },
        {
          name: '入力フォームの開発をお願いします', locale: 'ja', add: true,
          first: '設備の点検結果を現場で記録する仕組みを相談したいです。',
          middle: 'どのように記録する予定ですか？',
          last: '入力フォームの開発をお願いします。',
          purpose: '設備の点検結果を現場で記録する', answer: '入力した記録を確認する流れを教えてください。',
        },
      ] as const;
      for (const { name, locale, add, first, middle, last, purpose, answer } of examples) {
        h.setReply({ ...consultationResult, reply: answer, structuredLead: { purpose } });
        const result = await accepted(await h.chat({
          locale,
          messages: [
            { role: 'user', content: first },
            { role: 'assistant', content: middle },
            { role: 'user', content: last },
          ],
        }, ON));
        if (name === '英語のフォーム希望') {
          expect.soft(result.reply, name).not.toContain(COMMITMENT_NOTE_TEXTS.en.marker);
        } else {
          expect.soft(result.reply, name).toBe(answer + (add ? note(locale) : ''));
        }
      }
    } finally {
      h.close();
    }
  });

  it('4. 回答済みの情報があっても定型文を変えずに追記する', async () => {
    const h = createChatHarness(consultationResult);
    try {
      const decisionKnown = await accepted(await h.chat({
        locale: 'ja',
        messages: [
          { role: 'user', content: '紙の点検記録の集計を楽にしたいです。' },
          { role: 'assistant', content: '導入を決めるのはどなたですか？' },
          { role: 'user', content: '部長です。' },
        ],
      }, ON));
      expect.soft(decisionKnown.reply, '部長です').toBe(japaneseFinalReply);

      h.setReply({ ...consultationResult, structuredLead: { purpose: currentPurpose, timingBudget: '来年の春に使い始めたい' } });
      const timingKnown = await accepted(await h.chat({
        locale: 'ja',
        messages: [
          { role: 'user', content: '紙の点検記録の集計を楽にしたいです。' },
          { role: 'assistant', content: 'いつ頃から使い始めたいですか？' },
          { role: 'user', content: '来年の春に使い始めたいです。' },
        ],
      }, ON));
      expect.soft(timingKnown.reply, '時期だけ回答済み').toBe(japaneseFinalReply);

      h.setReply({ ...consultationResult, structuredLead: { purpose: currentPurpose, timingBudget: '未定' } });
      const undecided = await accepted(await h.chat({
        ...consultation,
        messages: [...consultation.messages.slice(0, 2), { role: 'user', content: '時期と予算は未定です。' }],
      }, ON));
      expect.soft(undecided.reply, '未定').toBe(japaneseFinalReply);

      const timingBudget = 'We may have around 5 million yen';
      h.setReply({
        ...englishConsultationResult,
        structuredLead: { ...englishConsultationResult.structuredLead, timingBudget },
      });
      const possibleBudget = await accepted(await h.chat({
        ...englishConsultation,
        messages: [...englishConsultation.messages.slice(0, 2), { role: 'user', content: `${timingBudget}.` }],
      }, ON));
      expect.soft(possibleBudget.reply, '英語の may').toBe(englishFinalReply);
    } finally {
      h.close();
    }
  });

  it('日本語の定型文と追記後の返事が所定の文面と一致する', async () => {
    const h = createChatHarness(consultationResult);
    try {
      expect.soft(COMMITMENT_NOTE_TEXTS.ja).toEqual(japaneseNote);
      const result = await accepted(await h.chat(consultation, ON));
      expect(result.reply).toBe(japaneseFinalReply);
    } finally {
      h.close();
    }
  });

  it('英語の相談では英語の定型文を返事に追記する', async () => {
    const h = createChatHarness(englishConsultationResult);
    try {
      const result = await accepted(await h.chat(englishConsultation, ON));
      expect(result.reply).toBe(englishFinalReply);
    } finally {
      h.close();
    }
  });

  it('5. 旧履歴を再送しても再発行のたびに追記せず、有効な ID では一度だけ追記する', async () => {
    const h = createChatHarness(consultationResult);
    try {
      const old = await accepted(await h.chat({ messages: [] }, { ...OFF, path: '/api/contact/chat/start' }));
      h.db.prepare('UPDATE contact_sessions SET expires_at = 0, structured_lead_json = ? WHERE session_id = ?')
        .run(JSON.stringify({ _cq: 1 }), old.sessionId);
      const oldHistory: ChatInput = {
        ...consultation,
        messages: [
          ...consultation.messages,
          { role: 'assistant', content: reply + note('ja') },
          { role: 'user', content: '集計した表は毎週の会議で確認しています。' },
        ],
      };
      const issued = [];
      for (const sessionId of [old.sessionId, old.sessionId, undefined, undefined]) {
        const result = await accepted(await h.chat({ ...oldHistory, sessionId }, ON));
        issued.push(result.sessionId);
        expect.soft(result.reply, sessionId ? '期限切れの ID' : 'ID 欠落').toBe(reply);
      }
      expect(issued).not.toContain(old.sessionId);
      expect(new Set(issued).size).toBe(4);

      const active = await accepted(await h.chat({ messages: [] }, { ...OFF, path: '/api/contact/chat/start' }));
      const next = { ...consultation, sessionId: active.sessionId };
      const first = await accepted(await h.chat(next, ON));
      const repeated = await accepted(await h.chat(next, ON));
      expect.soft([first.sessionId, repeated.sessionId]).toEqual([active.sessionId, active.sessionId]);
      expect.soft([first.reply, repeated.reply]).toEqual([reply + note('ja'), reply]);
      const saved = await h.readSession(active.sessionId);
      expect.soft(JSON.parse(saved.structuredLeadJson)).toEqual({ purpose: currentPurpose, _cq: expect.any(Number) });
      expect.soft(first.structuredLead).toEqual({ purpose: currentPurpose });
      expect.soft(repeated.structuredLead).toEqual({ purpose: currentPurpose });
    } finally {
      h.close();
    }
  });

  registerCommitmentNoteBoundaryTest();

  it('7. 並行する応答のうち印を付けた一方だけに追記し、壊れた行は 503 を返す', async () => {
    let arrivals = 0;
    let release: () => void;
    const bothArrived = new Promise<void>((resolve) => { release = resolve; });
    const h = createChatHarness(consultationResult, async () => {
      arrivals += 1;
      if (arrivals === 2) release();
      await bothArrived;
    });
    try {
      const active = await accepted(await h.chat({ messages: [] }, { ...OFF, path: '/api/contact/chat/start' }));
      const next = { ...consultation, sessionId: active.sessionId };
      const firstWrites: number[] = [];
      const secondWrites: number[] = [];
      const results = await Promise.all([
        h.chat(next, { ...ON, commitmentWrites: firstWrites }).then(accepted),
        h.chat(next, { ...ON, commitmentWrites: secondWrites }).then(accepted),
      ]);
      expect.soft(h.commitmentWrites, '同じ行への更新結果').toEqual([1, 0]);
      expect.soft(results.map((result) => result.reply).sort(), '追記された応答は一方だけ').toEqual([reply, reply + note('ja')]);
      for (const [result, writes] of [[results[0], firstWrites], [results[1], secondWrites]] as const) {
        expect.soft(writes, '要求ごとの更新回数').toHaveLength(1);
        expect.soft(result.reply, 'その要求で行を更新できた場合だけ追記する').toBe(writes[0] === 1 ? reply + note('ja') : reply);
      }
      const saved = await h.readSession(active.sessionId);
      expect.soft(JSON.parse(saved.structuredLeadJson)).toEqual({ purpose: currentPurpose, _cq: expect.any(Number) });

      for (const [name, json] of [['空文字', ''], ['不正 JSON', '{']] as const) {
        const malformed = await accepted(await h.chat({ messages: [] }, { ...OFF, path: '/api/contact/chat/start' }));
        h.db.prepare('UPDATE contact_sessions SET structured_lead_json = ? WHERE session_id = ?').run(json, malformed.sessionId);
        const writesBefore = h.commitmentWrites.length;
        const response = await h.chat({ ...consultation, sessionId: malformed.sessionId }, ON);
        expect.soft(response.status, name).toBe(503);
        expect.soft(await response.json(), name).toEqual({ error: 'チャットを保存できません。時間をおいて再試行してください' });
        expect.soft(h.commitmentWrites.length, name).toBe(writesBefore);
      }
    } finally {
      h.close();
    }
  });

  registerCommitmentNoteScoringTest();
  registerGoldenRequestBodyTest();
});

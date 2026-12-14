import { afterEach, describe, it, expect, vi } from 'vitest';
import {
  buildBody,
  buildReceiptBody,
  buildSubject,
  getEmailProvider,
  getConversationExcerptText,
  getInternalCcRecipients,
  buildDocumentNoticeSendPlan,
  sendDocumentRequestEmail,
  sendInquiryEmail,
  sendReceiptEmail,
} from '../email';
import type { Env, NormalizedInquiry } from '../types';

afterEach(() => vi.restoreAllMocks());

const inquiry: NormalizedInquiry = {
  name: '山田太郎',
  email: 'taro@example.com',
  company: 'Example Inc',
  message: '新規Webアプリを作りたいです',
  conversationSummary: 'プロジェクト種別: 新規開発 / 目標: 受発注の効率化',
  classification: 'genuine',
  intent: 'contract-dev',
  source: 'live-verify',
  structuredLead: {
    purpose: '受託で業務システム開発',
    industryRole: '製造 / 情シス',
    dataSensitivity: 'internal',
    stage: 'exploring',
    timingBudget: '3ヶ月以内 / 未定',
    discoverySource: '検索',
    contactReason: '業務改善の相談',
  },
  utm: { utm_source: 'cor' },
};

describe('buildSubject', () => {
  it('分類タグと名前を含む', () => {
    expect(buildSubject(inquiry)).toBe('[genuine][contract-dev] お問い合わせ: 山田太郎');
  });
  it('未分類なら分類タグなし', () => {
    expect(buildSubject({ ...inquiry, classification: '', intent: '' })).toBe('お問い合わせ: 山田太郎');
    expect(buildSubject({ ...inquiry, classification: '' })).toBe('[contract-dev] お問い合わせ: 山田太郎');
  });
});

describe('buildBody — 構造化本文（PIIはここにのみ載る）', () => {
  const body = buildBody(inquiry);
  it('PII（name/email/company/message）を含む', () => {
    expect(body).toContain('山田太郎');
    expect(body).toContain('taro@example.com');
    expect(body).toContain('Example Inc');
    expect(body).toContain('新規Webアプリを作りたいです');
  });
  it('会話サマリと分類メモを含む', () => {
    expect(body).toContain('AIチャットの会話サマリ');
    expect(body).toContain('受発注の効率化');
    expect(body).toContain('genuine');
    expect(body).toContain('流入経路: 検索');
    expect(body).toContain('連絡理由: 業務改善の相談');
  });
  it('company 未記入なら (未記入) と表示', () => {
    expect(buildBody({ ...inquiry, company: '' })).toContain('(未記入)');
  });
  it('会話サマリが無ければ決定的fallbackを使う', () => {
    expect(buildBody({ ...inquiry, conversationSummary: '', summaryText: '' })).toContain('要約未生成');
  });
  it('本人が確認した用件だけを社内と本人に通知できる', () => {
    const reviewed = { ...inquiry, shareConversation: false as const, summaryText: '', conversationSummary: '', structuredLead: { purpose: '削除した用件' }, conversationExcerpt: '削除した会話' };
    for (const text of [buildBody(reviewed), buildReceiptBody(reviewed, 'COR-TEST')]) {
      expect(text).toContain(reviewed.message);
      expect(text).not.toContain('要約');
      expect(text).not.toContain('削除した');
    }
  });
  it('旧クライアントの全文トランスクリプトは本文へ出さない', () => {
    const body = buildBody({
      ...inquiry,
      conversationSummary: 'User: 秘密の会話\n続きの本文',
      summaryText: '',
    });
    expect(body).not.toContain('秘密の会話');
    expect(body).not.toContain('続きの本文');
  });
  it('要約にPIIが混入してもメール要約へ再出力しない', () => {
    const body = buildBody({ ...inquiry, conversationSummary: 'user@example.comへ連絡', summaryText: '' });
    expect(body).not.toContain('user@example.com');
  });
  it('社内通知だけに安全化会話抜粋を含め、PIIは再度マスクする', () => {
    const withExcerpt = {
      ...inquiry,
      conversationExcerpt: '訪問者: 相談です user@example.com\nCloudia: 確認しました',
    };
    const body = buildBody(withExcerpt);
    expect(body).toContain('安全化会話抜粋（社内通知のみ）');
    expect(body).toContain('訪問者: 相談です [redacted-email]');
    expect(body).not.toContain('訪問者: 相談です user@example.com');
    expect(getConversationExcerptText(withExcerpt)).not.toContain('user@example.com');
    expect(buildReceiptBody(withExcerpt, 'COR-20260713-ABCD1234')).not.toContain('安全化会話抜粋');
    expect(buildReceiptBody(withExcerpt, 'COR-20260713-ABCD1234')).not.toContain('相談です [redacted-email]');
  });
});

describe('getEmailProvider — fail closed', () => {
  it('RESEND_API_KEY 未設定なら 503（握り潰さない）', () => {
    const r = getEmailProvider({ RESEND_API_KEY: '' } as unknown as Env);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.status).toBe(503);
  });
  it('RESEND_API_KEY ありなら provider を返す', () => {
    const r = getEmailProvider({ RESEND_API_KEY: 're_test' } as unknown as Env);
    expect(r.ok).toBe(true);
  });
});

describe('sendInquiryEmail — Resend 呼び出し（fetchモック）', () => {
  const env = {
    RESEND_API_KEY: 're_test',
    CONTACT_TO_EMAIL: 'info@cor-jp.com',
    CONTACT_CC_EMAILS: 'company@cor-jp.com,nagisa.terada@cor-jp.com',
    CONTACT_FROM_EMAIL: 'noreply@cor-jp.com',
  } as unknown as Env;

  it('to/from と本文を正しく送る', async () => {
    const fetchMock = vi.fn(async () => new Response('{"id":"re_msg_123"}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const r = getEmailProvider(env);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    await expect(sendInquiryEmail(env, r.provider, inquiry, 'COR-20260713-ABCD1234')).resolves.toEqual({
      messageId: 're_msg_123',
      deliveryStatus: 'accepted',
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const payload = JSON.parse(init.body as string);
    expect(payload.to).toBe('info@cor-jp.com');
    expect(payload.from).toBe('noreply@cor-jp.com');
    expect(payload.cc).toEqual(['company@cor-jp.com', 'nagisa.terada@cor-jp.com']);
    expect(payload.text).toContain('taro@example.com');
    // reply_to に問い合わせ者のメールが入る（担当者の返信が顧客へ届く）
    expect(payload.reply_to).toBe('taro@example.com');
    // セキュリティ: html は絶対に送らない（staff webmail の stored-XSS 防止）。text のみ。
    expect(payload.html).toBeUndefined();
    expect('html' in payload).toBe(false);
    expect(typeof payload.text).toBe('string');
    // Authorization に鍵が載るが、レスポンス/ログには出さない設計（ここでは送信ヘッダのみ確認）
    expect((init.headers as Record<string, string>).authorization).toContain('re_test');
  });

  it('Resend が非2xxなら例外（status のみ・鍵を漏らさない）', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('err', { status: 500 })));
    const r = getEmailProvider(env);
    if (!r.ok) throw new Error('provider should be ok');
    await expect(sendInquiryEmail(env, r.provider, inquiry, 'COR-20260713-ABCD1234')).rejects.toThrow(/500/);
  });

  it('Resend応答にIDがなければ送信成功扱いにしない', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"id":""}', { status: 200 })));
    const r = getEmailProvider(env);
    if (!r.ok) throw new Error('provider should be ok');
    await expect(sendInquiryEmail(env, r.provider, inquiry, 'COR-20260713-ABCD1234')).rejects.toThrow(/受付応答/);
  });
  it('Resend IDにメールアドレス等が混入したら保存しない', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"id":"user@example.com"}', { status: 200 })));
    const r = getEmailProvider(env);
    if (!r.ok) throw new Error('provider should be ok');
    await expect(sendInquiryEmail(env, r.provider, inquiry, 'COR-20260713-ABCD1234')).rejects.toThrow(/受付応答/);
  });

  it('本人向け受付確認は社内CC・reply_to・分類を含めない', async () => {
    const fetchMock = vi.fn(async () => new Response('{"id":"re_receipt_1"}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const r = getEmailProvider(env);
    if (!r.ok) throw new Error('provider should be ok');
    await expect(sendReceiptEmail(env, r.provider, inquiry, 'COR-20260713-ABCD1234')).resolves.toEqual({
      messageId: 're_receipt_1',
      deliveryStatus: 'accepted',
    });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const payload = JSON.parse(init.body as string);
    expect(payload.to).toBe('taro@example.com');
    expect(payload.cc).toBeUndefined();
    expect(payload.reply_to).toBeUndefined();
    expect(payload.text).toContain('COR-20260713-ABCD1234');
    expect(payload.text).not.toContain('genuine');
    expect(payload.text).not.toContain('company@cor-jp.com');
  });

  it('CC設定は重複・不正値を除去し、旧単一値にも対応する', () => {
    expect(getInternalCcRecipients({
      CONTACT_CC_EMAILS: 'Company@cor-jp.com, bad, company@cor-jp.com, nagisa.terada@cor-jp.com',
    } as unknown as Env)).toEqual(['company@cor-jp.com', 'nagisa.terada@cor-jp.com']);
    expect(getInternalCcRecipients({ CONTACT_CC_EMAIL: 'company@cor-jp.com' } as unknown as Env)).toEqual(['company@cor-jp.com']);
    expect(getInternalCcRecipients({} as unknown as Env)).toEqual([
      'company@cor-jp.com',
      'nagisa.terada@cor-jp.com',
    ]);
  });

  it('受付確認本文は要約・補足・受付番号・確認期限を含む', () => {
    const body = buildReceiptBody(inquiry, 'COR-20260713-ABCD1234');
    expect(body).toContain('ご相談の要約');
    expect(body).toContain('ご入力の補足');
    expect(body).toContain(inquiry.message);
    expect(body).toContain('1営業日以内に内容を確認します。');
    expect(body).toContain('COR-20260713-ABCD1234');
  });

  // お問い合わせページ（contactPage）と Cloudia の送信後の文言が「1営業日以内に内容を確認します。」なので、メールだけ
  // 違う日数を書かない。フォームは無い（ADR-0005 の 2026-09-13 改訂）ので、フォームへ案内しない。
  it('受付確認本文は確認期限をサイトとそろえ、無いフォームへ案内しない', () => {
    const body = buildReceiptBody(inquiry, 'COR-20260713-ABCD1234');
    expect(body.match(/[0-9０-９]+営業日/gu) ?? []).toEqual(['1営業日']);
    expect(body).not.toContain('フォーム');
    expect(body).not.toContain('改めてご連絡します');
    expect(body).toContain('当社の支援基準に合うご相談から優先してご連絡します。');
    expect(body).toContain('返信を差し控える場合があります。');
    expect(body).toContain('Cloudia');
  });

  it('本人向け要約から社内分類・intentを除外する', () => {
    const body = buildReceiptBody({
      ...inquiry,
      summaryText: 'classification: genuine / intent: contract-dev',
      conversationSummary: '',
    }, 'COR-20260713-ABCD1234');
    expect(body).not.toContain('classification');
    expect(body).not.toContain('genuine');
    expect(body).not.toContain('contract-dev');
    expect(body).toContain('受託で業務システム開発');
  });

  it('本人向け受付確認は流入経路・連絡理由を表示できるが内部タグは含めない', () => {
    const body = buildReceiptBody({
      ...inquiry,
      summaryText: 'classification: genuine / source: internal / intent: contract-dev',
      conversationSummary: '',
    }, 'COR-20260713-ABCD1234');
    expect(body).toContain('業務改善の相談');
    expect(body).toContain('検索');
    expect(body).not.toContain('classification');
    expect(body).not.toContain('genuine');
    expect(body).not.toContain('source: internal');
    expect(body).not.toContain('contract-dev');
  });
});

describe('sendInquiryEmail with CONTACT_NOTICE_EXTRA_TO', () => {
  const noticeInquiry = { ...inquiry, name: 'Example Contact', email: 'visitor@example.test' };
  const receiptId = 'COR-TEST';
  const env = {
    RESEND_API_KEY: 're_test',
    CONTACT_TO_EMAIL: 'internal@example.test',
    CONTACT_CC_EMAILS: 'copy@example.test',
    CONTACT_FROM_EMAIL: 'sender@example.test',
  } as Env;
  const extra = 'extra@example.test';
  const extraEnv = { ...env, CONTACT_NOTICE_EXTRA_TO: extra };
  const accepted = { messageId: 'original-id', deliveryStatus: 'accepted' } as const;
  const primaryArgs = [
    env.CONTACT_TO_EMAIL,
    env.CONTACT_FROM_EMAIL,
    '[genuine][contract-dev] お問い合わせ: Example Contact',
    `受付番号: ${receiptId}\n\n${buildBody(noticeInquiry)}`,
    noticeInquiry.email,
    ['copy@example.test'],
  ];

  it.each([undefined, '', '  ', 'invalid, contaminated@example.test\r\n'])('keeps the original call for %j', async (setting) => {
    const send = vi.fn().mockResolvedValue(accepted);
    await expect(sendInquiryEmail({ ...env, CONTACT_NOTICE_EXTRA_TO: setting } as Env, { send }, noticeInquiry, receiptId))
      .resolves.toBe(accepted);
    expect(send.mock.calls).toEqual([primaryArgs]);
  });

  it('sends a separate Resend payload with only the extra To and the original content', async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('{"id":"original-id"}'))
      .mockResolvedValueOnce(new Response('{"id":"extra-id"}'));
    vi.stubGlobal('fetch', fetchMock);
    const result = getEmailProvider(extraEnv);
    if (!result.ok) throw new Error('provider should be available');

    await expect(sendInquiryEmail(extraEnv, result.provider, noticeInquiry, receiptId)).resolves.toEqual(accepted);
    const [to, from, subject, body, reply_to, cc] = primaryArgs;
    expect(fetchMock.mock.calls.map(([, init]) => JSON.parse(init?.body as string))).toEqual([
      { to, from, subject, text: body, reply_to, cc },
      { to: [extra], from, subject, text: body },
    ]);
  });

  it('normalizes multiple recipients and removes invalid addresses and the original recipients', async () => {
    const send = vi.fn().mockResolvedValue(accepted);
    const configuredEnv = {
      ...env,
      CONTACT_NOTICE_EXTRA_TO: ' EXTRA@EXAMPLE.TEST , second@example.test, extra@example.test, bad,\r\ninvalid@example.test, INTERNAL@example.test, copy@example.test',
    };
    await sendInquiryEmail(configuredEnv, { send }, noticeInquiry, receiptId);
    expect(send.mock.calls).toEqual([
      primaryArgs,
      [[extra, 'second@example.test'], ...primaryArgs.slice(1, 4)],
    ]);
  });

  it.each(['throw', 'reject', 'failure result'])('preserves the original result on extra send %s', async (failure) => {
    const details = `${extra} ${noticeInquiry.name} ${noticeInquiry.message}`;
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const send = vi.fn().mockResolvedValueOnce(accepted);
    if (failure === 'throw') send.mockImplementationOnce(() => { throw new Error(details); });
    else if (failure === 'reject') send.mockRejectedValueOnce(new Error(details));
    else send.mockResolvedValueOnce({ ok: false, error: details });

    await expect(sendInquiryEmail(extraEnv, { send }, noticeInquiry, receiptId)).resolves.toBe(accepted);
    expect(send).toHaveBeenCalledTimes(2);
    expect(log.mock.calls).toEqual([['contact-chat:extra_notice_send_failed']]);
  });

  it('sends the extra notice only after the original succeeds on retry', async () => {
    const error = new Error('original send failed');
    const send = vi.fn().mockRejectedValueOnce(error).mockResolvedValue(accepted);

    await expect(sendInquiryEmail(extraEnv, { send }, noticeInquiry, receiptId)).rejects.toBe(error);
    expect(send.mock.calls).toEqual([primaryArgs]);

    await expect(sendInquiryEmail(extraEnv, { send }, noticeInquiry, receiptId)).resolves.toBe(accepted);
    expect(send.mock.calls).toEqual([primaryArgs, primaryArgs, [[extra], ...primaryArgs.slice(1, 4)]]);
  });

  it('leaves document notices and visitor receipts on their original routes', async () => {
    const send = vi.fn().mockResolvedValue(accepted);
    const document = {
      name: noticeInquiry.name,
      email: noticeInquiry.email,
      company: noticeInquiry.company,
      industry: '',
      documentId: 'test-document',
      consentVersion: 'test-version',
      receiptId,
    };

    const plan = await buildDocumentNoticeSendPlan(
      extraEnv,
      document,
      '11111111-1111-4111-8111-111111111111',
    );
    await sendDocumentRequestEmail(extraEnv, { send }, plan);
    expect(send).toHaveBeenCalledExactlyOnceWith(
      env.CONTACT_TO_EMAIL, env.CONTACT_FROM_EMAIL, `[資料請求] 受付 ${receiptId}`,
      expect.any(String), document.email, ['copy@example.test'],
      { idempotencyKey: plan.idempotencyKey },
    );
    send.mockClear();

    await sendReceiptEmail(extraEnv, { send }, noticeInquiry, receiptId);
    expect(send).toHaveBeenCalledExactlyOnceWith(
      noticeInquiry.email, env.CONTACT_FROM_EMAIL, expect.any(String), buildReceiptBody(noticeInquiry, receiptId),
    );
  });
});

describe('buildBody / buildSubject — intent 拡張 (#250)', () => {
  it('件名に intent タグを含む', () => {
    expect(buildSubject(inquiry)).toContain('[contract-dev]');
  });
  it('本文に intent / source / 構造化リード / UTM を含む', () => {
    const body = buildBody(inquiry);
    expect(body).toContain('intent　: contract-dev');
    expect(body).toContain('source　: live-verify');
    expect(body).toContain('受託で業務システム開発');
    expect(body).toContain('utm_source: cor');
  });
  it('intent 未指定でも件名は classification のみ', () => {
    expect(buildSubject({ ...inquiry, intent: '', classification: 'sales' })).toBe(
      '[sales] お問い合わせ: 山田太郎',
    );
  });
});

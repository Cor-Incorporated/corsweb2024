// 実受付の通知の、受け付ける項目と Slack の本文。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildIntakeMessage, plainInput } from '../message';
import { handleRelayRequest } from '../relay';
import { INTAKE_LABEL, validateIntake, type IntakeNotice } from '../schema';
import { postRelay, stubSlack, testEnv } from './test-kit';

afterEach(() => vi.unstubAllGlobals());

const grift: IntakeNotice = {
  receiptId: 'R-20270112-3f9a',
  label: INTAKE_LABEL,
  site: 'griftai.org',
  document: 'grift-cli-overview',
  locale: 'ja',
  company: '例株式会社',
  role: 'manager',
  purpose: 'trial',
  entryPath: '/pricing/',
  requestedAt: Date.parse('2027-01-12T14:32:00+09:00') / 1000,
};

describe('Slack の本文', () => {
  it('請求の中身と、連絡先の探し方を書く', () => {
    expect(buildIntakeMessage(grift)).toBe(
      [
        '★優先 【資料請求】Grift 導入検討資料（日本語）',
        '会社：例株式会社',
        '立場：部門の責任者　／　目的：テスト導入を検討',
        'サイト：griftai.org　／　来たページ：/pricing/',
        '受付番号：R-20270112-3f9a　／　14:32',
        '連絡先は、件名に同じ受付番号が入ったメールにあります。',
      ].join('\n'),
    );
  });

  it('立場と目的の欄が無い間は、その行を出さない', () => {
    const text = buildIntakeMessage({ ...grift, role: '', purpose: '', entryPath: '' });
    expect(text).not.toMatch(/立場|目的|来たページ|★/);
    expect(text).toContain('サイト：griftai.org\n');
  });

  it('英語の請求は「英語」と出す', () => {
    expect(buildIntakeMessage({ ...grift, locale: 'en' })).toContain('（英語）');
  });

  it.each([
    ['個人', '個人の方'],
    [' 個人 ', '個人の方'],
    ['', '会社：（記入なし）'],
    [null, '会社：（受付のメールにあります）'],
  ])('会社名が %j なら「%s」', (company, line) => {
    expect(buildIntakeMessage({ ...grift, company }).split('\n')[1]).toBe(line);
  });
});

describe('入力された文字を、ただの文字にする', () => {
  it.each([
    ['<!channel>', '&lt;!channel&gt;'],
    ['@channel @here', '＠channel ＠here'],
    ['<https://evil.example|請求書>', '&lt;https：//evil.example|請求書&gt;'],
    ['A&amp;B', 'A&amp;amp;B'],
    ['A社\n受付番号：R-1', 'A社 受付番号：R-1'],
    ['A\u202E社\u200B', 'A 社'],
  ])('%j → %s', (input, output) => {
    expect(plainInput(input, 80)).toBe(output);
  });

  it('長い入力は切る。絵文字の途中では切らない', () => {
    expect(plainInput('🏢'.repeat(100), 80)).toBe(`${'🏢'.repeat(80)}…`);
  });
});

describe('受け付ける項目', () => {
  it('そろった通知を受け取り、Slack へ 1 通送る', async () => {
    const slack = stubSlack();
    const response = await handleRelayRequest(postRelay({ ...grift }), testEnv());
    expect(await response.json()).toEqual({ ok: true, ts: '', receiptId: grift.receiptId });
    expect(slack.calls).toHaveLength(1);
  });

  it.each([
    ['氏名のキー', { ...grift, name: '山田太郎' }],
    ['メールのキー', { ...grift, email: 'taro@example.com' }],
    ['知らないサイト', { ...grift, site: 'evil.example' }],
    ['ほかのサイトの受付番号', { ...grift, receiptId: 'COR-20261221-ABCD1234' }],
    ['ほかのサイトの資料', { ...grift, document: 'company-deck' }],
    ['Object の組み込みの名前の資料', { ...grift, document: 'constructor' }],
    ['一覧に無い目的', { ...grift, purpose: '<!channel>' }],
    ['一覧に無い言語', { ...grift, locale: 'fr' }],
    ['query の付いたページ', { ...grift, entryPath: '/pricing/?email=a@b.c' }],
    ['ほかのサイトのページ', { ...grift, entryPath: '//evil.example/' }],
    ['長すぎる会社名', { ...grift, company: 'あ'.repeat(201) }],
    ['ミリ秒の時刻', { ...grift, requestedAt: 1799731920000 }],
  ])('%s は 400 で、Slack へ出さない', async (_name, body) => {
    const slack = stubSlack();
    expect((await handleRelayRequest(postRelay(body), testEnv())).status).toBe(400);
    expect(slack.calls).toEqual([]);
  });

  it('項目が 1 つでも欠けたら受け取らない', () => {
    for (const key of Object.keys(grift)) {
      const { [key as keyof IntakeNotice]: _dropped, ...rest } = grift;
      expect(validateIntake(rest), key).toBeNull();
    }
  });

  it('429 は、Slack が返した待ち時間を呼び出し側へ渡す', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 429, headers: { 'retry-after': '1800' } })));
    const response = await handleRelayRequest(postRelay({ ...grift }), testEnv());
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ ok: false, error: 'slack_rate_limited', retryAfterSeconds: 1800 });
  });
});

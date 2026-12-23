import { describe, expect, it } from 'vitest';
import { comparableMessage, digestCutoff, triageInquiry } from '../triage';

const level = (message: string, modelClassification: '' | 'genuine' | 'sales' | 'spam' = '', sameMessageCount = 0) =>
  triageInquiry({ message, modelClassification, sameMessageCount }).level;

describe('営業の仕分け', () => {
  it.each([
    '図面と検査記録を社内で探せるようにしたいです。費用の目安を教えてください。',
    '弊社はSES事業を展開しております。エンジニアをご紹介する際の資料としてGriftを試したいです。30分ほどオンラインでお時間をいただけますか。',
    '人材紹介の会社です。Griftのテスト導入の費用を教えてください。',
    '取材のお願いです。創業の経緯について30分ほどお話を伺えますか。',
    '御社のAI導入支援について詳しく知りたいです。',
    'We need help with an in-house search tool. Could we schedule a call?',
    'こんにちは',
  ])('相談や取材はすぐ知らせる: %s', (message) => {
    expect(level(message)).toBe('immediate');
  });

  it.each([
    '突然のご連絡失礼いたします。弊社では営業代行サービスを提供しております。貴社の売上拡大に貢献できると考え、ご提案させていただきたくご連絡しました。',
    '完全成果報酬でアポイント獲得を支援しています。15分ほどお時間をいただけないでしょうか。',
    'エンジニアをご紹介できます。初期費用無料です。ご案内させていただけますと幸いです。',
    'We offer SEO services to increase your traffic. Book a quick call.',
  ])('売り込みはまとめへ回す: %s', (message) => {
    expect(level(message)).toBe('digest');
  });

  it('無差別な宣伝は、手がかりが重なったときだけ隔離する', () => {
    expect(level('Buy backlinks now https://a.example https://b.example https://c.example')).toBe('quarantine');
    expect(level('参考の資料です。 https://a.example https://b.example https://c.example')).toBe('immediate');
  });

  it('AIの分類だけでは隔離しない。相談の言い回しがあれば、すぐ知らせる', () => {
    expect(level('よろしくお願いします', 'spam')).toBe('digest');
    expect(level('よろしくお願いします', 'sales')).toBe('digest');
    expect(level('院内の調べものの相談', 'sales')).toBe('immediate');
    expect(level('見積もりをお願いしたいです', 'spam')).toBe('immediate');
  });

  it('同じ文面は3件目からまとめへ回す', () => {
    expect(level('よろしくお願いします', '', 1)).toBe('immediate');
    expect(level('よろしくお願いします', '', 2)).toBe('digest');
  });

  it('空白と記号の違いを無視して同じ文面とみなす', () => {
    expect(comparableMessage('ＡＢＣ、 こんにちは。\n')).toBe(comparableMessage('abc こんにちは'));
  });

  it('締め切りは直近の朝9時（JST）', () => {
    const at = (iso: string) => Date.parse(iso) / 1000;
    expect(digestCutoff(at('2026-12-23T08:59:59+09:00'))).toBe(at('2026-12-22T09:00:00+09:00'));
    expect(digestCutoff(at('2026-12-23T09:00:00+09:00'))).toBe(at('2026-12-23T09:00:00+09:00'));
    expect(digestCutoff(at('2026-12-23T23:59:00+09:00'))).toBe(at('2026-12-23T09:00:00+09:00'));
  });
});

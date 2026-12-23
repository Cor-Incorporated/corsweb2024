// 15 分ごとの再送、毎朝の点検、90 日の削除。本物の Slack・Resend・griftai.org へは出ない。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DAILY_CRON } from '../daily-check';
import entry from '../relay-entry';
import { MAX_SLACK_ATTEMPTS, RETRY_DELAYS_SECONDS } from '../retry';
import { addCorIntake, addGriftIntake, addApplicantMail, addNotice, harness, MONDAY_9AM, noticeOf, TUESDAY_9AM, type Harness } from './scheduled-kit';

const COR = 'COR-20270112-ABCD1234';
const GRIFT = 'R-20270112-3f9a';
const NOW = TUESDAY_9AM + 3600;
const corMeta = { document: 'company-deck', locale: 'ja', role: '', purpose: '', entryPath: '/company/', requestedAt: NOW - 900 };

const runRetry = (h: Harness, now: number) => entry.scheduled({ cron: '*/15 * * * *', scheduledTime: now * 1000 }, h.env);
const runDaily = (h: Harness, now = TUESDAY_9AM) => entry.scheduled({ cron: DAILY_CRON, scheduledTime: now * 1000 }, h.env);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('15 分ごとの再送', () => {
  it('両サイトの、時刻を過ぎた控えだけを送り、sent にする', async () => {
    const h = harness();
    addNotice(h.cor, COR, { attempts: 1, next: NOW, createdAt: NOW - 900, meta: corMeta });
    addNotice(h.cor, 'COR-20270112-00000001', { next: NOW + 1, createdAt: NOW });
    addNotice(h.grift, GRIFT, { next: NOW - 1, createdAt: NOW - 900 });
    await runRetry(h, NOW);
    expect(h.slack).toHaveLength(2);
    expect(h.slack[0]).toContain('【資料請求】会社紹介資料（日本語）\n会社：（受付のメールにあります）');
    expect(h.slack[0]).toContain(COR);
    // 控えの中身が読めなくても、受付番号とサイトは知らせる。
    expect(h.slack[1]).toContain(`サイト：griftai.org\n受付番号：${GRIFT}`);
    expect(noticeOf(h.cor, COR)).toMatchObject({ state: 'sent', sent_at: NOW });
    expect(noticeOf(h.cor, 'COR-20270112-00000001').state).toBe('pending');
    expect(noticeOf(h.grift, GRIFT).state).toBe('sent');
    await runRetry(h, NOW + 1800);
    expect(h.slack.filter((text) => text.includes(COR))).toHaveLength(1);
  });

  it('失敗が続くと 15 分・30 分・1 時間・3 時間後に送り直し、5 回目でメールへ切り替える', async () => {
    const h = harness();
    h.slackStatus = 500;
    // 1 回目は受付のサイトが送って失敗し、15 分後を予約した状態から始める。
    let now = NOW;
    addNotice(h.cor, COR, { attempts: 1, next: now + RETRY_DELAYS_SECONDS[0], createdAt: now, meta: corMeta });
    for (const [index, delay] of RETRY_DELAYS_SECONDS.entries()) {
      await runRetry(h, now + delay - 1);
      expect(h.slack).toHaveLength(index);
      now += delay;
      await runRetry(h, now);
      expect(h.slack).toHaveLength(index + 1);
    }
    expect(noticeOf(h.cor, COR)).toMatchObject({ state: 'emailed', attempts: MAX_SLACK_ATTEMPTS, last_error: 'slack_delivery_failed' });
    expect(h.emails).toHaveLength(1);
    expect(h.emails[0]).toMatchObject({ subject: `[資料請求] Slackに届かなかった請求 ${COR}`, to: ['staff@example.com'], key: `document-notice-fallback-${COR}` });
    await runRetry(h, now + 86400);
    expect(h.slack).toHaveLength(RETRY_DELAYS_SECONDS.length);
  });

  it('代わりのメールも送れなければ failed を残す', async () => {
    const h = harness();
    h.slackStatus = 500;
    h.emailStatus = 500;
    addNotice(h.cor, COR, { attempts: MAX_SLACK_ATTEMPTS - 1, createdAt: NOW, meta: corMeta });
    await runRetry(h, NOW);
    expect(noticeOf(h.cor, COR).state).toBe('failed');
  });

  it('Slack が長い待ち時間を返したら、それに従う', async () => {
    const h = harness();
    h.slackStatus = 429;
    h.slackHeaders = { 'retry-after': '7200' };
    addNotice(h.cor, COR, { attempts: 1, createdAt: NOW, meta: corMeta });
    await runRetry(h, NOW);
    expect(noticeOf(h.cor, COR)).toMatchObject({ state: 'pending', attempts: 2, next_attempt_at: NOW + 7200, last_error: 'slack_rate_limited' });
  });

  it('Slack の送り先が未設定なら、回数を使わずに待つ', async () => {
    const h = harness({ SLACK_WEBHOOK_URL: undefined });
    addNotice(h.cor, COR, { attempts: 1, createdAt: NOW, meta: corMeta });
    await runRetry(h, NOW);
    expect(noticeOf(h.cor, COR)).toMatchObject({ state: 'pending', attempts: 1 });
  });

  it('片方の D1 が壊れていても、もう片方は送る', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const h = harness();
    h.cor.exec('DROP TABLE document_notice');
    addNotice(h.grift, GRIFT, { createdAt: NOW });
    await runRetry(h, NOW);
    expect(noticeOf(h.grift, GRIFT).state).toBe('sent');
  });

  it('griftai.org へ通知メールの再送を頼む。D1 をつなぐ前は頼まない', async () => {
    const connected = harness();
    await runRetry(connected, NOW);
    expect(connected.other).toEqual(['https://griftai.org/api/contact/document-notice']);
    const unconnected = harness({ GRIFT_DB: undefined });
    await runRetry(unconnected, NOW);
    expect(unconnected.other).toEqual([]);
  });
});

describe('毎朝の点検', () => {
  const recent = TUESDAY_9AM - 3600;

  it('全部届いていれば、火曜から日曜は何も送らない', async () => {
    const h = harness();
    addCorIntake(h, COR, recent);
    addNotice(h.cor, COR, { state: 'sent', createdAt: recent });
    addGriftIntake(h, GRIFT, recent);
    addNotice(h.grift, GRIFT, { state: 'sent', createdAt: recent, email: 'sent' });
    await runDaily(h);
    expect(h.slack).toEqual([]);
    expect(h.emails).toEqual([]);
  });

  it('控えの行が消えていたら、受付番号を Slack とメールの両方へ知らせる', async () => {
    const h = harness();
    addCorIntake(h, COR, recent);
    addApplicantMail(h.cor, COR, 'sent', recent);
    addGriftIntake(h, GRIFT, recent);
    addNotice(h.grift, GRIFT, { state: 'sent', createdAt: recent, email: 'sent' });
    await runDaily(h);
    expect(h.slack).toHaveLength(1);
    expect(h.slack[0]).toContain('cor-jp.com：受付 1件、Slack通知済み 0件、メール通知済み 1件、自動返信済み 1件');
    expect(h.slack[0]).toContain(`・${COR}：Slackの控えなし`);
    expect(h.slack[0]).not.toContain(GRIFT);
    expect(h.emails).toMatchObject([{ text: h.slack[0], subject: '[資料請求] 朝の点検：通知に差があります' }]);
  });

  it('再送中、メールへ切り替え済み、通知メールの未達を書き分ける', async () => {
    const h = harness();
    addCorIntake(h, COR, recent, 'failed');
    addNotice(h.cor, COR, { attempts: 2, createdAt: recent });
    addGriftIntake(h, GRIFT, recent);
    addNotice(h.grift, GRIFT, { state: 'emailed', createdAt: recent, email: 'sent' });
    await runDaily(h);
    expect(h.slack[0]).toContain(`・${COR}：Slack未達（2回失敗、再送中）、通知メール未達`);
    expect(h.slack[0]).toContain(`・${GRIFT}：Slack未達（メールで代わりに通知済み）`);
  });

  it.each([
    ['failed', '自動返信が届いていない（担当からリンクか資料を送る）'],
    ['pending', '自動返信の送り直し待ち'],
  ])('申込者への自動返信が %s なら、両サイトとも知らせる', async (state, why) => {
    const h = harness();
    addCorIntake(h, COR, recent);
    addNotice(h.cor, COR, { state: 'sent', createdAt: recent });
    addApplicantMail(h.cor, COR, state, recent);
    addGriftIntake(h, GRIFT, recent);
    addNotice(h.grift, GRIFT, { state: 'sent', createdAt: recent, email: 'sent' });
    addApplicantMail(h.grift, GRIFT, state, recent);
    await runDaily(h);
    expect(h.slack[0]).toContain(`・${COR}：${why}`);
    expect(h.slack[0]).toContain(`・${GRIFT}：${why}`);
    expect(h.slack[0]).toContain('自動返信済み 0件');
  });

  it('自動返信が届いていれば知らせず、表が無くてもほかの点検は続ける', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const h = harness();
    addCorIntake(h, COR, recent);
    addNotice(h.cor, COR, { state: 'sent', createdAt: recent });
    addApplicantMail(h.cor, COR, 'sent', recent);
    await runDaily(h);
    expect(h.slack).toEqual([]);
    h.grift.exec('DROP TABLE document_applicant_mail');
    addGriftIntake(h, GRIFT, recent);
    await runDaily(h);
    expect(h.slack[0]).toContain(`・${GRIFT}：Slackの控えなし`);
  });

  it('Slack が止まっていても、点検のメールは届く', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const h = harness();
    h.slackStatus = 500;
    addCorIntake(h, COR, recent);
    await runDaily(h);
    expect(h.emails).toHaveLength(1);
  });

  it('受け付けて 30 分以内の分は次の日に回し、次の日に必ず見る', async () => {
    const h = harness();
    addCorIntake(h, COR, TUESDAY_9AM - 60);
    await runDaily(h);
    expect(h.slack).toEqual([]);
    await runDaily(h, TUESDAY_9AM + 86400);
    expect(h.slack[0]).toContain(COR);
  });

  it('控えの表を読めないことも知らせる', async () => {
    const h = harness();
    h.grift.exec('DROP TABLE document_notice');
    await runDaily(h);
    expect(h.slack[0]).toContain('griftai.org：受付と控えを読めませんでした。');
  });

  it('暗号化されずに保存された受付を知らせる。中身は出さない', async () => {
    const h = harness();
    addGriftIntake(h, GRIFT, recent, '{"name":"山田太郎"}');
    addNotice(h.grift, GRIFT, { state: 'sent', createdAt: recent, email: 'sent' });
    await runDaily(h);
    expect(h.slack[0]).toContain('暗号化されずに保存された受付が 1件');
    expect(h.slack[0]).not.toContain('山田');
  });

  it('月曜は 0 件でも、前の週の件数を 1 通送る', async () => {
    const h = harness();
    await runDaily(h, MONDAY_9AM);
    expect(h.slack).toEqual(['【週のまとめ】先週の資料請求：cor-jp.com 0件、griftai.org 0件。仕組みは動いています。']);
    expect(h.emails).toHaveLength(1);
  });

  it('月曜に差があれば「動いています」とは書かない。つないでいないサイトは未接続と書く', async () => {
    const h = harness({ GRIFT_DB: undefined });
    addCorIntake(h, COR, MONDAY_9AM - 3600);
    await runDaily(h, MONDAY_9AM);
    expect(h.slack[0]).toContain('cor-jp.com 1件、griftai.org は未接続。上の内容を確かめてください。');
  });
});

describe('griftai.org の受付の保存期間', () => {
  it('90 日を過ぎた受付と控えだけを消す', async () => {
    const h = harness();
    addGriftIntake(h, 'R-20261001-aaaa', TUESDAY_9AM - 91 * 86400);
    addApplicantMail(h.grift, 'R-20261001-aaaa', 'sent', TUESDAY_9AM - 91 * 86400);
    addApplicantMail(h.grift, 'R-20261020-bbbb', 'sent', TUESDAY_9AM - 89 * 86400);
    addNotice(h.grift, 'R-20261001-aaaa', { state: 'sent', createdAt: TUESDAY_9AM - 91 * 86400 });
    addGriftIntake(h, 'R-20261020-bbbb', TUESDAY_9AM - 89 * 86400);
    addNotice(h.grift, 'R-20261020-bbbb', { state: 'sent', createdAt: TUESDAY_9AM - 89 * 86400 });
    await runDaily(h);
    const left = (table: string) => h.grift.prepare(`SELECT receipt_id FROM ${table}`).all().map((row) => row.receipt_id);
    expect(left('document_request_intake')).toEqual(['R-20261020-bbbb']);
    expect(left('document_notice')).toEqual(['R-20261020-bbbb']);
    expect(left('document_applicant_mail')).toEqual(['R-20261020-bbbb']);
  });
});

/**
 * 届かなかった通知の再送。控え（document_notice）の pending で、送る時刻を過ぎた行を拾う。
 * 結果がはっきりしないときも送り直す。二重に届いても受付番号で分かるが、届かない請求は誰にも分からないため。
 */
import type { RelayEnv } from './env';
import { sendStaffEmail } from './email';
import { buildIntakeMessage, slackPayload } from './message';
import { INTAKE_LABEL, isReceiptIdOf, validateIntake, type NoticeSite } from './schema';
import { postToSlack, validateWebhookUrl } from './webhook';

/** 失敗の回数ごとの、次に送るまでの秒。5 回目の失敗で打ち切り、メールへ切り替える。 */
export const RETRY_DELAYS_SECONDS = [15 * 60, 30 * 60, 60 * 60, 3 * 60 * 60] as const;
export const MAX_SLACK_ATTEMPTS = RETRY_DELAYS_SECONDS.length + 1;
const RETRY_BATCH = 10;

type NoticeRow = { receipt_id: string; attempts: number; meta_json: string };

export function siteDatabases(env: RelayEnv): Array<{ site: NoticeSite; db: D1Database | undefined }> {
  return [
    { site: 'cor-jp.com', db: env.COR_DB },
    { site: 'griftai.org', db: env.GRIFT_DB },
  ];
}

/** 控えから本文を作る。控えに会社名は無い。読めない控えでも、受付番号とサイトだけは必ず知らせる。 */
export function messageFromRow(site: NoticeSite, row: Pick<NoticeRow, 'receipt_id' | 'meta_json'>): string {
  try {
    const meta = JSON.parse(row.meta_json) as Record<string, unknown>;
    const notice = validateIntake({ ...meta, receiptId: row.receipt_id, label: INTAKE_LABEL, site, company: null });
    if (notice) return buildIntakeMessage(notice);
  } catch {
    /* 下の短い本文にする */
  }
  return `【資料請求】\nサイト：${site}\n受付番号：${row.receipt_id}\n連絡先は、件名に同じ受付番号が入ったメールにあります。`;
}

async function retryRow(env: RelayEnv, webhookUrl: string, site: NoticeSite, db: D1Database, row: NoticeRow, now: number): Promise<void> {
  const text = messageFromRow(site, row);
  const outcome = await postToSlack(webhookUrl, slackPayload(text));
  if (outcome.ok) {
    await db.prepare("UPDATE document_notice SET state='sent', sent_at=?, last_error='' WHERE receipt_id=? AND state='pending'")
      .bind(now, row.receipt_id).run();
    return;
  }
  const attempts = row.attempts + 1;
  if (attempts < MAX_SLACK_ATTEMPTS) {
    const delay = Math.max(RETRY_DELAYS_SECONDS[Math.max(attempts, 1) - 1] ?? 0, outcome.retryAfterSeconds ?? 0);
    await db.prepare('UPDATE document_notice SET attempts=?, next_attempt_at=?, last_error=? WHERE receipt_id=? AND state=\'pending\'')
      .bind(attempts, now + delay, outcome.reason, row.receipt_id).run();
    return;
  }
  const mailed = await sendStaffEmail(env, {
    subject: `[資料請求] Slackに届かなかった請求 ${row.receipt_id}`,
    text: `Slackへ${MAX_SLACK_ATTEMPTS}回送りましたが、届きませんでした。\n\n${text}`,
    idempotencyKey: `document-notice-fallback-${row.receipt_id}`,
  });
  await db.prepare("UPDATE document_notice SET state=?, attempts=?, last_error=? WHERE receipt_id=? AND state='pending'")
    .bind(mailed ? 'emailed' : 'failed', attempts, outcome.reason, row.receipt_id).run();
}

export async function retryDueNotices(env: RelayEnv, now: number): Promise<void> {
  const webhookUrl = validateWebhookUrl(env.SLACK_WEBHOOK_URL);
  // 送り先が無い間は、回数を使わずに待つ。設定したあとの定期実行が送る。
  if (webhookUrl === null) return;
  for (const { site, db } of siteDatabases(env)) {
    if (!db) continue;
    try {
      const due = await db.prepare(
        "SELECT receipt_id, attempts, meta_json FROM document_notice WHERE state='pending' AND next_attempt_at <= ? ORDER BY next_attempt_at LIMIT ?",
      ).bind(now, RETRY_BATCH).all<NoticeRow>();
      for (const row of due.results ?? []) {
        if (isReceiptIdOf(site, row.receipt_id)) await retryRow(env, webhookUrl, site, db, row, now);
      }
    } catch {
      console.error(`notice-slack-relay:retry_failed:${site}`);
    }
  }
}

/** griftai.org の通知メールは、暗号を解ける griftai.org の側が送り直す。ここからは時刻だけ知らせる。 */
export async function requestGriftEmailRetry(env: RelayEnv): Promise<void> {
  if (!env.GRIFT_DB || !env.GRIFT_NOTICE_URL || !env.SLACK_RELAY_SECRET) return;
  try {
    const response = await fetch(env.GRIFT_NOTICE_URL, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.SLACK_RELAY_SECRET}` },
      redirect: 'manual',
      signal: AbortSignal.timeout(25_000),
    });
    await response.body?.cancel();
    if (!response.ok) console.error('notice-slack-relay:grift_email_retry_failed');
  } catch {
    console.error('notice-slack-relay:grift_email_retry_failed');
  }
}

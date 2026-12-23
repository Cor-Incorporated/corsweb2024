/**
 * 毎朝 9 時（日本時間）の点検。前の 24 時間の受付と、Slack・メールの通知を突き合わせ、差があれば知らせる。
 * 月曜は、0 件でも前の週の件数を 1 通送る。何も来ないのが「請求が無い」のか「壊れている」のかを区別するため。
 */
import type { RelayEnv } from './env';
import { sendStaffEmail } from './email';
import { slackPayload } from './message';
import { siteDatabases } from './retry';
import type { NoticeSite } from './schema';
import { postToSlack, validateWebhookUrl } from './webhook';

const DAY = 24 * 60 * 60;
/** 受け付けたばかりで、まだ 1 回目の通知の途中かもしれない分は、次の日の点検に回す。 */
const SETTLE_SECONDS = 30 * 60;
const RETENTION_DAYS = 90;
const LISTED = 50;

type CheckRow = { receipt_id: string; slack: string | null; email: string | null; attempts: number | null };

const INTAKE_SQL: Record<NoticeSite, string> = {
  'cor-jp.com': `
    SELECT s.receipt_id AS receipt_id, n.state AS slack, n.attempts AS attempts,
      CASE WHEN o.delivery_status = 'accepted' THEN 'sent' ELSE o.delivery_status END AS email
    FROM submission_intake s
    LEFT JOIN document_notice n ON n.receipt_id = s.receipt_id
    LEFT JOIN notification_outbox o ON o.submission_id = s.submission_id AND o.message_type = 'internal'
    WHERE s.request_kind = 'document' AND s.created_at >= ? AND s.created_at < ?
    ORDER BY s.created_at`,
  'griftai.org': `
    SELECT r.receipt_id AS receipt_id, n.state AS slack, n.attempts AS attempts, n.email_state AS email
    FROM document_request_intake r
    LEFT JOIN document_notice n ON n.receipt_id = r.receipt_id
    WHERE r.created_at >= datetime(?, 'unixepoch') AND r.created_at < datetime(?, 'unixepoch')
    ORDER BY r.created_at`,
};

function slackProblem(row: CheckRow): string {
  switch (row.slack) {
    case 'sent': return '';
    case 'pending': return `Slack未達（${row.attempts ?? 0}回失敗、再送中）`;
    case 'emailed': return 'Slack未達（メールで代わりに通知済み）';
    case 'failed': return 'Slack未達（代わりのメールも失敗）';
    case null: return 'Slackの控えなし';
    default: return 'Slack通知は停止中に受付';
  }
}

function emailProblem(row: CheckRow): string {
  if (row.email === 'sent') return '';
  return row.email === null ? '通知メールの控えなし' : '通知メール未達';
}

/** 申込者への自動返信の控え（両サイトで同じ表）。行があるのは、送ることにした請求だけ。 */
async function readApplicantMails(db: D1Database, from: number, to: number): Promise<Map<string, string>> {
  try {
    const rows = await db.prepare('SELECT receipt_id, state FROM document_applicant_mail WHERE created_at >= ? AND created_at < ?')
      .bind(from, to).all<{ receipt_id: string; state: string }>();
    return new Map((rows.results ?? []).map((row) => [row.receipt_id, row.state]));
  } catch {
    // 表が無い間（migration の適用前）も、ほかの点検は続ける。
    console.error('notice-slack-relay:applicant_mail_unreadable');
    return new Map();
  }
}

function applicantMailProblem(state: string | undefined): string {
  if (state === undefined || state === 'sent') return '';
  return state === 'failed' ? '自動返信が届いていない（担当からリンクか資料を送る）' : '自動返信の送り直し待ち';
}

export type SiteReport = { site: NoticeSite; lines: string[]; total: number; hasProblem: boolean; readable: boolean };

/** wrangler.toml の crons と揃える（契約の試験が照合する）。日本時間の 9 時。 */
export const DAILY_CRON = '0 0 * * *';

export async function checkSite(site: NoticeSite, db: D1Database, from: number, to: number): Promise<SiteReport> {
  let rows: CheckRow[];
  try {
    rows = (await db.prepare(INTAKE_SQL[site]).bind(from, to).all<CheckRow>()).results ?? [];
  } catch {
    return { site, total: 0, hasProblem: true, readable: false, lines: [`${site}：受付と控えを読めませんでした。`] };
  }
  const mails = await readApplicantMails(db, from, to);
  const problems = rows
    .map((row) => ({ id: row.receipt_id, why: [slackProblem(row), emailProblem(row), applicantMailProblem(mails.get(row.receipt_id))].filter(Boolean).join('、') }))
    .filter((row) => row.why !== '');
  const slackSent = rows.filter((row) => row.slack === 'sent').length;
  const emailSent = rows.filter((row) => row.email === 'sent').length;
  const replied = [...mails.values()].filter((state) => state === 'sent').length;
  const lines = [`${site}：受付 ${rows.length}件、Slack通知済み ${slackSent}件、メール通知済み ${emailSent}件、自動返信済み ${replied}件`];
  for (const row of problems.slice(0, LISTED)) lines.push(`・${row.id}：${row.why}`);
  if (problems.length > LISTED) lines.push(`・ほか ${problems.length - LISTED}件`);
  return { site, total: rows.length, hasProblem: problems.length > 0, readable: true, lines };
}

/** griftai.org で、暗号化の鍵が無いまま保存された受付を数える。鍵の設定もれに気づくため。 */
async function countPlaintextIntakes(db: D1Database, from: number, to: number): Promise<number> {
  try {
    const row = await db.prepare(
      "SELECT COUNT(*) AS n FROM document_request_intake WHERE submission_json NOT LIKE 'v1.%' AND created_at >= datetime(?, 'unixepoch') AND created_at < datetime(?, 'unixepoch')",
    ).bind(from, to).first<{ n: number }>();
    return row?.n ?? 0;
  } catch {
    return 0; // 読めないことは checkSite が知らせる
  }
}

export async function buildDailyReport(env: RelayEnv, now: number, weekly: boolean): Promise<string | null> {
  const to = now - SETTLE_SECONDS;
  const reports: SiteReport[] = [];
  const weeklyCounts: string[] = [];
  let plaintext = 0;
  for (const { site, db } of siteDatabases(env)) {
    if (!db) {
      if (weekly) weeklyCounts.push(`${site} は未接続`);
      continue;
    }
    reports.push(await checkSite(site, db, to - DAY, to));
    if (site === 'griftai.org') plaintext = await countPlaintextIntakes(db, to - DAY, to);
    if (weekly) {
      const week = await checkSite(site, db, to - 7 * DAY, to);
      weeklyCounts.push(week.readable ? `${site} ${week.total}件` : `${site} は読めません`);
    }
  }
  const sections: string[] = [];
  const troubled = reports.filter((report) => report.hasProblem);
  if (troubled.length > 0 || plaintext > 0) {
    sections.push(['【朝の点検】資料請求の通知に差があります（過去24時間）', ...troubled.flatMap((report) => report.lines)].join('\n'));
    if (plaintext > 0) sections.push(`griftai.org：暗号化されずに保存された受付が ${plaintext}件あります。暗号化の鍵の設定を確かめてください。`);
  }
  if (weekly) {
    const closing = troubled.length > 0 ? '上の内容を確かめてください。' : '仕組みは動いています。';
    sections.push(`【週のまとめ】先週の資料請求：${weeklyCounts.join('、')}。${closing}`);
  }
  return sections.length > 0 ? sections.join('\n\n') : null;
}

export async function runDailyCheck(env: RelayEnv, now: number): Promise<void> {
  // 月曜 9 時（日本時間）は、協定世界時でも月曜 0 時。
  const weekly = new Date(now * 1000).getUTCDay() === 1;
  const report = await buildDailyReport(env, now, weekly);
  if (report === null) return;
  const webhookUrl = validateWebhookUrl(env.SLACK_WEBHOOK_URL);
  const slack = webhookUrl === null ? { ok: false } : await postToSlack(webhookUrl, slackPayload(report));
  const day = new Date(now * 1000).toISOString().slice(0, 10);
  const mailed = await sendStaffEmail(env, {
    subject: `[資料請求] ${report.startsWith('【朝の点検】') ? '朝の点検：通知に差があります' : '週のまとめ'}`,
    text: report,
    idempotencyKey: `document-notice-daily-${day}`,
  });
  if (!slack.ok) console.error('notice-slack-relay:daily_slack_failed');
  if (!mailed) console.error('notice-slack-relay:daily_email_failed');
}

/** griftai.org の受付を 90 日で消す。griftai.org には定期実行が無いので、ここで行う。cor-jp.com は contact-chat が消す。 */
export async function purgeExpiredGriftIntakes(env: RelayEnv, now: number): Promise<void> {
  if (!env.GRIFT_DB) return;
  const cutoff = now - RETENTION_DAYS * DAY;
  try {
    await env.GRIFT_DB.prepare("DELETE FROM document_request_intake WHERE created_at < datetime(?, 'unixepoch')").bind(cutoff).run();
    await env.GRIFT_DB.prepare('DELETE FROM document_notice WHERE created_at < ?').bind(cutoff).run();
    await env.GRIFT_DB.prepare('DELETE FROM document_applicant_mail WHERE created_at < ?').bind(cutoff).run();
  } catch {
    console.error('notice-slack-relay:retention_cleanup_failed');
  }
}

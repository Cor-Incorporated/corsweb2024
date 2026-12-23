/**
 * 資料を請求した方への自動返信（改修提案書 第3版 4-3・4-5、ADR-0025 の改訂）。
 *
 * - 送るのは、請求された資料のリンクだけ。宣伝は入れない（入れると、別の同意が要る広告のメールになる）。
 * - フォームに入力された名前と会社名は、本文に入れない。他人のアドレスと宣伝文を入れて送らせないため。
 * - 同じ宛先へは、同じ資料につき 24 時間に 1 通まで。呼び出し側が、ボットの確認を通った請求にだけ使う。
 * - 失敗したら 1 回だけ送り直す。それでもだめなら failed を残し、送り役の毎朝の点検が受付番号を知らせる。
 * griftai の src/lib/document-request/applicant-mail.ts が同じ決まりを使う。
 */
import {
  COMPANY_PROFILE_SLUGS,
  createDocumentDownloadUrl,
} from './document-link';
import { DOCUMENT_LOCALES, type DocumentLocale } from './document-request-copy';
import { getEmailProvider } from './email';
import { logContactFailure } from './log';
import { decryptText, textHmac } from './storage';
import type { Env } from './types';

const SITE = 'https://cor-jp.com';
const ONE_PER_ADDRESS_SECONDS = 24 * 60 * 60;
/** 1 回目に失敗したとき（または途中で止まったとき）に送り直すまでの秒。 */
export const APPLICANT_MAIL_RETRY_SECONDS = 15 * 60;
const MAX_ATTEMPTS = 2;
const RETRY_BATCH = 10;

const nowSeconds = (): number => Math.floor(Date.now() / 1000);

export function buildApplicantMail(
  locale: DocumentLocale,
  receiptId: string,
  url: string,
): { subject: string; text: string } {
  if (locale === 'en') {
    return {
      subject: 'Your document from Cor.Inc.: Company profile',
      text: [
        'Thank you for requesting the company profile of Cor.Inc.',
        'You can download it from the link below for 7 days.',
        '',
        url,
        '',
        `Receipt number: ${receiptId}`,
        'If you have any questions, just reply to this email.',
        'If you did not request this document, please ignore this email.',
        '',
        'Cor.Inc.',
        'Tenjin Pine Crest 719, 2-3-10 Tenjin, Chuo-ku, Fukuoka 810-0001, Japan',
        `${SITE}/en/`,
        `Privacy policy: ${SITE}/en/privacy/`,
      ].join('\n'),
    };
  }
  return {
    subject: '【Cor.】ご請求の資料：会社紹介資料',
    text: [
      'Cor.株式会社です。会社紹介資料をご請求いただき、ありがとうございます。',
      '下のリンクから、7日間ダウンロードできます。',
      '',
      url,
      '',
      `受付番号：${receiptId}`,
      'ご質問は、このメールにそのまま返信してください。',
      'お心当たりのない場合は、このメールを破棄してください。',
      '',
      'Cor.株式会社',
      '〒810-0001 福岡県福岡市中央区天神2丁目3-10 天神パインクレスト719号',
      `${SITE}/`,
      `プライバシーポリシー：${SITE}/privacy/`,
    ].join('\n'),
  };
}

interface MailRow {
  receipt_id: string;
  document_slug: string;
  attempts: number;
  created_at: number;
}

const localeOf = (slug: string): DocumentLocale =>
  DOCUMENT_LOCALES.find((locale) => COMPANY_PROFILE_SLUGS[locale] === slug) ?? 'ja';

/** 1 通送り、結果を控えに書く。期限は控えの作成時刻から決めるので、送り直しても本文は同じになる。 */
async function deliver(env: Env, row: MailRow, email: string): Promise<void> {
  let sent = false;
  try {
    const locale = localeOf(row.document_slug);
    const path = await createDocumentDownloadUrl(env, row.receipt_id, locale, row.created_at, 'mail');
    const provider = getEmailProvider(env);
    if (email && path && provider.ok) {
      const { subject, text } = buildApplicantMail(locale, row.receipt_id, `${SITE}${path}`);
      await provider.provider.send(
        email,
        env.CONTACT_FROM_EMAIL,
        subject,
        text,
        env.CONTACT_TO_EMAIL || 'cloudia@cor-jp.com',
        undefined,
        { idempotencyKey: `cor-document-link/${row.receipt_id}` },
      );
      sent = true;
    }
  } catch {
    /* 下で控えに残す。宛先を含みうるので、内容はログに出さない。 */
  }
  if (!sent) logContactFailure('document_applicant_mail_failed');
  const attempts = row.attempts + 1;
  try {
    await (sent
      ? env.DB!.prepare("UPDATE document_applicant_mail SET state = 'sent', attempts = ?, sent_at = ?, last_error = '' WHERE receipt_id = ? AND state = 'pending'")
        .bind(attempts, nowSeconds(), row.receipt_id)
      : env.DB!.prepare("UPDATE document_applicant_mail SET state = ?, attempts = ?, next_attempt_at = ?, last_error = 'send_failed' WHERE receipt_id = ? AND state = 'pending'")
        .bind(attempts >= MAX_ATTEMPTS ? 'failed' : 'pending', attempts, nowSeconds() + APPLICANT_MAIL_RETRY_SECONDS, row.receipt_id)
    ).run();
  } catch {
    logContactFailure('document_applicant_mail_storage_failed');
  }
}

/**
 * 控えを残してから、応答のあとに 1 通送る。送ることにしたとき true を返す。
 * 設定が足りない、24 時間以内に送った、控えを残せない、のどれかなら送らずに false（受付と画面での受け渡しは止めない）。
 */
export async function queueApplicantMail(
  env: Env,
  ctx: Pick<ExecutionContext, 'waitUntil'> | undefined,
  request: { receiptId: string; email: string; locale: DocumentLocale },
): Promise<boolean> {
  const now = nowSeconds();
  const slug = COMPANY_PROFILE_SLUGS[request.locale];
  try {
    if (!env.DB || !getEmailProvider(env).ok) return false;
    if (!await createDocumentDownloadUrl(env, request.receiptId, request.locale, now, 'mail')) return false;
    const address = await textHmac(env.PII_HMAC_KEY, `document-mail|${slug}|${request.email.toLowerCase()}`);
    const inserted = await env.DB.prepare(`
      INSERT INTO document_applicant_mail (receipt_id, document_slug, address_hmac, next_attempt_at, created_at)
      SELECT ?, ?, ?, ?, ?
      WHERE NOT EXISTS (SELECT 1 FROM document_applicant_mail WHERE address_hmac = ? AND created_at > ?)
      ON CONFLICT (receipt_id) DO NOTHING
    `).bind(
      request.receiptId, slug, address, now + APPLICANT_MAIL_RETRY_SECONDS, now,
      address, now - ONE_PER_ADDRESS_SECONDS,
    ).run();
    if (inserted.meta.changes !== 1) return false;
  } catch {
    logContactFailure('document_applicant_mail_storage_failed');
    return false;
  }
  const sending = deliver(env, { receipt_id: request.receiptId, document_slug: slug, attempts: 0, created_at: now }, request.email);
  if (ctx) ctx.waitUntil(sending);
  else await sending;
  return true;
}

const isMissingTable = (error: unknown): boolean => error instanceof Error && /no such table/i.test(error.message);

/** 15 分ごとの定期実行。1 回目に届かなかった分と、途中で止まった分を送り直す。 */
export async function retryDueApplicantMails(env: Env): Promise<void> {
  if (!env.DB) return;
  let due: Array<MailRow & { email_ciphertext: string }>;
  try {
    due = (await env.DB.prepare(`
      SELECT m.receipt_id, m.document_slug, m.attempts, m.created_at, s.email_ciphertext
      FROM document_applicant_mail m JOIN submission_intake s ON s.receipt_id = m.receipt_id
      WHERE m.state = 'pending' AND m.next_attempt_at <= ?
      ORDER BY m.next_attempt_at LIMIT ?
    `).bind(nowSeconds(), RETRY_BATCH).all<MailRow & { email_ciphertext: string }>()).results ?? [];
  } catch (error) {
    // migration 0019 の適用前は表が無い。送り直すものも無い。
    if (isMissingTable(error)) return;
    throw error;
  }
  for (const row of due) {
    let email = '';
    try {
      email = await decryptText(env.PII_ENCRYPTION_KEY, row.email_ciphertext);
    } catch {
      /* 宛先が読めない。空のまま送信に失敗させ、控えに failed を残す。 */
    }
    await deliver(env, row, email);
  }
}

export async function purgeExpiredApplicantMails(env: Env, olderThanSeconds: number): Promise<void> {
  try {
    await env.DB?.prepare('DELETE FROM document_applicant_mail WHERE created_at < ?').bind(nowSeconds() - olderThanSeconds).run();
  } catch (error) {
    if (!isMissingTable(error)) throw error;
  }
}

import { getEmailProvider, getInternalCcRecipients } from './email';
import { logContactFailure } from './log';
import { decryptText, textHmac } from './storage';
import { digestCutoff, TRIAGE_REASON_LABELS, type TriageLevel, type TriageReason } from './triage';
import type { Env } from './types';

/** 1 通に入れる件数。残りは次の定期実行（15 分後）が送る。 */
const DIGEST_LIMIT = 40;
/** 送信の途中で止まった行を、次の回が拾い直すまでの時間。 */
const STALE_CLAIM_SECONDS = 60 * 60;

interface DigestRow {
  outbox_id: string;
  submission_id: string;
  delivery_status: Exclude<TriageLevel, 'immediate'>;
  receipt_id: string;
  name_ciphertext: string;
  email_ciphertext: string;
  company_ciphertext: string;
  message_ciphertext: string;
  created_at: number;
  metadata_json: string | null;
}

export interface DigestEntry {
  level: Exclude<TriageLevel, 'immediate'>;
  receiptId: string;
  createdAt: number;
  reasons: string[];
  /** 復号できなかったときは null。受付番号だけでも知らせる。 */
  content: { name: string; email: string; company: string; message: string } | null;
}

function readReasons(metadata: string | null): string[] {
  try {
    const parsed = JSON.parse(metadata ?? '{}') as { reasons?: unknown };
    if (!Array.isArray(parsed.reasons)) return [];
    return parsed.reasons
      .filter((reason): reason is TriageReason => typeof reason === 'string' && Object.hasOwn(TRIAGE_REASON_LABELS, reason))
      .map((reason) => TRIAGE_REASON_LABELS[reason]);
  } catch {
    return [];
  }
}

const formatJst = (seconds: number): string => new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
}).format(new Date(seconds * 1000));

function entryLines(entry: DigestEntry): string[] {
  return [
    `受付番号: ${entry.receiptId}（${formatJst(entry.createdAt)}）`,
    `分けた理由: ${entry.reasons.join('、') || '(記録なし)'}`,
    ...(entry.content
      ? [
        `お名前: ${entry.content.name}`,
        `会社名: ${entry.content.company || '(未記入)'}`,
        `メール: ${entry.content.email}`,
        '',
        entry.content.message,
      ]
      : ['内容を読み出せませんでした。受付番号で確かめてください。']),
    '',
    '----------------------------------------',
    '',
  ];
}

export function buildDigestSubject(entries: readonly DigestEntry[]): string {
  const quarantined = entries.filter((entry) => entry.level === 'quarantine').length;
  return `[お問い合わせのまとめ] 営業らしい連絡 ${entries.length - quarantined}件、無差別な宣伝 ${quarantined}件`;
}

export function buildDigestBody(entries: readonly DigestEntry[]): string {
  const section = (title: string, level: DigestEntry['level']): string[] => {
    const items = entries.filter((entry) => entry.level === level);
    return items.length ? [`■ ${title}（${items.length}件）`, '', ...items.flatMap(entryLines)] : [];
  };
  return [
    'cor-jp.com のお問い合わせのうち、すぐに知らせなかったものをまとめました。',
    '機械の判定なので、本物の相談が混ざることがあります。混ざっていたら、下のメールアドレスへ返信してください。',
    'このメールに返信しても、相手には届きません。',
    '',
    ...section('営業らしい連絡', 'digest'),
    ...section('無差別な宣伝', 'quarantine'),
  ].join('\n').trimEnd();
}

async function readEntry(env: Env, row: DigestRow): Promise<DigestEntry> {
  let content: DigestEntry['content'] = null;
  try {
    const [name, email, company, message] = await Promise.all(
      [row.name_ciphertext, row.email_ciphertext, row.company_ciphertext, row.message_ciphertext]
        .map((value) => decryptText(env.PII_ENCRYPTION_KEY, value)),
    );
    content = { name, email, company, message };
  } catch {
    logContactFailure('inquiry_digest_unreadable');
  }
  return {
    level: row.delivery_status,
    receiptId: row.receipt_id,
    createdAt: Number(row.created_at),
    reasons: readReasons(row.metadata_json),
    content,
  };
}

/** 朝 9 時（JST）を過ぎた最初の定期実行で、それまでの分を 1 通で送る。無ければ送らない。 */
export async function sendInquiryDigest(env: Env, now: number = Math.floor(Date.now() / 1000)): Promise<number> {
  if (!env.DB) return 0;
  const db = env.DB;
  const found = await db.prepare(`
    SELECT o.outbox_id, o.submission_id, o.delivery_status, s.receipt_id, s.name_ciphertext, s.email_ciphertext,
      s.company_ciphertext, s.message_ciphertext, s.created_at,
      (SELECT a.metadata_json FROM audit_events a
        WHERE a.submission_id = o.submission_id AND a.event_type = 'submission_queued' LIMIT 1) AS metadata_json
    FROM notification_outbox o JOIN submission_intake s ON s.submission_id = o.submission_id
    WHERE o.message_type = 'internal' AND o.delivery_status IN ('digest', 'quarantine')
      AND s.created_at < ?
      AND (o.status = 'pending' OR (o.status = 'processing' AND o.updated_at < ?))
    ORDER BY s.created_at, o.outbox_id
    LIMIT ${DIGEST_LIMIT}
  `).bind(digestCutoff(now), now - STALE_CLAIM_SECONDS).all<DigestRow>();
  const rows = found.results ?? [];
  if (!rows.length) return 0;

  const emailProvider = getEmailProvider(env);
  if (!emailProvider.ok) {
    logContactFailure('email_unconfigured');
    return 0;
  }

  // 定期実行が重なっても 2 通にならないよう、先に行を取る。取れた行だけを送る。
  const claimed: DigestRow[] = [];
  for (const row of rows) {
    const result = await db.prepare(`
      UPDATE notification_outbox SET status='processing', attempts=attempts+1, updated_at=?
      WHERE outbox_id=? AND (status='pending' OR (status='processing' AND updated_at < ?))
    `).bind(now, row.outbox_id, now - STALE_CLAIM_SECONDS).run();
    if ((result.meta?.changes || 0) > 0) claimed.push(row);
  }
  if (!claimed.length) return 0;

  try {
    const entries: DigestEntry[] = [];
    for (const row of claimed) entries.push(await readEntry(env, row));
    const key = await textHmac(env.PII_HMAC_KEY, claimed.map((row) => row.submission_id).join('|'));
    const sent = await emailProvider.provider.send(
      env.CONTACT_TO_EMAIL || 'cloudia@cor-jp.com',
      env.CONTACT_FROM_EMAIL,
      buildDigestSubject(entries),
      buildDigestBody(entries),
      undefined,
      getInternalCcRecipients(env),
      { idempotencyKey: `cor-inquiry-digest/${key.slice(0, 48)}` },
    );
    await db.batch(claimed.flatMap((row) => [
      db.prepare("UPDATE notification_outbox SET status='sent', provider_message_id=?, sent_at=?, updated_at=? WHERE outbox_id=?")
        .bind(sent.messageId, now, now, row.outbox_id),
      db.prepare("UPDATE submission_intake SET status='sent', updated_at=? WHERE submission_id=?")
        .bind(now, row.submission_id),
    ]));
    return claimed.length;
  } catch {
    logContactFailure('inquiry_digest_failed');
    // 次の回がすぐ拾えるように戻す。受付済みで記録だけ失敗したときは、上の鍵が二重の送信を防ぐ。
    await db.batch(claimed.map((row) =>
      db.prepare("UPDATE notification_outbox SET status='pending', updated_at=? WHERE outbox_id=? AND status='processing'")
        .bind(now, row.outbox_id)));
    return 0;
  }
}

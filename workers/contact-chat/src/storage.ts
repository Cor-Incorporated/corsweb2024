import type {
  Env,
  NormalizedInquiry,
  StructuredLead,
  Classification,
  ContactIntent,
  ChatMode,
  ChatLocale,
  NotificationMessage,
  NotificationType,
} from './types';
import { readEntryRoute, type EntryRoute } from './entry-route';
import { COMMITMENT_STATE_KEYS } from './commitment-state';
import { notificationFailureCode } from './log';
import type { InquiryCaseCopySource } from './case-copy';
import type { InquiryClassification } from './inquiry-classification';
import { readStoredClassification } from './inquiry-classification';
import type { InquiryEntryContext } from './inquiry-context';
import { readStoredEntryContext } from './inquiry-context';
import { comparableMessage, triageInquiry, type TriageLevel } from './triage';
import { MAX_CONVERSATION_EXCERPT_LEN, normalizeStructuredLead } from './validate';

export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
export const SUBMISSION_TTL_SECONDS = 90 * 24 * 60 * 60;
const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const PHONE_PATTERN = /(?:\+?\d[\d\s().-]{6,}\d)/;

export interface SessionState {
  sessionId: string;
  intent: ContactIntent | '';
  mode: ChatMode;
  locale: ChatLocale;
  source: string;
  stage: string;
  turnCount: number;
  structuredLead: StructuredLead;
  missingFields: string[];
  classification: Classification;
  summary: string;
  conversationExcerpt: string;
  /** 業種と path は最初に決まった値を保つ（後の要求で変えない）。 */
  entry: InquiryEntryContext;
  machineClassification: InquiryClassification;
  entryRoute?: EntryRoute;
}

/** 受付の記録へ写す、サーバーが決めた文脈。ブラウザの値からは作らない。 */
export interface InquiryRecordContext {
  entry: InquiryEntryContext;
  classification: InquiryClassification;
  entryRoute?: EntryRoute;
}

export interface StoredSubmission {
  inquiry: NormalizedInquiry;
  submissionId: string;
  receiptId: string;
  outboxId: string;
  messageType: NotificationType;
  requestKind: 'inquiry' | 'document';
  documentId: string;
  industry: string;
  consentVersion: string;
  /** 保存行の作成時刻（unix 秒）。live の解放時刻との比較に使う。 */
  createdAt: number;
  /** 受付言語（ページの言語）。古い行は ''。 */
  locale: string;
}

export interface CreateSubmissionResult {
  submissionId: string;
  receiptId: string;
  duplicate: boolean;
}

const SAME_MESSAGE_WINDOW_SECONDS = 24 * 60 * 60;

/** 社内への知らせ方を決める。同じ文面は、本文ではなく鍵付きのハッシュで数える。 */
async function decideTriage(
  env: Env,
  db: D1Database,
  inquiry: NormalizedInquiry,
  context: InquiryRecordContext,
  now: number,
): Promise<{ level: TriageLevel; metadata: string }> {
  const comparable = comparableMessage(inquiry.message);
  const messageHash = comparable ? (await textHmac(env.PII_HMAC_KEY, `message|${comparable}`)).slice(0, 32) : '';
  const same = messageHash
    ? await db.prepare(`
      SELECT COUNT(*) AS count FROM audit_events
      WHERE created_at > ? AND event_type = 'submission_queued' AND json_extract(metadata_json, '$.messageHash') = ?
    `).bind(now - SAME_MESSAGE_WINDOW_SECONDS, messageHash).first<{ count: number }>()
    : null;
  const { level, reasons } = triageInquiry({
    message: inquiry.message,
    // ブラウザが送った分類は使わない。サーバーが会話から決めた分類だけを見る。
    modelClassification: context.classification.reason === 'model_sales'
      ? 'sales'
      : context.classification.reason === 'model_spam' ? 'spam' : '',
    sameMessageCount: Number(same?.count ?? 0),
  });
  return { level, metadata: JSON.stringify({ triage: level, reasons, ...(messageHash ? { messageHash } : {}) }) };
}

const nowSeconds = (): number => Math.floor(Date.now() / 1000);

function redactMetadataValue(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim().slice(0, 240);
  if (!trimmed) return undefined;
  return EMAIL_PATTERN.test(trimmed) || PHONE_PATTERN.test(trimmed) ? '[redacted]' : trimmed;
}

function redactStructuredLead(lead: StructuredLead | undefined): StructuredLead {
  if (!lead) return {};
  return {
    purpose: redactMetadataValue(lead.purpose),
    industryRole: redactMetadataValue(lead.industryRole),
    dataSensitivity: redactMetadataValue(lead.dataSensitivity),
    stage: redactMetadataValue(lead.stage),
    timingBudget: redactMetadataValue(lead.timingBudget),
    discoverySource: redactMetadataValue(lead.discoverySource),
    contactReason: redactMetadataValue(lead.contactReason),
  };
}

export function newSessionId(): string {
  return crypto.randomUUID();
}

export function newReceiptId(): string {
  return `COR-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

function asSafeId(value: unknown, max = 128): string | null {
  if (typeof value !== 'string' || value.length < 1 || value.length > max) return null;
  return /^[A-Za-z0-9._:-]+$/.test(value) ? value : null;
}

export function normalizeSessionId(value: unknown): string | null {
  return asSafeId(value);
}

export function normalizeIdempotencyKey(value: unknown): string {
  const candidate = asSafeId(value, 160);
  return candidate || crypto.randomUUID();
}

function bytesToBase64(bytes: Uint8Array): string {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}

function base64ToBytes(value: string): Uint8Array {
  const text = atob(value);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes;
}

async function keyBytes(secret: string): Promise<ArrayBuffer> {
  // Accept a 32-byte base64 secret, but hash a passphrase for operational ergonomics.
  try {
    const decoded = base64ToBytes(secret);
    if (decoded.byteLength === 32) return decoded.buffer as ArrayBuffer;
  } catch {
    // Fall through to SHA-256 derivation.
  }
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return digest;
}

async function importAesKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', await keyBytes(secret), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptText(secret: string | undefined, plaintext: string): Promise<string> {
  if (!secret) throw new Error('PII storage is not configured');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await importAesKey(secret);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plaintext));
  return `v1.${bytesToBase64(iv)}.${bytesToBase64(new Uint8Array(ciphertext))}`;
}

export async function decryptText(secret: string | undefined, encoded: string): Promise<string> {
  if (!secret) throw new Error('PII storage is not configured');
  const [version, ivText, ciphertextText] = encoded.split('.');
  if (version !== 'v1' || !ivText || !ciphertextText) throw new Error('invalid encrypted value');
  const key = await importAesKey(secret);
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(ivText) },
    key,
    base64ToBytes(ciphertextText),
  );
  return new TextDecoder().decode(plaintext);
}

export async function textHmac(secret: string | undefined, value: string): Promise<string> {
  if (!secret) throw new Error('PII storage is not configured');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function emailHmac(secret: string | undefined, email: string): Promise<string> {
  return textHmac(secret, email.toLowerCase());
}

export async function upsertContactSession(env: Env, state: SessionState): Promise<void> {
  if (!env.DB) return;
  const now = nowSeconds();
  const conversationExcerpt = await encryptText(
    env.PII_ENCRYPTION_KEY,
    state.conversationExcerpt.slice(0, MAX_CONVERSATION_EXCERPT_LEN),
  );
  await env.DB.prepare(`
    INSERT INTO contact_sessions
      (session_id, intent, mode, locale, source, stage, turn_count,
       structured_lead_json, missing_fields_json, classification, summary_text,
       conversation_excerpt_ciphertext, industry, entry_path,
       machine_classification, classification_reason, classification_origin, classification_version,
       entry_route, status, created_at, updated_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
    ON CONFLICT(session_id) DO UPDATE SET
      intent=excluded.intent, mode=excluded.mode, locale=excluded.locale,
      source=excluded.source, stage=excluded.stage, turn_count=excluded.turn_count,
      -- JSON1 merge keeps fields collected in earlier turns when the model
      -- omits them from a later partial structuredLead response.
      structured_lead_json=json_patch(contact_sessions.structured_lead_json, excluded.structured_lead_json),
      missing_fields_json=excluded.missing_fields_json,
      summary_text=excluded.summary_text,
      conversation_excerpt_ciphertext=excluded.conversation_excerpt_ciphertext,
      -- 業種と path: 会話で最初に来た「空でない」業種の値を採り、その後は変えない
      -- （業種でない入口から始めて、途中で業種のページから開き直した会話も拾う）。
      industry=CASE WHEN contact_sessions.industry <> '' THEN contact_sessions.industry ELSE excluded.industry END,
      entry_path=CASE WHEN contact_sessions.industry <> '' THEN contact_sessions.entry_path ELSE excluded.entry_path END,
      -- 分類: モデルの判定が既に在るとき、モデルの判定でない値（start の no_model_turn、
      -- 解析できない応答の model_unparsed）では上書きしない。モデルの判定どうしは後の値を使う。
      -- 旧い classification の列も同じ条件で守る。
      classification=CASE WHEN contact_sessions.classification_origin = 'model' AND excluded.classification_origin <> 'model'
        THEN contact_sessions.classification ELSE excluded.classification END,
      machine_classification=CASE WHEN contact_sessions.classification_origin = 'model' AND excluded.classification_origin <> 'model'
        THEN contact_sessions.machine_classification ELSE excluded.machine_classification END,
      classification_reason=CASE WHEN contact_sessions.classification_origin = 'model' AND excluded.classification_origin <> 'model'
        THEN contact_sessions.classification_reason ELSE excluded.classification_reason END,
      classification_version=CASE WHEN contact_sessions.classification_origin = 'model' AND excluded.classification_origin <> 'model'
        THEN contact_sessions.classification_version ELSE excluded.classification_version END,
      classification_origin=CASE WHEN contact_sessions.classification_origin = 'model' AND excluded.classification_origin <> 'model'
        THEN contact_sessions.classification_origin ELSE excluded.classification_origin END,
      status='active', updated_at=excluded.updated_at, expires_at=excluded.expires_at
  `).bind(
    state.sessionId,
    state.intent,
    state.mode,
    state.locale,
    state.source,
    state.stage,
    state.turnCount,
    JSON.stringify(redactStructuredLead(state.structuredLead)),
    JSON.stringify(state.missingFields),
    state.classification,
    state.summary.slice(0, 1500),
    conversationExcerpt,
    state.entry.industry,
    state.entry.entryPath,
    state.machineClassification.value,
    state.machineClassification.reason,
    state.machineClassification.origin,
    state.machineClassification.version,
    state.entryRoute ?? 'unknown',
    now,
    now,
    now + SESSION_TTL_SECONDS,
  ).run();
}

export async function recordNonConsultationPurpose(db: D1Database, sessionId: string, purposeHash: string): Promise<void> {
  await db.prepare(`
    UPDATE contact_sessions
    SET structured_lead_json = json_set(COALESCE(NULLIF(structured_lead_json, ''), '{}'), '$.${COMMITMENT_STATE_KEYS.nonConsultationPurposeHash}', ?)
    WHERE session_id = ?
  `).bind(purposeHash, sessionId).run();
}

export async function reserveCommitmentNote(db: D1Database, sessionId: string, purposeHash: string): Promise<boolean> {
  const result = await db.prepare(`
    UPDATE contact_sessions
    SET structured_lead_json = json_set(COALESCE(NULLIF(structured_lead_json, ''), '{}'), '$.${COMMITMENT_STATE_KEYS.askedAt}', ?1)
    WHERE session_id = ?2
      AND json_extract(COALESCE(NULLIF(structured_lead_json, ''), '{}'), '$.${COMMITMENT_STATE_KEYS.askedAt}') IS NULL
      AND json_extract(COALESCE(NULLIF(structured_lead_json, ''), '{}'), '$.${COMMITMENT_STATE_KEYS.nonConsultationPurposeHash}') IS NOT ?3
  `).bind(nowSeconds(), sessionId, purposeHash).run();
  return result.meta.changes === 1;
}

export interface TrustedSession {
  summary: string;
  structuredLeadJson: string | null;
  classification: Classification | '';
  context: InquiryRecordContext;
}

/** submit の時に、サーバーが保存した会話の状態を読む。暗号文の列は読まない。 */
export async function readTrustedSession(env: Env, sessionId: string | null): Promise<TrustedSession | null> {
  if (!env.DB || !sessionId) return null;
  const row = await env.DB.prepare(`
    SELECT summary_text, structured_lead_json, classification, industry, entry_path, entry_route,
      machine_classification, classification_reason, classification_origin, classification_version
    FROM contact_sessions WHERE session_id = ? AND status = 'active' AND expires_at > ? LIMIT 1
  `).bind(sessionId, nowSeconds()).first<Record<string, unknown>>();
  if (!row) return null;
  const classification = row.classification;
  return {
    summary: typeof row.summary_text === 'string' ? row.summary_text.trim() : '',
    structuredLeadJson: typeof row.structured_lead_json === 'string' ? row.structured_lead_json : null,
    classification: classification === 'genuine' || classification === 'sales' || classification === 'spam'
      ? classification
      : '',
    context: { entry: readStoredEntryContext(row), classification: readStoredClassification(row),
      entryRoute: readEntryRoute(row.entry_route) },
  };
}

/** 案件の写しの元。受付の番号で引き、個人情報と暗号文の列は SELECT しない。 */
export async function getInquiryCaseCopySource(env: Env, receiptId: string): Promise<InquiryCaseCopySource | null> {
  if (!env.DB) return null;
  return env.DB.prepare(`
    SELECT receipt_id, industry, entry_path, entry_route, machine_classification, classification_reason,
      classification_origin, classification_version, created_at
    FROM submission_intake WHERE receipt_id = ? LIMIT 1
  `).bind(receiptId).first<InquiryCaseCopySource>();
}

export async function createSubmission(
  env: Env,
  inquiry: NormalizedInquiry,
  options: { idempotencyKey: string; sessionId?: string | null; context: InquiryRecordContext },
): Promise<CreateSubmissionResult> {
  if (!env.DB) throw new Error('D1 is not configured');
  const existing = await env.DB.prepare(
    'SELECT submission_id, receipt_id FROM submission_intake WHERE idempotency_key = ? LIMIT 1',
  ).bind(options.idempotencyKey).first<{ submission_id: string; receipt_id: string }>();
  if (existing) return { submissionId: existing.submission_id, receiptId: existing.receipt_id, duplicate: true };

  const submissionId = crypto.randomUUID();
  const receiptId = newReceiptId();
  const now = nowSeconds();
  // Copy the already encrypted session excerpt into the submission row. This
  // avoids decrypting/re-encrypting chat content during handoff and prevents a
  // browser from injecting an arbitrary transcript at submit time.
  let sessionId = options.sessionId || null;
  let conversationExcerptCiphertext = '';
  if (sessionId) {
    const session = await env.DB.prepare(
      "SELECT session_id, conversation_excerpt_ciphertext FROM contact_sessions WHERE session_id = ? AND status = 'active' AND expires_at > ? LIMIT 1",
    ).bind(sessionId, nowSeconds()).first<{ session_id: string; conversation_excerpt_ciphertext?: string }>();
    if (!session) {
      sessionId = null;
    } else if (inquiry.shareConversation !== false) {
      conversationExcerptCiphertext = session.conversation_excerpt_ciphertext || '';
    }
  }
  if (!conversationExcerptCiphertext) {
    conversationExcerptCiphertext = await encryptText(
      env.PII_ENCRYPTION_KEY,
      (inquiry.conversationExcerpt || '').slice(0, MAX_CONVERSATION_EXCERPT_LEN),
    );
  }
  const pii = await Promise.all([
    encryptText(env.PII_ENCRYPTION_KEY, inquiry.name),
    encryptText(env.PII_ENCRYPTION_KEY, inquiry.email),
    encryptText(env.PII_ENCRYPTION_KEY, inquiry.company),
    encryptText(env.PII_ENCRYPTION_KEY, inquiry.message),
    encryptText(env.PII_ENCRYPTION_KEY, inquiry.conversationSummary),
    emailHmac(env.PII_HMAC_KEY, inquiry.email),
  ]);
  const [name, email, company, message, summary, emailHash] = pii;
  const outboxId = crypto.randomUUID();
  const triage = await decideTriage(env, env.DB, inquiry, options.context, now);
  const statements = [
    env.DB.prepare(`
      INSERT INTO submission_intake
        (submission_id, idempotency_key, session_id, receipt_id,
         name_ciphertext, email_ciphertext, company_ciphertext,
         message_ciphertext, summary_ciphertext, conversation_excerpt_ciphertext,
         email_hmac, intent, source,
         structured_lead_json, utm_json, classification, industry, entry_path,
         machine_classification, classification_reason, classification_origin, classification_version,
         entry_route, status, created_at, updated_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?, ?)
    `).bind(
      submissionId,
      options.idempotencyKey,
      sessionId,
      receiptId,
      name,
      email,
      company,
      message,
      summary,
      conversationExcerptCiphertext,
      emailHash,
      inquiry.intent,
      inquiry.source,
      JSON.stringify(redactStructuredLead(inquiry.structuredLead)),
      JSON.stringify(inquiry.utm),
      inquiry.classification,
      options.context.entry.industry,
      options.context.entry.entryPath,
      options.context.classification.value,
      options.context.classification.reason,
      options.context.classification.origin,
      options.context.classification.version,
      options.context.entryRoute ?? 'unknown',
      now,
      now,
      now + SUBMISSION_TTL_SECONDS,
    ),
    env.DB.prepare(`
      INSERT INTO notification_outbox
        (outbox_id, submission_id, message_type, status, attempts, available_at,
         delivery_status, created_at, updated_at)
      VALUES (?, ?, 'internal', 'pending', 0, ?, ?, ?, ?)
    `).bind(outboxId, submissionId, now, triage.level === 'immediate' ? 'queued' : triage.level, now, now),
    env.DB.prepare(`
      INSERT INTO notification_outbox
        (outbox_id, submission_id, message_type, status, attempts, available_at,
         delivery_status, created_at, updated_at)
      VALUES (?, ?, 'receipt', 'pending', 0, ?, 'queued', ?, ?)
    `).bind(crypto.randomUUID(), submissionId, now, now, now),
    env.DB.prepare(`
      INSERT INTO audit_events (event_id, event_type, submission_id, session_id, metadata_json, created_at)
      VALUES (?, 'submission_queued', ?, ?, ?, ?)
    `).bind(crypto.randomUUID(), submissionId, sessionId, triage.metadata, now),
  ];
  try {
    await env.DB.batch(statements);
  } catch (error) {
    // A concurrent retry may have won the unique idempotency key race.
    const raced = await env.DB.prepare(
      'SELECT submission_id, receipt_id FROM submission_intake WHERE idempotency_key = ? LIMIT 1',
    ).bind(options.idempotencyKey).first<{ submission_id: string; receipt_id: string }>();
    if (raced) return { submissionId: raced.submission_id, receiptId: raced.receipt_id, duplicate: true };
    throw error;
  }
  return { submissionId, receiptId, duplicate: false };
}

export interface DocumentRequestRecord {
  name: string;
  email: string;
  company: string;
  industry: string;
  discoverySource: string;
  discoveryOther: string;
  documentId: string;
  consentVersion: string;
  /** 資料の版。未指定は ''（記録なし）。 */
  documentVersion?: string;
  /** 元のページの path。自社の同一 origin のもので、検査を通ったものだけ。未指定は ''（記録なし）。 */
  entryPath?: string;
  /** フォームを表示するたびに発行される乱数。未指定は ''（トークンなし）。 */
  formToken?: string;
  /** 資料請求の画面の言語。担当が返信の言語を決めるために保存する。未指定は ''（記録なし）。 */
  locale?: string;
}

export function tokyoDayKey(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * トークン付きの受付で「同じ内容」を見る並び。トークンと合わせて鍵にする（平文は保存しない）。
 * メールは問い合わせの email_hmac と同じく小文字にそろえる。日は入れない（表示のたびにトークンが変わるため）。
 */
function documentRequestContent(record: DocumentRequestRecord): string {
  return JSON.stringify([
    record.email.toLowerCase(),
    record.name,
    record.company,
    record.industry,
    record.discoverySource,
    record.discoveryOther,
    record.documentId,
    record.documentVersion ?? '',
    record.consentVersion,
    record.locale ?? '',
    record.entryPath ?? '',
  ]);
}

/**
 * 受付を 1 件にまとめる単位（#537）。
 * - トークン付き: 同じトークン（＝同じ表示のフォーム）と同じ内容の再送だけをまとめる。
 *   別のトークンなら、同じ日・メール・業種・資料・版でも別の受付。同じトークンでも内容が違えば別の受付
 *   （先の申込者の受付番号を返さない）。
 * - トークンなし（JS 無し・既存の API クライアント）: 同じ日・メール・資料・版・業種を 1 件にまとめる。
 *   再送か新たな依頼かは区別できない。旧い鍵（メール・資料・日。業種を含まない）の行は、業種が同じときだけ引き継ぐ。
 */
async function documentRequestKeys(
  env: Env,
  record: DocumentRequestRecord,
  day: string,
): Promise<{ idempotencyKey: string; legacyKey: string }> {
  if (record.formToken) {
    const digest = await textHmac(env.PII_HMAC_KEY, `${record.formToken}|${documentRequestContent(record)}`);
    return { idempotencyKey: `doc.t.${digest}`, legacyKey: '' };
  }
  // トークンなしの鍵は、既存の受付と同じ小文字化を保つ。
  const hmac = (value: string): Promise<string> => emailHmac(env.PII_HMAC_KEY, value);
  const parts = [record.email, record.documentId];
  return {
    idempotencyKey: `doc.${await hmac([...parts, record.documentVersion ?? '', record.industry, day].join('|'))}`,
    legacyKey: `doc.${await hmac([...parts, day].join('|'))}`,
  };
}

interface StoredIntakeId {
  submission_id: string;
  receipt_id: string;
}

async function findIntake(env: Env, idempotencyKey: string): Promise<StoredIntakeId | null> {
  if (!env.DB) return null;
  return env.DB.prepare(
    'SELECT submission_id, receipt_id FROM submission_intake WHERE idempotency_key = ? LIMIT 1',
  ).bind(idempotencyKey).first<StoredIntakeId>();
}

/** 旧鍵との互換は、同じ業種で、版が記録されていない行に限る。 */
async function findLegacyDocumentIntake(
  env: Env,
  legacyKey: string,
  industry: string,
): Promise<StoredIntakeId | null> {
  if (!env.DB || !legacyKey) return null;
  const lookup = `
    SELECT submission_id, receipt_id FROM submission_intake
    WHERE idempotency_key = ? AND request_kind = 'document' AND industry = ?
  `;
  try {
    return await env.DB.prepare(lookup + " AND document_version = '' LIMIT 1")
      .bind(legacyKey, industry).first<StoredIntakeId>();
  } catch (error) {
    // 0011 の適用前は全行が版未記録なので、従来の検索が使える。
    if (!(error instanceof Error) || !/no such column: document_version/i.test(error.message)) throw error;
    return env.DB.prepare(lookup + ' LIMIT 1').bind(legacyKey, industry).first<StoredIntakeId>();
  }
}

async function findStoredDocumentIntake(
  env: Env,
  keys: { idempotencyKey: string; legacyKey: string },
  industry: string,
): Promise<StoredIntakeId | null> {
  return await findIntake(env, keys.idempotencyKey)
    ?? await findLegacyDocumentIntake(env, keys.legacyKey, industry);
}

export async function createDocumentRequest(
  env: Env,
  record: DocumentRequestRecord,
  now: Date = new Date(),
): Promise<CreateSubmissionResult> {
  if (!env.DB) throw new Error('D1 is not configured');
  const keys = await documentRequestKeys(env, record, tokyoDayKey(now));
  const existing = await findStoredDocumentIntake(env, keys, record.industry);
  if (existing) return { submissionId: existing.submission_id, receiptId: existing.receipt_id, duplicate: true };

  const submissionId = crypto.randomUUID();
  const receiptId = newReceiptId();
  const createdAt = Math.floor(now.getTime() / 1000);
  const summary = '資料請求を記録した。資料は送っていない。';
  const [name, email, company, message, summaryCipher, excerpt, emailHash] = await Promise.all([
    encryptText(env.PII_ENCRYPTION_KEY, record.name),
    encryptText(env.PII_ENCRYPTION_KEY, record.email),
    encryptText(env.PII_ENCRYPTION_KEY, record.company),
    encryptText(env.PII_ENCRYPTION_KEY, record.documentId),
    encryptText(env.PII_ENCRYPTION_KEY, summary),
    encryptText(env.PII_ENCRYPTION_KEY, ''),
    emailHmac(env.PII_HMAC_KEY, record.email),
  ]);
  // 自由記述は「その他」の時だけ入る。空なら暗号文の列も空のまま。
  const discoveryOtherCipher = record.discoveryOther
    ? await encryptText(env.PII_ENCRYPTION_KEY, record.discoveryOther)
    : '';
  const statements = [
    env.DB.prepare(`
      INSERT INTO submission_intake
        (submission_id, idempotency_key, session_id, receipt_id,
         name_ciphertext, email_ciphertext, company_ciphertext,
         message_ciphertext, summary_ciphertext, conversation_excerpt_ciphertext,
         email_hmac, intent, source,
         structured_lead_json, utm_json, classification, status,
         created_at, updated_at, expires_at,
         request_kind, document_id, industry, consent_version,
         discovery_source, discovery_other_ciphertext, entry_path)
      VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, '', 'document-request', '{}', '{}', '', 'stored', ?, ?, ?, 'document', ?, ?, ?, ?, ?, ?)
    `).bind(
      submissionId,
      keys.idempotencyKey,
      receiptId,
      name,
      email,
      company,
      message,
      summaryCipher,
      excerpt,
      emailHash,
      createdAt,
      createdAt,
      createdAt + SUBMISSION_TTL_SECONDS,
      record.documentId,
      record.industry,
      record.consentVersion,
      record.discoverySource,
      discoveryOtherCipher,
      record.entryPath ?? '',
    ),
    env.DB.prepare(`
      INSERT INTO notification_outbox
        (outbox_id, submission_id, message_type, status, attempts, available_at,
         delivery_status, created_at, updated_at)
      VALUES (?, ?, 'internal', 'pending', 0, ?, 'queued', ?, ?)
    `).bind(crypto.randomUUID(), submissionId, createdAt, createdAt, createdAt),
    env.DB.prepare(`
      INSERT INTO audit_events (event_id, event_type, submission_id, session_id, metadata_json, created_at)
      VALUES (?, 'document_request_stored', ?, NULL, ?, ?)
    `).bind(
      crypto.randomUUID(),
      submissionId,
      JSON.stringify({
        documentId: record.documentId,
        industry: record.industry,
        consentVersion: record.consentVersion,
        locale: record.locale ?? '',
        entryPath: record.entryPath ?? '',
        documentVersion: record.documentVersion ?? '',
      }),
      createdAt,
    ),
  ];
  try {
    await env.DB.batch(statements);
  } catch (error) {
    // 同時の再送が鍵の競合に勝った可能性がある。あればその行を返す。
    const raced = await findStoredDocumentIntake(env, keys, record.industry);
    if (raced) return { submissionId: raced.submission_id, receiptId: raced.receipt_id, duplicate: true };
    throw error;
  }
  await saveDocumentColumn(env, 'locale', submissionId, record.locale ?? '');
  await saveDocumentColumn(env, 'document_version', submissionId, record.documentVersion ?? '');
  return { submissionId, receiptId, duplicate: false };
}

/**
 * 受付言語（migration 0010）と資料の版（migration 0011）は、migration が当たる前の DB でも
 * 受付を止めないよう、保存とは別に書く。列が無い・書けないときは '' のまま（記録なし）。受付の成否には影響しない。
 */
async function saveDocumentColumn(
  env: Env,
  column: 'locale' | 'document_version',
  submissionId: string,
  value: string,
): Promise<void> {
  if (!env.DB || !value) return;
  try {
    await env.DB.prepare(`UPDATE submission_intake SET ${column} = ? WHERE submission_id = ?`).bind(value, submissionId).run();
  } catch {
    // migration が未適用。記録なしのまま。
  }
}

async function readDocumentLocale(env: Env, submissionId: string): Promise<string> {
  if (!env.DB) return '';
  try {
    const row = await env.DB.prepare('SELECT locale FROM submission_intake WHERE submission_id = ? LIMIT 1')
      .bind(submissionId).first<{ locale?: string }>();
    return typeof row?.locale === 'string' ? row.locale : '';
  } catch {
    return '';
  }
}

export interface DocumentRequestSyncProjection {
  receiptId: string;
  documentId: string;
  industry: '' | 'medical' | 'shigyo' | 'construction' | 'manufacturing' | 'education';
  consentVersion: string;
  recordedAt: string;
  intakeStatus: 'stored';
  caseSyncStatus: string;
}

/**
 * 保存済みの資料請求から、同期に使う列だけを読む。
 * 暗号文の列は SELECT しない。復号しない。
 * createDocumentRequest の戻り（ID と duplicate）からは組み立てない。
 */
export async function readDocumentRequestSyncSource(
  env: Env,
  receiptId: string,
): Promise<DocumentRequestSyncProjection | null> {
  if (!env.DB) return null;
  const row = await env.DB.prepare(`
    SELECT receipt_id, document_id, industry, consent_version, created_at, status, request_kind, case_sync_status
    FROM submission_intake
    WHERE receipt_id = ? AND request_kind = 'document'
    LIMIT 1
  `).bind(receiptId).first<{
    receipt_id: string;
    document_id: string;
    industry: string;
    consent_version: string;
    created_at: number;
    status: string;
    request_kind: string;
    case_sync_status: string;
  }>();
  if (!row || row.status !== 'stored' || row.request_kind !== 'document') return null;
  if (!row.receipt_id || row.document_id !== 'company-deck' || !row.consent_version || !Number.isFinite(row.created_at)) return null;
  const industry = row.industry.trim();
  if (
    industry !== ''
    && industry !== 'medical'
    && industry !== 'shigyo'
    && industry !== 'construction'
    && industry !== 'manufacturing'
    && industry !== 'education'
  ) return null;
  return {
    receiptId: row.receipt_id,
    documentId: row.document_id,
    industry,
    consentVersion: row.consent_version,
    recordedAt: new Date(row.created_at * 1000).toISOString(),
    intakeStatus: 'stored',
    caseSyncStatus: row.case_sync_status || '',
  };
}

export async function claimDocumentCaseSync(
  env: Env,
  receiptId: string,
  fromStatus: '' | 'retry_scheduled',
): Promise<boolean> {
  if (!env.DB) return false;
  const result = await env.DB.prepare(`
    UPDATE submission_intake
    SET case_sync_status = 'sending', updated_at = ?
    WHERE receipt_id = ? AND request_kind = 'document' AND status = 'stored' AND case_sync_status = ?
  `).bind(nowSeconds(), receiptId, fromStatus).run();
  return (result.meta?.changes || 0) > 0;
}

export async function setDocumentCaseSyncStatus(env: Env, receiptId: string, status: string): Promise<void> {
  if (!env.DB) return;
  await env.DB.prepare(`
    UPDATE submission_intake
    SET case_sync_status = ?, updated_at = ?
    WHERE receipt_id = ? AND request_kind = 'document'
  `).bind(status, nowSeconds(), receiptId).run();
}

interface SubmissionRow {
  outbox_id: string;
  submission_id: string;
  receipt_id: string;
  message_type: NotificationType;
  name_ciphertext: string;
  email_ciphertext: string;
  company_ciphertext: string;
  message_ciphertext: string;
  summary_ciphertext: string;
  conversation_excerpt_ciphertext: string;
  intent: ContactIntent | '';
  source: string;
  structured_lead_json: string;
  utm_json: string;
  classification: Classification | '';
  request_kind?: string;
  document_id?: string;
  industry?: string;
  consent_version?: string;
  created_at?: number;
}

export async function getSubmissionForNotification(
  env: Env,
  submissionId: string,
  messageType: NotificationType = 'internal',
): Promise<StoredSubmission | null> {
  if (!env.DB) return null;
  const row = await env.DB.prepare(`
    SELECT o.outbox_id, o.message_type, s.submission_id, s.receipt_id,
      s.name_ciphertext, s.email_ciphertext,
      s.company_ciphertext, s.message_ciphertext, s.summary_ciphertext,
      s.conversation_excerpt_ciphertext,
      s.intent, s.source, s.structured_lead_json, s.utm_json, s.classification,
      s.request_kind, s.document_id, s.industry, s.consent_version, s.created_at
    FROM submission_intake s
    JOIN notification_outbox o ON o.submission_id = s.submission_id
    WHERE s.submission_id = ? AND o.message_type = ? AND o.status IN ('pending', 'processing')
    LIMIT 1
  `).bind(submissionId, messageType).first<SubmissionRow>();
  if (!row) return null;
  // Document notifications still work on databases predating this web inquiry migration.
  const attribution = messageType === 'internal' && row.request_kind !== 'document'
    ? await env.DB.prepare('SELECT entry_route FROM submission_intake WHERE submission_id = ? LIMIT 1')
      .bind(submissionId).first<{ entry_route?: unknown }>()
    : null;
  const [name, email, company, message, conversationSummary] = await Promise.all([
    decryptText(env.PII_ENCRYPTION_KEY, row.name_ciphertext),
    decryptText(env.PII_ENCRYPTION_KEY, row.email_ciphertext),
    decryptText(env.PII_ENCRYPTION_KEY, row.company_ciphertext),
    decryptText(env.PII_ENCRYPTION_KEY, row.message_ciphertext),
    decryptText(env.PII_ENCRYPTION_KEY, row.summary_ciphertext),
  ]);
  let structuredLead: StructuredLead = {};
  let utm: Record<string, string> = {};
  try { structuredLead = normalizeStructuredLead(JSON.parse(row.structured_lead_json)); } catch { /* safe default */ }
  try { utm = JSON.parse(row.utm_json) as Record<string, string>; } catch { /* safe default */ }
  // Legacy shared inquiries contain a summary or structured lead. A residual
  // encrypted excerpt alone does not establish permission to forward it.
  const reviewedOnly = row.request_kind !== 'document' && !conversationSummary && !Object.keys(structuredLead).length;
  const conversationExcerpt = !reviewedOnly && messageType === 'internal' && row.conversation_excerpt_ciphertext
    ? await decryptText(env.PII_ENCRYPTION_KEY, row.conversation_excerpt_ciphertext)
    : '';
  return {
    submissionId: row.submission_id,
    receiptId: row.receipt_id,
    outboxId: row.outbox_id,
    messageType: row.message_type,
    requestKind: row.request_kind === 'document' ? 'document' : 'inquiry',
    documentId: row.document_id || '',
    industry: row.industry || '',
    consentVersion: row.consent_version || '',
    createdAt: Number(row.created_at ?? 0),
    locale: row.request_kind === 'document' ? await readDocumentLocale(env, row.submission_id) : '',
    inquiry: {
      name,
      email,
      company,
      message,
      ...(reviewedOnly ? { shareConversation: false } : {}),
      summaryText: conversationSummary,
      conversationSummary,
      classification: row.classification,
      intent: row.intent,
      source: row.source,
      ...(messageType === 'internal' && row.request_kind !== 'document'
        ? { entryRoute: readEntryRoute(attribution?.entry_route) } : {}),
      structuredLead,
      utm,
      ...(messageType === 'internal' && conversationExcerpt ? { conversationExcerpt } : {}),
    },
  };
}

export async function markOutboxProcessing(env: Env, submissionId: string, messageType: NotificationType = 'internal'): Promise<void> {
  if (!env.DB) return;
  await env.DB.prepare(`UPDATE notification_outbox SET status='processing', delivery_status='sending', attempts=attempts+1, updated_at=? WHERE submission_id=? AND message_type=? AND status IN ('pending','processing')`).bind(nowSeconds(), submissionId, messageType).run();
}

/** Queue へ投入済み。formToken 付きの同一申込の再送で、二重 enqueue を省く印。 */
export const NOTIFY_ENQUEUE_COMMITTED = 'notify_enqueued';
/** いま Queue へ投入しようとしている最中。並行した再送の claim を 1 件に絞る。 */
export const NOTIFY_ENQUEUE_IN_PROGRESS = 'enqueue_in_progress';
/** claim 後に Worker が落ちたとき、同じ行を再 claim できるまでの秒数（Queue send 前の in_progress 回収）。 */
export const ENQUEUE_CLAIM_STALE_SECONDS = 120;

export async function documentNotificationEnqueueLastError(
  env: Env,
  submissionId: string,
): Promise<string | null> {
  if (!env.DB) return null;
  const row = await env.DB.prepare(
    "SELECT last_error FROM notification_outbox WHERE submission_id=? AND message_type='internal' LIMIT 1",
  ).bind(submissionId).first<{ last_error: string | null }>();
  return row?.last_error ?? null;
}

export async function isDocumentNotificationEnqueueCommitted(
  env: Env,
  submissionId: string,
): Promise<boolean> {
  if (!env.DB) return false;
  const row = await env.DB.prepare(
    "SELECT last_error FROM notification_outbox WHERE submission_id=? AND message_type='internal' LIMIT 1",
  ).bind(submissionId).first<{ last_error: string | null }>();
  return row?.last_error === NOTIFY_ENQUEUE_COMMITTED;
}

/**
 * まだ Queue へ入っていない（または投入失敗）社内通知だけが取得できる。
 * 成功した duplicate は claim しない。
 */
export async function claimDocumentNotificationEnqueue(env: Env, submissionId: string): Promise<boolean> {
  if (!env.DB) return false;
  const now = nowSeconds();
  const staleBefore = now - ENQUEUE_CLAIM_STALE_SECONDS;
  const result = await env.DB.prepare(`
    UPDATE notification_outbox
    SET last_error=?, updated_at=?
    WHERE submission_id=? AND message_type='internal'
      AND status='pending' AND delivery_status='queued'
      AND (
        last_error IS NULL
        OR last_error='notify_not_enqueued'
        OR (last_error=? AND updated_at < ?)
      )
  `).bind(NOTIFY_ENQUEUE_IN_PROGRESS, now, submissionId, NOTIFY_ENQUEUE_IN_PROGRESS, staleBefore).run();
  return (result.meta?.changes || 0) > 0;
}

/** Resend Idempotency-Key の公式保持（秒）。これを過ぎた自動再送はしない。 */
export const RESEND_IDEMPOTENCY_RETENTION_SECONDS = 24 * 60 * 60;

export type DocumentNoticeProviderGate =
  | 'send'
  | 'already_recorded'
  | 'ambiguous'
  | 'expired'
  | 'storage_unavailable';

type ProviderGateRow = {
  provider_message_id: string | null;
  resend_payload_digest?: string;
  resend_provider_attempt_at?: number;
  attempts: number;
  delivery_status: string;
};

function readProviderGateRow(
  row: ProviderGateRow | null,
  payloadDigest: string,
  now: number,
): DocumentNoticeProviderGate | 'stamp' {
  if (!row) return 'storage_unavailable';
  if (row.provider_message_id) return 'already_recorded';
  const digest = row.resend_payload_digest ?? '';
  const attemptAt = Number(row.resend_provider_attempt_at) || 0;
  if (digest && attemptAt === 0) return 'ambiguous';
  if (attemptAt > 0) {
    if (digest !== payloadDigest) return 'ambiguous';
    if (now - attemptAt > RESEND_IDEMPOTENCY_RETENTION_SECONDS) return 'expired';
    return 'send';
  }
  if (digest && digest !== payloadDigest) return 'ambiguous';
  if (
    row.attempts >= 2
    && !digest
    && row.delivery_status === 'failed'
  ) return 'ambiguous';
  return 'stamp';
}

/**
 * 資料請求社内通知の Resend 送信前ゲート。
 * 最初の送信可能性を `resend_provider_attempt_at` に原子的に刻み、保持超過・曖昧・D1 不可は fail closed。
 */
export async function gateDocumentNoticeProviderSend(
  env: Env,
  submissionId: string,
  payloadDigest: string,
  now: number = nowSeconds(),
): Promise<DocumentNoticeProviderGate> {
  if (!env.DB) return 'storage_unavailable';
  let row: ProviderGateRow | null;
  try {
    row = await env.DB.prepare(`
      SELECT provider_message_id, resend_payload_digest, resend_provider_attempt_at, attempts, delivery_status
      FROM notification_outbox WHERE submission_id=? AND message_type='internal' LIMIT 1
    `).bind(submissionId).first<ProviderGateRow>();
  } catch {
    return 'storage_unavailable';
  }
  let decision = readProviderGateRow(row, payloadDigest, now);
  if (decision !== 'stamp') return decision;
  try {
    const result = await env.DB.prepare(`
      UPDATE notification_outbox
      SET resend_provider_attempt_at=?, resend_payload_digest=?, updated_at=?
      WHERE submission_id=? AND message_type='internal'
        AND COALESCE(provider_message_id, '')=''
        AND resend_provider_attempt_at=0
        AND (resend_payload_digest='' OR resend_payload_digest=?)
    `).bind(now, payloadDigest, now, submissionId, payloadDigest).run();
    if ((result.meta?.changes || 0) > 0) return 'send';
  } catch {
    return 'storage_unavailable';
  }
  try {
    row = await env.DB.prepare(`
      SELECT provider_message_id, resend_payload_digest, resend_provider_attempt_at, attempts, delivery_status
      FROM notification_outbox WHERE submission_id=? AND message_type='internal' LIMIT 1
    `).bind(submissionId).first<ProviderGateRow>();
  } catch {
    return 'storage_unavailable';
  }
  decision = readProviderGateRow(row, payloadDigest, now);
  if (decision === 'stamp') return 'ambiguous';
  return decision;
}

export async function markOutboxResendAmbiguous(env: Env, submissionId: string): Promise<void> {
  if (!env.DB) return;
  await env.DB.prepare(`
    UPDATE notification_outbox
    SET status='pending', delivery_status='held', last_error='notify_resend_ambiguous', updated_at=?
    WHERE submission_id=? AND message_type='internal'
  `).bind(nowSeconds(), submissionId).run();
}

export async function markOutboxResendExpired(env: Env, submissionId: string): Promise<void> {
  if (!env.DB) return;
  await env.DB.prepare(`
    UPDATE notification_outbox
    SET status='pending', delivery_status='held', last_error='notify_resend_expired', updated_at=?
    WHERE submission_id=? AND message_type='internal'
  `).bind(nowSeconds(), submissionId).run();
}

export async function markOutboxResendStorageUnavailable(env: Env, submissionId: string): Promise<void> {
  if (!env.DB) return;
  await env.DB.prepare(`
    UPDATE notification_outbox
    SET status='pending', delivery_status='held', last_error='notify_resend_storage_unavailable', updated_at=?
    WHERE submission_id=? AND message_type='internal'
  `).bind(nowSeconds(), submissionId).run();
}

/** 投入に成功したあと、投入済みの印を付ける。 */
export async function markDocumentNotificationEnqueueCommitted(env: Env, submissionId: string): Promise<void> {
  if (!env.DB) return;
  await env.DB.prepare(`
    UPDATE notification_outbox
    SET last_error=?, updated_at=?
    WHERE submission_id=? AND message_type='internal'
      AND status='pending' AND delivery_status='queued'
      AND (last_error IS NULL OR last_error IN (?, 'notify_not_enqueued'))
  `).bind(NOTIFY_ENQUEUE_COMMITTED, nowSeconds(), submissionId, NOTIFY_ENQUEUE_IN_PROGRESS).run();
}

/** Atomically claims a pending message so duplicate queue deliveries cannot send twice. */
export async function claimOutbox(env: Env, submissionId: string, messageType: NotificationType = 'internal'): Promise<boolean> {
  if (!env.DB) return false;
  const result = await env.DB.prepare(`
    UPDATE notification_outbox
    SET status='processing', delivery_status='sending', attempts=attempts+1, updated_at=?,
        last_error=CASE WHEN last_error=? THEN NULL ELSE last_error END
    WHERE submission_id=? AND message_type=? AND status='pending'
      -- まとめで送る問い合わせは、キューの再送でも 1 通ずつ送らない（inquiry-digest.ts が送る）。
      AND delivery_status NOT IN ('digest', 'quarantine')
  `).bind(nowSeconds(), NOTIFY_ENQUEUE_COMMITTED, submissionId, messageType).run();
  return (result.meta?.changes || 0) > 0;
}

export async function markOutboxSent(
  env: Env,
  submissionId: string,
  messageType: NotificationType = 'internal',
  providerMessageId = '',
  deliveryStatus = 'accepted',
  options: { updateSubmission?: boolean; clearError?: boolean } = {},
): Promise<void> {
  if (!env.DB) return;
  const now = nowSeconds();
  const updateSubmission = options.updateSubmission !== false && messageType === 'internal';
  // 資料請求だけ、送れた時点で以前の last_error（投入失敗・失敗コード）を消す。問い合わせの SQL は変えない。
  const clearError = options.clearError === true ? ', last_error=NULL' : '';
  await env.DB.batch([
    env.DB.prepare(`UPDATE notification_outbox SET status='sent', delivery_status=?, provider_message_id=?, sent_at=?, updated_at=?${clearError} WHERE submission_id=? AND message_type=?`).bind(deliveryStatus, providerMessageId, now, now, submissionId, messageType),
    // 既存のsubmission statusは「社内通知が送れた」ことを意味するため、本人確認メールの
    // 成否で上書きしない。資料請求は status を stored のままにし、送付済みと読ませない。
    ...(updateSubmission
      ? [env.DB.prepare("UPDATE submission_intake SET status='sent', updated_at=? WHERE submission_id=?").bind(now, submissionId)]
      : []),
  ]);
}

/** 通知先が未確定の資料請求。行は残し、Resend は呼ばない。 */
export async function markOutboxHeld(env: Env, submissionId: string, messageType: NotificationType = 'internal'): Promise<void> {
  if (!env.DB) return;
  await env.DB.prepare(
    "UPDATE notification_outbox SET status='pending', delivery_status='held', last_error='notify_not_released', updated_at=? WHERE submission_id=? AND message_type=?",
  ).bind(nowSeconds(), submissionId, messageType).run();
}

/**
 * 保存はできたが、Queue へ投入できなかった社内通知の印。応答は notification:'pending'。
 * pending/queued のままの行だけに付ける（held・failed・sent は上書きしない）。cron の回収と照会 SQL が読む。
 */
export async function markOutboxNotEnqueued(env: Env, submissionId: string): Promise<void> {
  if (!env.DB) return;
  await env.DB.prepare(
    "UPDATE notification_outbox SET last_error='notify_not_enqueued', updated_at=? WHERE submission_id=? AND message_type='internal' AND status='pending' AND delivery_status='queued'",
  ).bind(nowSeconds(), submissionId).run();
}

/**
 * cron が Queue へ入れ直す資料請求の社内通知。送信器が受け付けていないもののうち、
 * 作成から一定時間たち、Queue の再試行の上限（attempts）に達していないものだけ。held は含めない
 * （過去の held を設定変更で流さない）。PII は読まない。
 * 入れ直した行は markOutboxRequeued で updated_at を進めるので、Queue が止まっている間も、
 * 上限（limit）より後ろの行が先頭の行に押し出されず、順に回る。
 */
export async function listStrandedDocumentNotices(
  env: Env,
  options: { olderThanSeconds: number; maxAttempts: number; limit?: number },
): Promise<string[]> {
  if (!env.DB) return [];
  const cutoff = nowSeconds() - options.olderThanSeconds;
  const result = await env.DB.prepare(`
    SELECT o.submission_id AS submission_id
    FROM notification_outbox o JOIN submission_intake s ON s.submission_id = o.submission_id
    WHERE s.request_kind = 'document' AND o.message_type = 'internal'
      AND o.status = 'pending' AND o.delivery_status IN ('queued', 'failed')
      AND o.created_at <= ? AND o.attempts < ?
    ORDER BY o.updated_at, o.created_at
    LIMIT ?
  `).bind(cutoff, options.maxAttempts, options.limit ?? 50).all<{ submission_id: string }>();
  return (result.results ?? []).map((item) => item.submission_id);
}

/** cron が Queue へ入れ直した印。updated_at を進め、次の cron では別の行を先に拾う。状態は変えない。 */
export async function markOutboxRequeued(env: Env, submissionId: string): Promise<void> {
  if (!env.DB) return;
  await env.DB.prepare(
    "UPDATE notification_outbox SET updated_at=? WHERE submission_id=? AND message_type='internal' AND status='pending'",
  ).bind(nowSeconds(), submissionId).run();
}

export function markOutboxFailed(env: Env, submissionId: string, errorMessage: string): Promise<void>;
export function markOutboxFailed(env: Env, submissionId: string, messageType: NotificationType, errorMessage: string): Promise<void>;
export async function markOutboxFailed(
  env: Env,
  submissionId: string,
  messageTypeOrError: NotificationType | string,
  maybeErrorMessage?: string,
): Promise<void> {
  if (!env.DB) return;
  const messageType: NotificationType = messageTypeOrError === 'receipt' ? 'receipt' : 'internal';
  const errorMessage = maybeErrorMessage ?? messageTypeOrError;
  // エラー本文はプロバイダや入力値を含み得るため保存しない。HTTP status だけを固定形式で残す。
  const safeError = notificationFailureCode(errorMessage);
  await env.DB.prepare("UPDATE notification_outbox SET status='pending', delivery_status='failed', last_error=?, updated_at=? WHERE submission_id=? AND message_type=?").bind(safeError, nowSeconds(), submissionId, messageType).run();
}

export async function purgeExpiredData(env: Env): Promise<void> {
  if (!env.DB) return;
  const now = nowSeconds();
  // 送信は 90 日、会話は 30 日で期限が切れる。期限内の送信が参照している会話を消すと
  // 外部キー違反になり、D1 の batch は全体が取り消される（#430）。
  // 期限切れの送信・通知・監査を先に消すので、その送信だけが参照していた会話は同じ回で消える。
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM audit_events WHERE submission_id IN (SELECT submission_id FROM submission_intake WHERE expires_at < ?)`)
      .bind(now),
    env.DB.prepare(`DELETE FROM notification_outbox WHERE submission_id IN (SELECT submission_id FROM submission_intake WHERE expires_at < ?)`)
      .bind(now),
    env.DB.prepare('DELETE FROM submission_intake WHERE expires_at < ?').bind(now),
    env.DB.prepare(
      `DELETE FROM contact_sessions
       WHERE expires_at < ?
         AND NOT EXISTS (
           SELECT 1 FROM submission_intake
           WHERE submission_intake.session_id = contact_sessions.session_id
             AND submission_intake.expires_at >= ?
         )`,
    ).bind(now, now),
  ]);
}

export function queueMessage(submissionId: string, messageType?: NotificationType): NotificationMessage {
  // No type preserves old Queue payloads; all newly created rows pass the type
  // explicitly so internal and receipt notifications remain observable.
  return messageType ? { submissionId, messageType } : { submissionId };
}

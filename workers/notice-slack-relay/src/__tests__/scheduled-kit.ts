// 定期実行の試験の道具。D1 の代わりに SQLite、Slack と Resend の代わりに記録用の fetch を使う。
import { DatabaseSync } from 'node:sqlite';
import { vi } from 'vitest';
import { asD1, openDatabase } from '../../../contact-chat/src/__tests__/document-test-kit';
import type { RelayEnv } from '../env';
import { TEST_WEBHOOK_URL, testEnv } from './test-kit';

/** griftai の migrations/document-request/ と同じ表（列を変えるときは両方を直す）。 */
const GRIFT_SCHEMA = `
  CREATE TABLE document_request_intake (
    idempotency_key TEXT PRIMARY KEY NOT NULL,
    receipt_id TEXT NOT NULL UNIQUE,
    submission_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE document_notice (
    receipt_id TEXT PRIMARY KEY,
    state TEXT NOT NULL DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at INTEGER NOT NULL,
    sent_at INTEGER,
    last_error TEXT NOT NULL DEFAULT '',
    meta_json TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL,
    email_state TEXT NOT NULL DEFAULT 'pending',
    email_attempts INTEGER NOT NULL DEFAULT 0,
    email_next_attempt_at INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE document_applicant_mail (
    receipt_id TEXT PRIMARY KEY,
    document_slug TEXT NOT NULL,
    address_hmac TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at INTEGER NOT NULL,
    sent_at INTEGER,
    last_error TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  );`;

/** 2027-01-12（火）9:00 日本時間。 */
export const TUESDAY_9AM = Date.parse('2027-01-12T09:00:00+09:00') / 1000;
/** 2027-01-11（月）9:00 日本時間。 */
export const MONDAY_9AM = TUESDAY_9AM - 86400;

export interface Harness {
  cor: DatabaseSync;
  grift: DatabaseSync;
  env: RelayEnv;
  slack: string[];
  emails: Array<{ subject: string; text: string; to: string[]; key: string }>;
  other: string[];
  /** 次から返す応答。 */
  slackStatus: number;
  slackHeaders: Record<string, string>;
  emailStatus: number;
}

export function harness(overrides: Partial<RelayEnv> = {}): Harness {
  const cor = openDatabase();
  const grift = new DatabaseSync(':memory:');
  grift.exec(GRIFT_SCHEMA);
  const h: Harness = {
    cor,
    grift,
    env: testEnv({
      COR_DB: asD1(cor),
      GRIFT_DB: asD1(grift),
      GRIFT_NOTICE_URL: 'https://griftai.org/api/contact/document-notice',
      RESEND_API_KEY: 'test-key',
      NOTICE_TO_EMAILS: 'staff@example.com',
      NOTICE_FROM_EMAIL: 'noreply@example.com',
      ...overrides,
    }),
    slack: [],
    emails: [],
    other: [],
    slackStatus: 200,
    slackHeaders: {},
    emailStatus: 200,
  };
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const body = String(init?.body ?? '');
    if (url === TEST_WEBHOOK_URL) {
      h.slack.push((JSON.parse(body) as { text: string }).text);
      return new Response(h.slackStatus === 200 ? 'ok' : 'error', { status: h.slackStatus, headers: h.slackHeaders });
    }
    if (url === 'https://api.resend.com/emails') {
      const mail = JSON.parse(body) as { subject: string; text: string; to: string[] };
      h.emails.push({ ...mail, key: new Headers(init?.headers).get('Idempotency-Key') ?? '' });
      return new Response('{"id":"re_1"}', { status: h.emailStatus });
    }
    h.other.push(url);
    return new Response('{}', { status: 200 });
  }));
  return h;
}

export function addCorIntake(h: Harness, receiptId: string, createdAt: number, email = 'accepted'): void {
  const id = `id-${receiptId}`;
  h.cor.prepare(`
    INSERT INTO submission_intake
      (submission_id, idempotency_key, receipt_id, name_ciphertext, email_ciphertext, company_ciphertext,
       message_ciphertext, summary_ciphertext, email_hmac, request_kind, created_at, updated_at, expires_at)
    VALUES (?, ?, ?, 'v1', 'v1', 'v1', 'v1', 'v1', 'h', 'document', ?, ?, ?)`)
    .run(id, id, receiptId, createdAt, createdAt, createdAt + 90 * 86400);
  h.cor.prepare(`
    INSERT INTO notification_outbox
      (outbox_id, submission_id, message_type, status, available_at, delivery_status, created_at, updated_at)
    VALUES (?, ?, 'internal', 'sent', ?, ?, ?, ?)`)
    .run(id, id, createdAt, email, createdAt, createdAt);
}

export function addGriftIntake(h: Harness, receiptId: string, createdAt: number, submission = 'v1.iv.ct'): void {
  h.grift.prepare("INSERT INTO document_request_intake VALUES (?, ?, ?, datetime(?, 'unixepoch'))")
    .run(receiptId, receiptId, submission, createdAt);
}

export function addNotice(
  db: DatabaseSync,
  receiptId: string,
  values: { state?: string; attempts?: number; next?: number; createdAt: number; meta?: object; email?: string },
): void {
  const base = [receiptId, values.state ?? 'pending', values.attempts ?? 0, values.next ?? 0, JSON.stringify(values.meta ?? {}), values.createdAt];
  const extra = values.email === undefined ? '' : ', email_state';
  db.prepare(`INSERT INTO document_notice (receipt_id, state, attempts, next_attempt_at, meta_json, created_at${extra})
    VALUES (?, ?, ?, ?, ?, ?${extra ? ', ?' : ''})`).run(...base, ...(values.email === undefined ? [] : [values.email]));
}

export function noticeOf(db: DatabaseSync, receiptId: string) {
  return db.prepare('SELECT * FROM document_notice WHERE receipt_id = ?').get(receiptId) as {
    state: string; attempts: number; next_attempt_at: number; last_error: string; sent_at: number | null;
  };
}

/** 申込者への自動返信の控え。 */
export function addApplicantMail(db: DatabaseSync, receiptId: string, state: string, createdAt: number): void {
  db.prepare(`INSERT INTO document_applicant_mail (receipt_id, document_slug, address_hmac, state, next_attempt_at, created_at)
    VALUES (?, 'doc', 'h', ?, 0, ?)`).run(receiptId, state, createdAt);
}

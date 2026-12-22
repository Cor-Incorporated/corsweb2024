/**
 * 受け付ける JSON は 2 種類。合成（キー 2 つ）と、実受付（下の INTAKE_FIELDS のキーちょうど）。
 * 氏名とメールアドレスのキーはどちらにも無い。余分なキーがあれば拒む。
 */

/** preview で一度使った合成番号。再送・再登録しない（R9）。 */
export const RETIRED_SYNTHETIC_RECEIPT_ID = 'COR-20261214-ABCDEF12' as const;

export const SYNTHETIC_LABEL = 'document-notice-synthetic' as const;

/** 実受付の通知。両サイトが同じ値を送る。 */
export const INTAKE_LABEL = 'document-request' as const;

export const COR_RECEIPT_ID_PATTERN = /^COR-\d{8}-[0-9A-F]{8}$/;
export const GRIFT_RECEIPT_ID_PATTERN = /^R-\d{8}-[0-9a-f]{4}$/;

export const NOTICE_SITES = ['cor-jp.com', 'griftai.org'] as const;
export type NoticeSite = (typeof NOTICE_SITES)[number];

/** 資料の ID と、サイトごとに受け付ける資料。各サイトの DOCUMENT_REQUEST_ID と試験で揃える。 */
export const DOCUMENT_TITLES: Readonly<Record<NoticeSite, Readonly<Record<string, string>>>> = {
  'cor-jp.com': { 'company-deck': '会社紹介資料' },
  'griftai.org': { 'grift-cli-overview': 'Grift 導入検討資料' },
};

export const ROLE_LABELS: Readonly<Record<string, string>> = {
  executive: '経営者・役員',
  manager: '部門の責任者',
  staff: '担当者',
  engineer: 'エンジニア本人',
  other: 'その他',
};

export const PURPOSE_LABELS: Readonly<Record<string, string>> = {
  review: '業務を見直したい',
  cost: '費用と進め方を知りたい',
  internal: '社内説明に使う',
  trial: 'テスト導入を検討',
  howto: '推薦・採用の進め方を知りたい',
  partner: '協業・取材',
  other: 'その他',
};

const SYNTHETIC_FIELDS = ['receiptId', 'label'] as const;
const INTAKE_FIELDS = [
  'receiptId',
  'label',
  'site',
  'document',
  'locale',
  'company',
  'role',
  'purpose',
  'entryPath',
  'requestedAt',
] as const;
const MAX_BODY_BYTES = 4096;
const MAX_COMPANY_LEN = 200;
const ENTRY_PATH_PATTERN = /^\/(?:[A-Za-z0-9_-]+\/)*$/;
const MAX_ENTRY_PATH_LEN = 160;

export type SyntheticNotice = {
  readonly receiptId: string;
  readonly label: typeof SYNTHETIC_LABEL;
};

export type IntakeNotice = {
  readonly receiptId: string;
  readonly label: typeof INTAKE_LABEL;
  readonly site: NoticeSite;
  readonly document: string;
  readonly locale: 'ja' | 'en';
  /** 入力されたままの会社名。Slack へ出す前に message.ts が変換する。null は再送（控えに会社名を残さない）。 */
  readonly company: string | null;
  /** いまのフォームに欄が無い間は ''。 */
  readonly role: string;
  readonly purpose: string;
  readonly entryPath: string;
  /** 受付の時刻（unix 秒）。 */
  readonly requestedAt: number;
};

export type RelayRequest = SyntheticNotice | IntakeNotice;

export type ParseResult = { readonly ok: true; readonly body: RelayRequest } | { readonly ok: false };

/** 運用者が env に alone 設定する allowlist。未設定・退役 ID・形違いは null。 */
export function parseAllowlistReceipt(raw: string | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!COR_RECEIPT_ID_PATTERN.test(trimmed)) return null;
  if (trimmed === RETIRED_SYNTHETIC_RECEIPT_ID) return null;
  return trimmed;
}

function isJsonContentType(raw: string | null): boolean {
  if (raw === null) return false;
  const mediaType = raw.split(';')[0]?.trim().toLowerCase() ?? '';
  return mediaType === 'application/json';
}

function hasExactKeys(record: Record<string, unknown>, fields: readonly string[]): boolean {
  const keys = Object.keys(record);
  if (keys.length !== fields.length) return false;
  for (const field of fields) {
    if (!Object.prototype.hasOwnProperty.call(record, field)) return false;
  }
  return true;
}

async function readBoundedBody(request: Request): Promise<string | null> {
  const declared = request.headers.get('content-length');
  if (declared !== null) {
    const declaredLength = Number(declared);
    if (!Number.isInteger(declaredLength) || declaredLength < 0 || declaredLength > MAX_BODY_BYTES) {
      return null;
    }
  }
  const stream = request.body;
  if (stream === null) return null;
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value === undefined || value.length === 0) continue;
      total += value.length;
      if (total > MAX_BODY_BYTES) {
        try {
          await reader.cancel();
        } catch {
          /* 応答にもログにも出さない */
        }
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return new TextDecoder().decode(bytes);
}

function isNoticeSite(value: unknown): value is NoticeSite {
  return typeof value === 'string' && (NOTICE_SITES as readonly string[]).includes(value);
}

export function isReceiptIdOf(site: NoticeSite, receiptId: string): boolean {
  if (site === 'griftai.org') return GRIFT_RECEIPT_ID_PATTERN.test(receiptId);
  return COR_RECEIPT_ID_PATTERN.test(receiptId) && receiptId !== RETIRED_SYNTHETIC_RECEIPT_ID;
}

/** 決まった語の表にあるか、''（欄が無い・未回答）だけを通す。 */
function isKnownOrEmpty(labels: Readonly<Record<string, string>>, value: unknown): value is string {
  return typeof value === 'string' && (value === '' || Object.prototype.hasOwnProperty.call(labels, value));
}

function validateSynthetic(record: Record<string, unknown>, allowlist: string | null): SyntheticNotice | null {
  if (!hasExactKeys(record, SYNTHETIC_FIELDS)) return null;
  if (allowlist === null || record.receiptId !== allowlist) return null;
  return { receiptId: allowlist, label: SYNTHETIC_LABEL };
}

export function validateIntake(record: Record<string, unknown>): IntakeNotice | null {
  if (!hasExactKeys(record, INTAKE_FIELDS)) return null;
  const { receiptId, site, document, locale, company, role, purpose, entryPath, requestedAt } = record;
  if (!isNoticeSite(site)) return null;
  if (typeof receiptId !== 'string' || !isReceiptIdOf(site, receiptId)) return null;
  if (typeof document !== 'string' || !Object.prototype.hasOwnProperty.call(DOCUMENT_TITLES[site], document)) return null;
  if (locale !== 'ja' && locale !== 'en') return null;
  if (company !== null && (typeof company !== 'string' || company.length > MAX_COMPANY_LEN)) return null;
  if (!isKnownOrEmpty(ROLE_LABELS, role) || !isKnownOrEmpty(PURPOSE_LABELS, purpose)) return null;
  if (typeof entryPath !== 'string' || entryPath.length > MAX_ENTRY_PATH_LEN) return null;
  if (entryPath !== '' && !ENTRY_PATH_PATTERN.test(entryPath)) return null;
  if (typeof requestedAt !== 'number' || !/^[1-9]\d{9}$/.test(String(requestedAt))) return null;
  return { receiptId, label: INTAKE_LABEL, site, document, locale, company, role, purpose, entryPath, requestedAt };
}

function validateRecord(value: unknown, syntheticAllowlistReceipt: string | null): RelayRequest | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (record.label === SYNTHETIC_LABEL) return validateSynthetic(record, syntheticAllowlistReceipt);
  if (record.label === INTAKE_LABEL) return validateIntake(record);
  return null;
}

export async function parseRelayRequest(
  request: Request,
  allowlistReceipt: string | null,
): Promise<ParseResult> {
  if (!isJsonContentType(request.headers.get('content-type'))) return { ok: false };
  const raw = await readBoundedBody(request);
  if (raw === null || raw.length === 0) return { ok: false };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false };
  }
  const body = validateRecord(parsed, allowlistReceipt);
  if (body === null) return { ok: false };
  return { ok: true, body };
}

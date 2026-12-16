/**
 * 受け付ける JSON はキー 2 つだけ。氏名・メール等はスキーマに無い。
 */

/** preview で一度使った合成番号。再送・再登録しない（R9）。 */
export const RETIRED_SYNTHETIC_RECEIPT_ID = 'COR-20261214-ABCDEF12' as const;

export const SYNTHETIC_LABEL = 'document-notice-synthetic' as const;

/** 資料請求の資料種別。contact-chat / src/config の DOCUMENT_REQUEST_ID とパリティで揃える。 */
export const DOCUMENT_INTAKE_DOCUMENT_ID = 'company-deck' as const;

export const COR_RECEIPT_ID_PATTERN = /^COR-\d{8}-[0-9A-F]{8}$/;

const ALLOWED_INTAKE_LABELS: readonly string[] = [DOCUMENT_INTAKE_DOCUMENT_ID];
const ALLOWED_LABELS: readonly string[] = [SYNTHETIC_LABEL, ...ALLOWED_INTAKE_LABELS];
const BODY_FIELDS = ['receiptId', 'label'] as const;
const MAX_BODY_BYTES = 4096;

export type RelayRequest =
  | {
      readonly receiptId: string;
      readonly label: typeof SYNTHETIC_LABEL;
    }
  | {
      readonly receiptId: string;
      readonly label: typeof DOCUMENT_INTAKE_DOCUMENT_ID;
    };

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

function isClaimableReceiptId(receiptId: string): boolean {
  if (!COR_RECEIPT_ID_PATTERN.test(receiptId)) return false;
  if (receiptId === RETIRED_SYNTHETIC_RECEIPT_ID) return false;
  return true;
}

export function isIntakeDocumentLabel(label: string): label is typeof DOCUMENT_INTAKE_DOCUMENT_ID {
  return (ALLOWED_INTAKE_LABELS as readonly string[]).includes(label);
}

function validateRecord(value: unknown, syntheticAllowlistReceipt: string | null): RelayRequest | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (!hasExactKeys(record, BODY_FIELDS)) return null;
  const receiptId = record.receiptId;
  const label = record.label;
  if (typeof receiptId !== 'string' || typeof label !== 'string') return null;
  if (!ALLOWED_LABELS.includes(label)) return null;
  if (label === SYNTHETIC_LABEL) {
    if (syntheticAllowlistReceipt === null || receiptId !== syntheticAllowlistReceipt) return null;
    return { receiptId, label: SYNTHETIC_LABEL };
  }
  if (!isIntakeDocumentLabel(label)) return null;
  if (!isClaimableReceiptId(receiptId)) return null;
  return { receiptId, label: DOCUMENT_INTAKE_DOCUMENT_ID };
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
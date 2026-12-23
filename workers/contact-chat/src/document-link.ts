import { DOCUMENT_LOCALES, type DocumentLocale } from './document-request-copy';
import type { Env } from './types';

/**
 * 資料を期限つきのリンクで渡す（改修提案書 第3版 4-4、ADR-0025 の 2026-12-23 の改訂）。
 *
 * PDF は公開の URL に置かず、非公開の R2（DOCUMENTS）に置く。受付のあとに、
 * 「受付番号・資料・期限」へ HMAC-SHA256 で署名した鍵を作り、鍵のついた URL だけで渡す。
 * griftai の src/lib/document-request/link.ts が同じ形を使う（署名の値は別）。
 */
export const DOCUMENT_DOWNLOAD_PATH = '/api/contact/document';
/** 画面で渡すリンクの期限（秒）。 */
export const DOCUMENT_LINK_TTL_SECONDS = 60 * 60;
/** 自動返信のメールで渡すリンクの期限（秒）。 */
export const DOCUMENT_MAIL_LINK_TTL_SECONDS = 7 * 24 * 60 * 60;
/** 1 件の受付で取得できる回数。画面とメールの分を合わせて数える。リンクが出回っても、ここで止まる。 */
export const DOCUMENT_LINK_MAX_DOWNLOADS = 10;

/** 言語ごとの会社紹介資料。R2 のキーは documents/<slug>/current.pdf。 */
export const COMPANY_PROFILE_SLUGS = {
  ja: 'cor-company-profile-ja',
  en: 'cor-company-profile-en',
} as const satisfies Record<DocumentLocale, string>;
export type DocumentSlug = (typeof COMPANY_PROFILE_SLUGS)[DocumentLocale];

/**
 * 鍵の用途。screen は開くと PDF を返し、mail は開くと確認ページを返す（ボタンの POST で PDF を返す）。
 * 会社のメールの安全検査はリンクを自動で開くので、開いただけでは取得に数えない。
 */
export type DocumentLinkUsage = 'screen' | 'mail';

export interface DocumentLinkClaims {
  usage: DocumentLinkUsage;
  receiptId: string;
  slug: DocumentSlug;
  /** 期限（unix 秒）。 */
  expiresAt: number;
}

/** 用途は鍵の先頭で分ける。先頭も署名の対象なので、書き換えると開けない。 */
const USAGE_VERSIONS: Record<DocumentLinkUsage, string> = { screen: 'v1', mail: 'm1' };
const MIN_SECRET_LENGTH = 32;
const MAX_KEY_LENGTH = 400;

function localeOfSlug(slug: string): DocumentLocale | null {
  return DOCUMENT_LOCALES.find((locale) => COMPANY_PROFILE_SLUGS[locale] === slug) ?? null;
}

function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> | null {
  try {
    const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function signingKey(secret: string, usage: 'sign' | 'verify'): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    [usage],
  );
}

/** 短い値で署名しない。設定の間違いは「リンクを作れない」として扱う。 */
function usableSecret(secret: string | undefined): string | null {
  return secret && secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

export async function signDocumentLink(secret: string, claims: DocumentLinkClaims): Promise<string> {
  const payload = `${USAGE_VERSIONS[claims.usage]}.${claims.receiptId}.${claims.slug}.${claims.expiresAt}`;
  const signature = await crypto.subtle.sign('HMAC', await signingKey(secret, 'sign'), new TextEncoder().encode(payload));
  return `${payload}.${toBase64Url(new Uint8Array(signature))}`;
}

export type DocumentLinkCheck =
  | { ok: true; claims: DocumentLinkClaims }
  | { ok: false; reason: 'invalid' }
  | { ok: false; reason: 'expired'; locale: DocumentLocale };

export async function verifyDocumentLink(secret: string, key: string, nowSeconds: number): Promise<DocumentLinkCheck> {
  if (key.length > MAX_KEY_LENGTH) return { ok: false, reason: 'invalid' };
  const parts = key.split('.');
  if (parts.length !== 5) return { ok: false, reason: 'invalid' };
  const [version, receiptId, slug, expiresText, signatureText] = parts;
  const signature = fromBase64Url(signatureText);
  const locale = localeOfSlug(slug);
  const usage = (['screen', 'mail'] as const).find((name) => USAGE_VERSIONS[name] === version);
  if (!usage || !receiptId || !locale || !/^[1-9]\d{9}$/.test(expiresText) || !signature) {
    return { ok: false, reason: 'invalid' };
  }
  const payload = new TextEncoder().encode(parts.slice(0, 4).join('.'));
  if (!await crypto.subtle.verify('HMAC', await signingKey(secret, 'verify'), signature, payload)) {
    return { ok: false, reason: 'invalid' };
  }
  const expiresAt = Number(expiresText);
  if (expiresAt <= nowSeconds) return { ok: false, reason: 'expired', locale };
  return { ok: true, claims: { usage, receiptId, slug: COMPANY_PROFILE_SLUGS[locale], expiresAt } };
}

/** 受付のあとに返す URL。設定が足りないときは null（受付は残し、画面で配れなかったことを伝える）。 */
export async function createDocumentDownloadUrl(
  env: Env,
  receiptId: string,
  locale: DocumentLocale,
  nowSeconds: number = Math.floor(Date.now() / 1000),
  usage: DocumentLinkUsage = 'screen',
): Promise<string | null> {
  const secret = usableSecret(env.DOCUMENT_LINK_SECRET);
  if (!secret || !env.DOCUMENTS) return null;
  const key = await signDocumentLink(secret, {
    usage,
    receiptId,
    slug: COMPANY_PROFILE_SLUGS[locale],
    expiresAt: nowSeconds + (usage === 'mail' ? DOCUMENT_MAIL_LINK_TTL_SECONDS : DOCUMENT_LINK_TTL_SECONDS),
  });
  return `${DOCUMENT_DOWNLOAD_PATH}?t=${encodeURIComponent(key)}`;
}

export type DocumentDownload =
  | { ok: true; response: Response }
  /** メールの鍵を開いたとき。確認ページを出し、取得には数えない。 */
  | { ok: 'confirm'; locale: DocumentLocale }
  | { ok: false; reason: 'invalid' | 'expired' | 'unavailable'; locale: DocumentLocale };

/** どの応答にも付ける。途中のキャッシュに残ると、期限切れの鍵でも開けてしまう。 */
export const DOCUMENT_DOWNLOAD_HEADERS = {
  'cache-control': 'private, no-store',
  'referrer-policy': 'no-referrer',
  'x-robots-tag': 'noindex, nofollow',
  'x-content-type-options': 'nosniff',
} as const;

export async function openDocumentDownload(
  env: Env,
  key: string,
  method: 'GET' | 'POST' = 'GET',
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<DocumentDownload> {
  const secret = usableSecret(env.DOCUMENT_LINK_SECRET);
  if (!secret || !env.DOCUMENTS || !env.DB) return { ok: false, reason: 'unavailable', locale: 'ja' };
  const check = await verifyDocumentLink(secret, key, nowSeconds);
  if (!check.ok) return { ok: false, reason: check.reason, locale: check.reason === 'expired' ? check.locale : 'ja' };

  const { usage, receiptId, slug } = check.claims;
  const locale = localeOfSlug(slug) ?? 'ja';
  if (usage === 'mail' && method === 'GET') return { ok: 'confirm', locale };
  if (usage === 'screen' && method === 'POST') return { ok: false, reason: 'invalid', locale };
  // 本体を先に開く。取り出せなかったときに、回数だけ減らさない。
  const object = await env.DOCUMENTS.get(`documents/${slug}/current.pdf`);
  if (!object) return { ok: false, reason: 'unavailable', locale };
  // 上限の確認と加算を 1 文で行う。並行して開かれても上限を超えない。
  const counted = await env.DB.prepare(`
    UPDATE submission_intake
    SET download_count = download_count + 1, downloaded_at = COALESCE(downloaded_at, ?)
    WHERE receipt_id = ? AND request_kind = 'document' AND download_count < ?
  `).bind(nowSeconds, receiptId, DOCUMENT_LINK_MAX_DOWNLOADS).run();
  if (counted.meta.changes !== 1) {
    await object.body.cancel();
    return { ok: false, reason: 'expired', locale };
  }
  return {
    ok: true,
    response: new Response(object.body, {
      headers: {
        ...DOCUMENT_DOWNLOAD_HEADERS,
        'content-type': 'application/pdf',
        'content-length': String(object.size),
        'content-disposition': `attachment; filename="${slug}.pdf"`,
      },
    }),
  };
}

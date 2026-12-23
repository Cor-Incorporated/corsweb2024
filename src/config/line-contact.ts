import { getJaTranslations, type Locale } from '../utils/i18n';

// 公式LINEの窓口（ADR-0025 の 2026-12-22 改訂で試験導入）。
// 友だち追加のリンクと QR は、どちらもこの ID から作る。別の場所に URL や QR の画像を置かない。
const LINE_OFFICIAL_ACCOUNT_ID = '@137fyigr';

/** LINE の仕様では ID をパーセントエンコードする（@ は %40）。 */
export const LINE_ADD_FRIEND_URL = `https://line.me/R/ti/p/${encodeURIComponent(LINE_OFFICIAL_ACCOUNT_ID)}`;

export const LINE_CONTACT_PATH = '/line/';

/**
 * その言語のページから LINE の窓口へつなぐリンク。返信が日本語だけなので、日本語のページにだけ出す
 * （ADR-0025 の 2026-12-23 の改訂）。ほかの言語の相談は AI チャットで受ける。
 */
export function getLineContactLink(locale: Locale): { href: string; label: string } | null {
  if (locale !== 'ja') return null;
  return { href: LINE_CONTACT_PATH, label: getJaTranslations().lineContact.entryLabel };
}

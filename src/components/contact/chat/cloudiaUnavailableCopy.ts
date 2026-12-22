/**
 * Cloudia（問い合わせのチャット）が開けないときに出す文と、電話の行を出すかどうかの定数。
 * 浮きボタン（CloudiaLauncher）、/contact/chat/ の代わりのページ、contact-edge の Worker が同じ値を読む。
 *
 * この file は文と定数だけを持つ。サイトや Astro の import を持たない（Worker の bundle にも入るため）。
 * 番号とメールアドレスはここに書かない（src/config/contact-alternatives.ts）。
 */

/**
 * AI チャットが使えないと分かったときに、電話の行を添えるか（ADR-0025 の 2026-12-22 の改訂で true）。
 * 浮きボタン・代わりのページ・contact-edge が、この値だけで切り替える。
 * 通常の /contact に電話を出すかどうか（`CALL_CENTER_PHONE_VISIBLE`、false のまま）とは別の決めごと。
 */
export const CLOUDIA_UNAVAILABLE_PHONE_VISIBLE: boolean = true;

export const UNAVAILABLE_LOCALES = ['ja', 'en'] as const;
export type UnavailableLocale = (typeof UNAVAILABLE_LOCALES)[number];

export interface UnavailableCopy {
  /** 枠の中だけで開けないとき。別の画面で開き直せることを伝える。 */
  frameFailed: string;
  /** 別の画面で開く link の文言。 */
  openSeparately: string;
  /** Cloudia が配られない・描かれないとき。受け付けられないと分かる形で止める。 */
  unavailable: string;
  /** JavaScript を使えないときだけ、再開する手順を案内する。 */
  javascript: string;
  /** メールアドレスの前の見出し。 */
  mailLabel: string;
  /** 電話の行に添える文。電話の受付は AI が応対する。人が出るとは書かない。 */
  phoneLead: string;
  /** 電話の番号の前の見出し。 */
  phoneLabel: string;
}

export const CLOUDIA_UNAVAILABLE_COPY: Record<UnavailableLocale, UnavailableCopy> = {
  ja: {
    frameFailed: 'AIチャットにつながりにくくなっています。別の画面で開き直せます。用件だけをメールで送ることもできます。',
    openSeparately: 'チャットを別の画面で開く',
    unavailable: 'AIチャットにつながりにくくなっています。用件だけをメールで送ることもできます。図面や顧客情報などの機密情報は書かずにお送りください。',
    javascript: 'チャットを使うには、JavaScriptを有効にしてこのページを再読み込みしてください。',
    mailLabel: 'メール',
    phoneLead: 'お電話には、AI が音声で応対します。',
    phoneLabel: '電話',
  },
  en: {
    frameFailed: 'The AI chat is having trouble connecting. You can reopen it on a separate page or email us a short message.',
    openSeparately: 'Open the chat on a separate page',
    unavailable: 'The AI chat is having trouble connecting. You can email us a short message instead. Please leave out drawings, customer data and other confidential information.',
    javascript: 'To use the chat, enable JavaScript and reload this page.',
    mailLabel: 'Email',
    phoneLead: 'An AI voice assistant answers calls.',
    phoneLabel: 'Phone',
  },
};

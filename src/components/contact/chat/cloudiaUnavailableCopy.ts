/**
 * Cloudia（問い合わせのチャット）が開けないときに出す文と、電話の行を出すかどうかの定数。
 * 浮きボタン（CloudiaLauncher）、/contact/chat/ の代わりのページ、contact-edge の Worker が同じ値を読む。
 *
 * この file は文と定数だけを持つ。サイトや Astro の import を持たない（Worker の bundle にも入るため）。
 * 番号はここに書かない。表示は locale の `contactInfo.phone.value`、発信は `CALL_CENTER_TEL_HREF` から読む。
 */

/**
 * 終わりの文に電話の行を添えるか。既定は出さない（`CALL_CENTER_PHONE_VISIBLE` と同じ値。試験が結ぶ）。
 * 浮きボタンと代わりのページは、この値だけで切り替える。contact-edge は電話の行をまだ描かない
 * （出すなら、edge の描き方を先に決めて足す）。
 */
export const CLOUDIA_UNAVAILABLE_PHONE_VISIBLE: boolean = false;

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
  /** 電話の行の前の文。電話の受付は AI が応対する。人が出るとは書かない。 */
  phoneLead: string;
  /** 電話の番号の前の見出し。 */
  phoneLabel: string;
}

export const CLOUDIA_UNAVAILABLE_COPY: Record<UnavailableLocale, UnavailableCopy> = {
  ja: {
    frameFailed: 'この枠ではチャットを開けませんでした。別の画面で開き直してください。',
    openSeparately: 'チャットを別の画面で開く',
    unavailable: '現在、チャットでのご相談を受け付けられません。時間をおいて、もう一度お試しください。チャットには個人情報や機密情報を入力しないでください。',
    javascript: 'チャットを使うには、JavaScriptを有効にしてこのページを再読み込みしてください。',
    phoneLead: 'お電話でもお問い合わせいただけます（AI が音声で応対します）。',
    phoneLabel: '電話',
  },
  en: {
    frameFailed: 'The chat could not open in this panel. Please reopen it on a separate page.',
    openSeparately: 'Open the chat on a separate page',
    unavailable: 'We cannot accept inquiries through chat right now. Please try again later. Do not enter personal or confidential information in the chat.',
    javascript: 'To use the chat, enable JavaScript and reload this page.',
    phoneLead: 'You can also contact us by phone (an AI voice assistant answers).',
    phoneLabel: 'Phone',
  },
};

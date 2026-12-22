import {
  CLOUDIA_UNAVAILABLE_COPY,
  CLOUDIA_UNAVAILABLE_PHONE_VISIBLE,
  type UnavailableLocale,
} from '../../../src/components/contact/chat/cloudiaUnavailableCopy';
import { unavailableLocale } from '../../../src/components/contact/chat/cloudiaUnavailableNotice';
import {
  CONTACT_ALTERNATIVE_EMAIL,
  CONTACT_ALTERNATIVE_TEL_DISPLAY,
  CONTACT_ALTERNATIVE_TEL_HREF,
} from '../../../src/config/contact-alternatives';

/**
 * 代わりのページの見出しと同じ文（src/config/contact-guards.ts の CLOUDIA_CHAT_PLACEHOLDER_TITLES）。
 * あの file は DOM の型を使うので Worker からは import しない。同じ値であることは unavailable.test.ts が照らす。
 */
export const UNAVAILABLE_PAGE_TITLES = {
  ja: 'AIチャットをご利用いただけません',
  en: 'The AI chat is unavailable',
} as const;

/**
 * Cloudia の画面も、サイトの代わりのページも配れないときに、/contact/chat/ でその場に返すページ。
 *
 * - 文は浮きボタンと代わりのページと同じ定義（cloudiaUnavailableCopy.ts）から読む。
 * - 見出しは代わりのページと同じ文（ja と en）。合成監視はこの見出しで「Cloudia が配られていない」と判定する。
 * - 連絡先はメールと電話（CLOUDIA_UNAVAILABLE_PHONE_VISIBLE のとき）だけ。サイトも配れない状態なので、サイト内のページ（/line/ など）へは案内しない。
 * - 要求の値（query など）は本文に写さない。言語は許可した ja・en から選ぶだけ。
 * - サイト内への link・script・form は置かない。読み込み直せば、同じ URL のまま試し直せる。
 */
const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

/**
 * locale の query の値（`getAll` の結果）から言語を選ぶ。値が 1 つのときだけ採り、0 個と 2 つ以上は ja。
 * /contact/chat/ の代わりのページ（src/pages/contact/chat/index.astro）と同じ決め方にそろえる。
 */
export function unavailablePageLocale(rawLocales: readonly string[]): UnavailableLocale {
  return rawLocales.length === 1 ? unavailableLocale(rawLocales[0]) : 'ja';
}

export function renderUnavailablePage(locale: UnavailableLocale): string {
  const copy = CLOUDIA_UNAVAILABLE_COPY[locale];
  const message = escapeHtml(copy.unavailable);
  const titleText = escapeHtml(UNAVAILABLE_PAGE_TITLES[locale]);
  return [
    '<!doctype html>',
    `<html lang="${locale}">`,
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="robots" content="noindex">',
    `<title>${titleText}</title>`,
    '<style>body{margin:0;font-family:system-ui,sans-serif;background:#f7f6f3;color:#1f1d1a}' +
      'main{max-width:40rem;margin:0 auto;padding:4rem 1rem;overflow-wrap:anywhere}' +
      'h1{font-size:1.5rem;font-weight:500;margin:0 0 1rem}p,li{line-height:1.8}p{margin:1rem 0}ul{padding-left:1.25rem}a{color:inherit}</style>',
    '</head>',
    '<body>',
    '<main>',
    `<h1>${titleText}</h1>`,
    `<p>${message}</p>`,
    '<ul>',
    `<li>${escapeHtml(copy.mailLabel)}: <a href="mailto:${CONTACT_ALTERNATIVE_EMAIL}">${CONTACT_ALTERNATIVE_EMAIL}</a></li>`,
    ...(CLOUDIA_UNAVAILABLE_PHONE_VISIBLE
      ? [`<li>${escapeHtml(copy.phoneLabel)}: <a href="${CONTACT_ALTERNATIVE_TEL_HREF}">${CONTACT_ALTERNATIVE_TEL_DISPLAY[locale]}</a><br>${escapeHtml(copy.phoneLead)}</li>`]
      : []),
    '</ul>',
    `<noscript><p>${escapeHtml(copy.javascript)}</p></noscript>`,
    '</main>',
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

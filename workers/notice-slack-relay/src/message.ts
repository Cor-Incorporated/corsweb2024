import {
  DOCUMENT_TITLES,
  PURPOSE_LABELS,
  ROLE_LABELS,
  SYNTHETIC_LABEL,
  type IntakeNotice,
  type RelayRequest,
} from './schema';

const MAX_COMPANY_DISPLAY = 80;
const PRIORITY_PURPOSES: readonly string[] = ['trial', 'review'];
/** 制御文字、ゼロ幅、書字方向の制御。見た目をごまかせるので空白にする。 */
const INVISIBLE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu;

/** Slack の書式として働く 3 文字を実体参照にする。Slack の決まりは & < > の 3 つだけ。 */
export function escapeSlack(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * フォームに入力された文字を、Slack でただの文字として出す形にする。
 * 改行で偽の行を足せないように 1 行にし、@ は呼び出しにならない全角にし、URL はリンクにならない形にする。
 */
export function plainInput(value: string, maxLength: number): string {
  const oneLine = value.replace(INVISIBLE, ' ').replace(/\s+/g, ' ').trim();
  const chars = [...oneLine];
  const cut = chars.length > maxLength ? `${chars.slice(0, maxLength).join('')}…` : oneLine;
  return escapeSlack(cut.replace(/@/g, '＠').replace(/:\/\//g, '：//'));
}

function companyLine(company: string | null): string {
  if (company === null) return '会社：（受付のメールにあります）';
  const shown = plainInput(company, MAX_COMPANY_DISPLAY);
  if (shown === '') return '会社：（記入なし）';
  return shown === '個人' ? '個人の方' : `会社：${shown}`;
}

export function tokyoTime(unixSeconds: number): string {
  return new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(unixSeconds * 1000));
}

export function buildIntakeMessage(notice: IntakeNotice): string {
  const priority = PRIORITY_PURPOSES.includes(notice.purpose) ? '★優先 ' : '';
  const title = DOCUMENT_TITLES[notice.site][notice.document] ?? notice.document;
  const about = [
    notice.role ? `立場：${ROLE_LABELS[notice.role]}` : '',
    notice.purpose ? `目的：${PURPOSE_LABELS[notice.purpose]}` : '',
  ].filter(Boolean);
  const place = [`サイト：${notice.site}`, notice.entryPath ? `来たページ：${notice.entryPath}` : ''].filter(Boolean);
  return [
    `${priority}【資料請求】${title}（${notice.locale === 'en' ? '英語' : '日本語'}）`,
    companyLine(notice.company),
    ...(about.length > 0 ? [about.join('　／　')] : []),
    place.join('　／　'),
    `受付番号：${notice.receiptId}　／　${tokyoTime(notice.requestedAt)}`,
    '連絡先は、件名に同じ受付番号が入ったメールにあります。',
  ].join('\n');
}

export function buildSlackMessage(body: RelayRequest): string {
  if (body.label === SYNTHETIC_LABEL) return `${SYNTHETIC_LABEL} receipt=${body.receiptId}`;
  return buildIntakeMessage(body);
}

/** 書式の解釈とリンクの展開を止めて送る。text は変換済みの文字だけにする。 */
export function slackPayload(text: string): string {
  return JSON.stringify({ text, mrkdwn: false, parse: 'none', link_names: false, unfurl_links: false, unfurl_media: false });
}

export function buildSlackPayload(body: RelayRequest): string {
  return slackPayload(buildSlackMessage(body));
}

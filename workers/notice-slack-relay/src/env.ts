/**
 * 環境変数契約。秘密の値は deploy 時の secret のみ。ログ・応答・ファイルに出さない。
 */
export type RelayEnv = {
  SLACK_RELAY_SECRET?: string;
  SLACK_WEBHOOK_URL?: string;
  /** 運用者承認後のみ。未設定なら合成の /notify は invalid（fail-closed）。 */
  SLACK_SYNTHETIC_ALLOWLIST_RECEIPT?: string;
  /** cor-jp.com の受付の D1（contact-chat の DB と同じもの）。再送と点検で控えを読み書きする。 */
  COR_DB?: D1Database;
  /** griftai.org の受付の D1。未設定の間は griftai.org の再送・点検・期限切れの削除をしない。 */
  GRIFT_DB?: D1Database;
  /** griftai.org の通知メールの再送を頼む先（Pages Function）。 */
  GRIFT_NOTICE_URL?: string;
  /** Slack に届かないときのメール。3 つがそろわなければ送らず、控えに失敗を残す。 */
  RESEND_API_KEY?: string;
  NOTICE_TO_EMAILS?: string;
  NOTICE_FROM_EMAIL?: string;
};

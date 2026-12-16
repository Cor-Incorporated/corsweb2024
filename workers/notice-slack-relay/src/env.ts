/**
 * 環境変数契約。値は deploy 時の secret のみ。ログ・応答・ファイルに出さない。
 */
export type RelayEnv = {
  SLACK_RELAY_SECRET?: string;
  SLACK_WEBHOOK_URL?: string;
  /** 運用者承認後のみ。未設定なら /notify は invalid（fail-closed）。 */
  SLACK_SYNTHETIC_ALLOWLIST_RECEIPT?: string;
};
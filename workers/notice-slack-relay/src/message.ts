import { DOCUMENT_INTAKE_DOCUMENT_ID, SYNTHETIC_LABEL, type RelayRequest } from './schema';

/** Slack に送る文言。wire の receiptId と label（資料種別）だけから組み立てる。 */
export function buildSlackMessage(body: RelayRequest): string {
  if (body.label === SYNTHETIC_LABEL) {
    return `${SYNTHETIC_LABEL} receipt=${body.receiptId}`;
  }
  if (body.label === DOCUMENT_INTAKE_DOCUMENT_ID) {
    return `資料請求を受付 receipt=${body.receiptId} document=${body.label}`;
  }
  // ここには型上は到達しない（label の union を上の 2 分岐で尽くす）。将来の label 追加時の防御。
  return `${SYNTHETIC_LABEL} receipt=${(body as { receiptId: string }).receiptId}`;
}

export function buildSlackPayload(body: RelayRequest): string {
  return JSON.stringify({ text: buildSlackMessage(body) });
}
import type { RelayEnv } from './env';

const RESEND_URL = 'https://api.resend.com/emails';
const EMAIL_TIMEOUT_MS = 10_000;
const ADDRESS = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

function recipients(raw: string | undefined): string[] {
  return (raw ?? '').split(',').map((address) => address.trim()).filter((address) => ADDRESS.test(address));
}

/** 担当へのメールを 1 通送る。成功は「Resend が受け付けた」まで。同じ key の再送は Resend が 1 通にまとめる。 */
export async function sendStaffEmail(
  env: RelayEnv,
  mail: { subject: string; text: string; idempotencyKey: string },
): Promise<boolean> {
  const to = recipients(env.NOTICE_TO_EMAILS);
  const [from] = recipients(env.NOTICE_FROM_EMAIL);
  if (!env.RESEND_API_KEY || to.length === 0 || !from) return false;
  try {
    const response = await fetch(RESEND_URL, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.RESEND_API_KEY}`,
        'content-type': 'application/json',
        'Idempotency-Key': mail.idempotencyKey,
      },
      body: JSON.stringify({ from, to, subject: mail.subject, text: mail.text }),
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    });
    await response.body?.cancel();
    return response.ok;
  } catch {
    return false;
  }
}

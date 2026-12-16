import type { RelayEnv } from './env';

const SECRET_MIN_LENGTH = 32;
const SECRET_MAX_LENGTH = 512;
const PRINTABLE_ASCII = /^[\x21-\x7E]+$/;
const BEARER_PREFIX = 'Bearer ';

export function isHighEntropySecret(value: string | undefined): value is string {
  if (typeof value !== 'string') return false;
  if (value.length < SECRET_MIN_LENGTH || value.length > SECRET_MAX_LENGTH) return false;
  if (!PRINTABLE_ASCII.test(value)) return false;
  const classes = new Set<string>();
  for (const char of value) {
    if (char >= 'a' && char <= 'z') classes.add('lower');
    else if (char >= 'A' && char <= 'Z') classes.add('upper');
    else if (char >= '0' && char <= '9') classes.add('digit');
    else classes.add('other');
  }
  return classes.size >= 3;
}

function fixedTimeEqual(presented: string, expected: string): boolean {
  let diff = presented.length ^ expected.length;
  for (let i = 0; i < expected.length; i += 1) {
    const presentedCode = i < presented.length ? presented.charCodeAt(i) : 0;
    diff |= presentedCode ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

/** authorization: Bearer <SLACK_RELAY_SECRET>。失敗はすべて同じ 401。 */
export function authenticate(request: Request, env: RelayEnv): boolean {
  const configured = env.SLACK_RELAY_SECRET;
  if (!isHighEntropySecret(configured)) return false;
  const header = request.headers.get('authorization') ?? '';
  if (!header.startsWith(BEARER_PREFIX)) return false;
  const presented = header.slice(BEARER_PREFIX.length);
  if (presented.length > SECRET_MAX_LENGTH) return false;
  return fixedTimeEqual(presented, configured);
}
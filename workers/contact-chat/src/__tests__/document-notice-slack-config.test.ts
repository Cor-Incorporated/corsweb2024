// 資料請求の Slack 通知は本番だけで動かす。preview は送り役を呼ばない。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RETIRED_SYNTHETIC_RECEIPT_ID } from '../document-notice-slack';

const root = resolve(__dirname, '../..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');

const SLACK_MODE = 'DOCUMENT_REQUEST_NOTICE_SLACK_MODE';
const SLACK_ALLOWLIST = 'DOCUMENT_REQUEST_NOTICE_SLACK_ALLOWLIST_RECEIPT';
const SLACK_BINDING = 'DOCUMENT_REQUEST_NOTICE_SLACK_RELAY';

function varsOf(toml: string, header: string): Record<string, string> | null {
  const lines = toml.split('\n');
  const start = lines.findIndex((line) => line.trim() === `[${header}]`);
  if (start < 0) return null;
  const vars: Record<string, string> = {};
  for (const line of lines.slice(start + 1)) {
    if (line.trim().startsWith('[')) break;
    const match = /^\s*([A-Z0-9_]+)\s*=\s*"([^"]*)"/.exec(line);
    if (match) vars[match[1]!] = match[2]!;
  }
  return vars;
}

describe('資料請求の Slack 通知の wrangler 宣言', () => {
  const toml = read('wrangler.toml');
  const active = toml.split('\n').filter((line) => line.trim() && !line.trim().startsWith('#'));

  it('本番は受付のたびに知らせ、合成通知の allowlist は書かない', () => {
    const prod = varsOf(toml, 'vars') ?? {};
    expect(prod[SLACK_MODE]).toBe('intake');
    expect(prod[SLACK_ALLOWLIST]).toBeUndefined();
  });

  it('preview は通知しない', () => {
    const preview = varsOf(toml, 'env.preview.vars') ?? {};
    expect(preview[SLACK_MODE]).toBeUndefined();
    expect(preview[SLACK_ALLOWLIST]).toBeUndefined();
    expect(active.join('\n')).not.toContain('[[env.preview.services]]');
  });

  it('送り役の binding は 1 つだけで、秘密の値は書かない', () => {
    expect(active.filter((line) => line.includes(`binding = "${SLACK_BINDING}"`))).toHaveLength(1);
    expect(active.filter((line) => line.includes('service = "cor-notice-slack-relay"'))).toHaveLength(1);
    expect(active.join('\n')).not.toContain(`${SLACK_BINDING}_SECRET`);
    expect(toml).not.toContain('hooks.slack.com');
  });

  it('手順コメントに退役 receipt と運用者ゲートを書いている', () => {
    expect(toml).toContain(SLACK_BINDING);
    expect(toml).toContain(RETIRED_SYNTHETIC_RECEIPT_ID);
    expect(toml).toContain('運用者承認');
  });
});
// wrangler の Slack 合成通知は既定 OFF。運用者承認までは binding も mode も書かない。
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

describe('資料請求 Slack 合成通知の wrangler 宣言（R9 既定 OFF）', () => {
  const toml = read('wrangler.toml');

  it('本番・preview とも Slack モードと allowlist を書かない', () => {
    const prod = varsOf(toml, 'vars') ?? {};
    const preview = varsOf(toml, 'env.preview.vars') ?? {};
    expect(prod[SLACK_MODE]).toBeUndefined();
    expect(prod[SLACK_ALLOWLIST]).toBeUndefined();
    expect(preview[SLACK_MODE]).toBeUndefined();
    expect(preview[SLACK_ALLOWLIST]).toBeUndefined();
  });

  it('NOTICE_SLACK の service binding はコメントのまま（リレー未配備でも deploy 可能）', () => {
    const active = toml.split('\n').filter((line) => {
      const trimmed = line.trim();
      return (
        trimmed.length > 0 &&
        !trimmed.startsWith('#') &&
        (trimmed.includes('binding = "DOCUMENT_REQUEST_NOTICE_SLACK_RELAY"') ||
          trimmed.includes('service = "cor-notice-slack-relay"'))
      );
    });
    expect(active).toEqual([]);
  });

  it('手順コメントに退役 receipt と運用者ゲートを書いている', () => {
    expect(toml).toContain(SLACK_BINDING);
    expect(toml).toContain(RETIRED_SYNTHETIC_RECEIPT_ID);
    expect(toml).toContain('運用者承認');
  });
});
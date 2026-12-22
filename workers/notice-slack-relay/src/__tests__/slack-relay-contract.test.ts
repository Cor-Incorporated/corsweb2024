// 手順書・wrangler・スキーマ定数の文言を結ぶ。片方だけ変えると落ちる。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RETIRED_SYNTHETIC_RECEIPT_ID, SYNTHETIC_LABEL, parseAllowlistReceipt } from '../schema';
import { MOCK_ALLOWLIST_RECEIPT_ID } from './test-kit';
import { SLACK_FETCH_TIMEOUT_MS } from '../webhook';
import { DAILY_CRON } from '../daily-check';

const root = resolve(__dirname, '../..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');

describe('notice-slack-relay 契約', () => {
  it('RUNBOOK が固定ラベルと allowlist を書いている', () => {
    const runbook = read('RUNBOOK.md');
    expect(runbook).toContain(SYNTHETIC_LABEL);
    expect(runbook).toContain('SLACK_SYNTHETIC_ALLOWLIST_RECEIPT');
    expect(runbook).toContain(RETIRED_SYNTHETIC_RECEIPT_ID);
    expect(runbook).toContain('authorization: Bearer');
    expect(runbook).toContain('10_000');
    expect(runbook).toMatch(/実 Slack|#case-call/);
  });

  it('wrangler は workers_dev と preview_urls を false にし、routes は空', () => {
    const toml = read('wrangler.toml');
    expect(toml).toContain('name = "cor-notice-slack-relay"');
    expect((toml.match(/workers_dev = false/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect((toml.match(/preview_urls = false/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(toml).not.toMatch(/^routes\s*=\s*\[\s*\{[^\]]*cor-jp\.com/m);
    expect(toml).toContain('routes = []');
  });

  it('試験用 allowlist は退役 ID ではない', () => {
    expect(MOCK_ALLOWLIST_RECEIPT_ID).not.toBe(RETIRED_SYNTHETIC_RECEIPT_ID);
    expect(parseAllowlistReceipt(MOCK_ALLOWLIST_RECEIPT_ID)).toBe(MOCK_ALLOWLIST_RECEIPT_ID);
    expect(parseAllowlistReceipt(RETIRED_SYNTHETIC_RECEIPT_ID)).toBeNull();
  });

  it('タイムアウト定数は 10 秒', () => {
    expect(SLACK_FETCH_TIMEOUT_MS).toBe(10_000);
  });

  it('RUNBOOK にローカル統合試験コマンドがある', () => {
    const runbook = read('RUNBOOK.md');
    expect(runbook).toContain('test:local-integration');
    expect(runbook).toContain('test:workerd');
    expect(runbook).toContain('notifyDocumentIntakeSlack');
  });

  it('定期実行は 15 分ごとと、毎朝の点検の 2 つ。preview では動かさない', () => {
    const toml = read('wrangler.toml');
    expect(toml).toContain(`crons = ["*/15 * * * *", "${DAILY_CRON}"]`);
    expect(toml).toMatch(/\[env\.preview\.triggers\]\ncrons = \[\]/);
  });

  it('Worker の入口に default 以外の export が無い（workerd が handler と取り違える）', () => {
    expect(read('wrangler.toml')).toContain('main = "src/relay-entry.ts"');
    expect(read('src/relay-entry.ts').match(/^export /gm)).toEqual(['export ']);
  });
});
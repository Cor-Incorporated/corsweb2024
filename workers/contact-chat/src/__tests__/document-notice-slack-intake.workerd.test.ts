// @vitest-environment node
/**
 * R15 readback: workerd 上の fetch → D1 保存 → waitUntil で intake Slack（fixture のみ）。
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { DOCUMENT_REQUEST_ID } from '../document-request';
import { INTAKE_LABEL } from '../../../notice-slack-relay/src/schema';
import {
  TEST_RELAY_SECRET,
  TEST_WEBHOOK_URL,
} from '../../../notice-slack-relay/src/__tests__/test-kit';
import { bundleContactChatForWorkerd } from './workerd-bundle';

const migrationsDir = join(fileURLToPath(new URL('../../migrations', import.meta.url)));

const documentBody = {
  name: '山田太郎',
  email: 'taro@example.com',
  company: '例株式会社',
  industry: 'medical',
  consent: true,
  website: '',
  locale: 'ja',
};

function executableSql(source: string): string {
  return source
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n')
    .trim();
}

async function applyMigrations(db: D1Database): Promise<void> {
  const files = readdirSync(migrationsDir)
    .filter((name) => name.endsWith('.sql'))
    .sort();
  const statements = files.flatMap((file) =>
    executableSql(readFileSync(join(migrationsDir, file), 'utf8'))
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean)
  );
  for (const sql of statements) {
    await db.prepare(sql).run();
  }
}

describe('資料請求 intake Slack（workerd fetch + waitUntil）', () => {
  let scripts: { contact: string; relay: string };
  let slackPosts = 0;
  let mf: Miniflare | undefined;

  beforeAll(async () => {
    scripts = await bundleContactChatForWorkerd();
  }, 120_000);

  afterEach(async () => {
    slackPosts = 0;
    if (mf) {
      await mf.dispose();
      mf = undefined;
    }
  });

  function slackOutbound(request: Request): Response | Promise<Response> {
    if (request.url.startsWith(TEST_WEBHOOK_URL)) {
      slackPosts += 1;
      return new Response('ok', { status: 200 });
    }
    return new Response('blocked', { status: 403 });
  }

  function createHarness(): Miniflare {
    return new Miniflare(
      convertV4MiniflareOptions({
        cf: false,
        logRequests: false,
        telemetry: { enabled: false },
        unsafeTriggerHandlers: true,
        workers: [
          {
            name: 'relay',
            modules: true,
            script: scripts.relay,
            compatibilityDate: '2026-07-13',
            outboundService: slackOutbound,
            bindings: {
              SLACK_RELAY_SECRET: TEST_RELAY_SECRET,
              SLACK_WEBHOOK_URL: TEST_WEBHOOK_URL,
              SLACK_SYNTHETIC_ALLOWLIST_RECEIPT: 'COR-20261220-5100E9A1',
            },
          },
          {
            name: 'contact',
            modules: true,
            script: scripts.contact,
            compatibilityDate: '2025-01-09',
            compatibilityFlags: ['nodejs_compat'],
            d1Databases: ['DB'],
            serviceBindings: {
              DOCUMENT_REQUEST_NOTICE_SLACK_RELAY: 'relay',
            },
            bindings: {
              LLM_PROVIDER: 'vertex-gemini',
              ANTHROPIC_API_KEY: '',
              RESEND_API_KEY: '',
              TURNSTILE_SECRET: '',
              CONTACT_TO_EMAIL: 'info@cor-jp.com',
              CONTACT_CC_EMAILS: 'cc1@cor-jp.com',
              CONTACT_FROM_EMAIL: 'noreply@cor-jp.com',
              PII_ENCRYPTION_KEY: 'storage-secret',
              PII_HMAC_KEY: 'hmac-secret',
              DOCUMENT_REQUEST_NOTICE_SLACK_MODE: 'intake',
              DOCUMENT_REQUEST_NOTICE_SLACK_RELAY_SECRET: TEST_RELAY_SECRET,
            },
          },
        ],
      })
    );
  }

  it('relay 単体: intake wire が workerd service 経由で Slack まで届く', async () => {
    mf = createHarness();
    const relay = await mf.getWorker('relay');
    const wire = {
      receiptId: 'COR-20261221-ABCD1234',
      label: INTAKE_LABEL,
      site: 'cor-jp.com',
      document: DOCUMENT_REQUEST_ID,
      locale: 'ja',
      company: '例株式会社',
      role: '',
      purpose: '',
      entryPath: '/company/',
      requestedAt: 1798000000,
    };
    // miniflare の Worker.fetch は miniflare 独自の Request 型を受けるので、URL 文字列 + init で渡す。
    const res = await relay.fetch('https://cor-notice-slack-relay.internal/notify', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${TEST_RELAY_SECRET}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(wire),
    });
    expect(res.status, await res.clone().text()).toBe(200);
    expect(slackPosts).toBe(1);
  });

  it('POST 後 waitUntil で控えが sent・Slack 1 回', async () => {
    mf = createHarness();
    const db = await mf.getD1Database('DB', 'contact');
    await applyMigrations(db);

    const res = await mf.dispatchFetch('https://cor-jp.com/api/contact/document-request', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://cor-jp.com',
        'cf-connecting-ip': '198.51.100.88',
        'MF-Route-Override': 'contact',
      },
      body: JSON.stringify(documentBody),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { receiptId: string; notification: string };
    expect(body.receiptId).toMatch(/^COR-\d{8}-[0-9A-F]{8}$/);
    expect(body.notification).toBe('pending');

    await vi.waitFor(
      async () => {
        const claim = await db
          .prepare('SELECT state FROM document_notice WHERE receipt_id = ?')
          .bind(body.receiptId)
          .first<{ state: string }>();
        expect(claim?.state).toBe('sent');
        expect(slackPosts).toBe(1);
      },
      { timeout: 5_000, interval: 25 }
    );

    const intake = await db
      .prepare('SELECT receipt_id FROM submission_intake WHERE receipt_id = ?')
      .bind(body.receiptId)
      .first<{ receipt_id: string }>();
    expect(intake?.receipt_id).toBe(body.receiptId);
    expect(JSON.stringify(body)).not.toMatch(/taro@example.com|山田太郎|例株式会社/);
  });
});

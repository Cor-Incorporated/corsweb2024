#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const FILES = {
  contact: path.resolve('workers/contact-chat/src/index.ts'),
  contactWrangler: path.resolve('workers/contact-chat/wrangler.toml'),
  slackRelay: path.resolve('workers/notice-slack-relay/src/http.ts'),
  slackRelayWrangler: path.resolve('workers/notice-slack-relay/wrangler.toml'),
};

const assertIncludes = (violations, label, text, expected) => {
  if (!text.includes(expected)) {
    violations.push(`[worker-headers] ${label} must include: ${expected}`);
  }
};

const main = async () => {
  const [contact, contactWrangler, slackRelay, slackRelayWrangler] = await Promise.all(
    Object.values(FILES).map(file => readFile(file, 'utf8'))
  );
  const violations = [];

  assertIncludes(violations, 'contact route', contactWrangler, 'cor-jp.com/api/contact/*');
  assertIncludes(violations, 'slack-relay routes', slackRelayWrangler, 'routes = []');

  assertIncludes(violations, 'contact json headers', contact, "'x-content-type-options': 'nosniff'");
  assertIncludes(violations, 'contact json headers', contact, "'referrer-policy': 'no-referrer'");
  assertIncludes(violations, 'contact json headers', contact, "'cache-control': 'no-store'");
  assertIncludes(violations, 'contact origin policy', contact, 'isSameOrigin(req)');

  assertIncludes(violations, 'slack-relay json headers', slackRelay, "'x-content-type-options': 'nosniff'");
  assertIncludes(violations, 'slack-relay json headers', slackRelay, "'referrer-policy': 'no-referrer'");
  assertIncludes(violations, 'slack-relay json headers', slackRelay, "'cache-control': 'no-store'");

  if (violations.length > 0) {
    throw new Error(violations.join('\n'));
  }

  console.log('[worker-headers] Cloudflare Worker header baseline passed.');
};

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

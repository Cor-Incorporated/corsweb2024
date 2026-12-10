// @vitest-environment node
/**
 * AI 受付が呼ぶ Vertex のモデル名は 3 か所にある。
 * - workers/contact-chat/src/llm.ts … 既定（DEFAULT_VERTEX_MODEL）と戻し先（ROLLBACK_VERTEX_MODEL）
 * - workers/contact-chat/wrangler.toml … 本番と preview の VERTEX_MODEL
 * - services/vertex-gateway/src/server.js … Gateway の許可リスト（ALLOWED_MODELS）
 *
 * Gateway の許可リストに無いモデルを Worker が送ると、署名が正しくても Gateway が HTTP 400 を返し、
 * AI 受付の会話が全部 503 になる。片方だけ直すと配った後に落ちるので、3 か所の一致をここで結ぶ。
 *
 * - 許可リストは、Worker の既定と戻し先の「ちょうど 2 つ」（1 つ欠けても、3 つ目が増えても落ちる）
 * - wrangler.toml の VERTEX_MODEL は、その 2 つのどちらでもよい。README の戻し方（wrangler.toml だけを戻す）を
 *   したあとでも、この試験が通るようにするため
 * 注（コメント）の中のモデル名は数えない。読むのは実際のコードと設定の値だけ。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const read = (relative: string) => readFileSync(path.join(ROOT, relative), 'utf8');

/** JS・TS の注（// と block comment）を除く。文字列の中の // は URL なので、行頭または空白の後ろの // だけを注とみなす */
function stripJsComments(source: string): string {
  // 文字列の中の // は URL の区切りなので、行頭・空白・区切り記号（, ; ( [ {）の直後の // だけを注とみなす
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s,;([{])\/\/.*$/gm, '$1');
}

/** TOML の注（行頭の # と、値の後ろの #）を除く */
function stripTomlComments(source: string): string {
  return source.split('\n').map((line) => line.replace(/^\s*#.*$/, '').replace(/\s+#[^"']*$/, '')).join('\n');
}

const llm = stripJsComments(read('workers/contact-chat/src/llm.ts'));
const wrangler = stripTomlComments(read('workers/contact-chat/wrangler.toml'));
const gateway = stripJsComments(read('services/vertex-gateway/src/server.js'));

function constant(source: string, name: string): string {
  const match = source.match(new RegExp(`${name}\\s*=\\s*(?:'([^']+)'|"([^"]+)")`));
  if (!match) throw new Error(`${name} が見つかりません`);
  return match[1] ?? match[2];
}

function gatewayAllowList(): string[] {
  const match = gateway.match(/ALLOWED_MODELS\s*=\s*new Set\(\[([^\]]*)\]\)/);
  if (!match) throw new Error('ALLOWED_MODELS が見つかりません');
  // 単引用符でも二重引用符でも、実の Set の要素を数える
  return [...match[1].matchAll(/'([^']+)'|"([^"]+)"/g)].map((m) => m[1] ?? m[2]);
}

/** wrangler.toml の VERTEX_MODEL を、環境ごとに（最上位の [vars] は top）数える */
function wranglerModels(): Record<string, string> {
  const models: Record<string, string> = {};
  let section = 'top';
  for (const line of wrangler.split('\n')) {
    const header = line.match(/^\[(?<name>[^\]]+)\]\s*$/);
    if (header?.groups) section = header.groups.name === 'vars' ? 'top' : header.groups.name;
    const value = line.match(/^VERTEX_MODEL\s*=\s*"([^"]+)"/);
    if (value) models[section] = value[1];
  }
  return models;
}

describe('Vertex のモデル名の 3 か所の一致', () => {
  const defaultModel = constant(llm, 'DEFAULT_VERTEX_MODEL');
  const rollbackModel = constant(llm, 'ROLLBACK_VERTEX_MODEL');

  it('Gateway の許可リストは、Worker の既定と戻し先のちょうど 2 つ', () => {
    const allowed = gatewayAllowList();
    expect([...allowed].sort(), `Gateway の許可リスト ${JSON.stringify(allowed)}、Worker の既定 ${defaultModel}・戻し先 ${rollbackModel}`)
      .toEqual([defaultModel, rollbackModel].sort());
  });

  it('probe の出力の上限は、Worker の MAX_OUTPUT_TOKENS と同じ', () => {
    const probe = stripJsComments(read('services/vertex-gateway/scripts/probe-model.mjs'));
    const fromProbe = probe.match(/PROBE_MAX_OUTPUT_TOKENS\s*=\s*(\d+)/)?.[1];
    const fromWorker = llm.match(/MAX_OUTPUT_TOKENS\s*=\s*(\d+)/)?.[1];
    expect(fromProbe, `probe は ${fromProbe}、Worker の MAX_OUTPUT_TOKENS は ${fromWorker}`).toBe(fromWorker);
  });

  it('wrangler.toml の VERTEX_MODEL は、本番も preview も、Worker の既定か戻し先のどちらか', () => {
    const models = wranglerModels();
    expect(Object.keys(models).sort()).toEqual(['env.preview.vars', 'top']);
    for (const [section, model] of Object.entries(models)) {
      expect([defaultModel, rollbackModel], `${section} の VERTEX_MODEL は ${model}`).toContain(model);
    }
  });
});

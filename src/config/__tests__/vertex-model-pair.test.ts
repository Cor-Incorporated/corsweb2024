// @vitest-environment node
/**
 * AI 受付が呼ぶ Vertex のモデル名は 3 か所にある。
 * - workers/contact-chat/src/llm.ts … 既定（DEFAULT_VERTEX_MODEL）と戻し先（ROLLBACK_VERTEX_MODEL）
 * - workers/contact-chat/wrangler.toml … 本番と preview の VERTEX_MODEL
 * - services/vertex-gateway/src/server.js … Gateway の許可リスト（ALLOWED_MODELS）
 *
 * Gateway の許可リストに無いモデルを Worker が送ると、署名が正しくても Gateway が HTTP 400 を返し、
 * AI 受付の会話が全部 503 になる。片方だけ直すと配った後に落ちるので、3 か所の一致をここで結ぶ。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const read = (relative: string) => readFileSync(path.join(ROOT, relative), 'utf8');

const llm = read('workers/contact-chat/src/llm.ts');
const wrangler = read('workers/contact-chat/wrangler.toml');
const gateway = read('services/vertex-gateway/src/server.js');

function constant(source: string, name: string): string {
  const match = source.match(new RegExp(`${name}\\s*=\\s*'([^']+)'`));
  if (!match) throw new Error(`${name} が見つかりません`);
  return match[1];
}

function gatewayAllowList(): string[] {
  const match = gateway.match(/ALLOWED_MODELS\s*=\s*new Set\(\[([^\]]+)\]\)/);
  if (!match) throw new Error('ALLOWED_MODELS が見つかりません');
  return [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

/** wrangler.toml の VERTEX_MODEL を、環境ごとに（最上位は top）数える */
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

  it('Worker の既定と戻し先は、どちらも Gateway の許可リストにある', () => {
    const allowed = gatewayAllowList();
    expect(allowed, `Gateway の許可リスト ${JSON.stringify(allowed)}、Worker の既定 ${defaultModel}・戻し先 ${rollbackModel}`)
      .toEqual(expect.arrayContaining([defaultModel, rollbackModel]));
  });

  it('wrangler.toml の VERTEX_MODEL は、本番も preview も Worker の既定と同じ', () => {
    const models = wranglerModels();
    expect(Object.keys(models).sort()).toEqual(['env.preview.vars', 'top']);
    for (const [section, model] of Object.entries(models)) {
      expect(model, `${section} の VERTEX_MODEL（Worker の既定は ${defaultModel}）`).toBe(defaultModel);
    }
  });
});

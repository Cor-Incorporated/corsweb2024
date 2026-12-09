// @vitest-environment node
/**
 * リンクテスト: ADR-0022 の「相手先の名前」の決まりと、その写し（CLAUDE.md）が食い違わないこと。
 * 2026-12-09 に、福岡市の名前を「エンジニアカフェの運営主体として、会社説明の資料と同じ書き方で」出してよいと改めた。
 * 名前を出してよい相手先は「エンジニアカフェだけ」で、福岡市は運営主体として加わるだけ（ほかの相手先は緩めていない）。
 * 宣言（ADR）と写し（CLAUDE.md。AGENTS.md は scripts/__tests__/agents-md-parity.test.mjs が CLAUDE.md と結ぶ）の
 * 片方だけを直すと、両方の側の今の言い方を挙げて落ちる。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(resolve(path), 'utf8');

/** ADR-0022 の決定 1 の「相手先の名前」の行（改訂の節の説明ではなく、決まりそのもの）。 */
function adrRule(adr: string): string {
  const line = adr.split('\n').find((l) => l.includes('相手先の名前は'));
  return line?.trim() ?? '（ADR-0022 に「相手先の名前は」の行が無い）';
}

/** CLAUDE.md の「Of the partners, …」の文（折り返しを 1 行にして読む）。 */
function claudeRule(claude: string): string {
  const flat = claude.replace(/\s+/g, ' ');
  const start = flat.indexOf('Of the partners');
  if (start < 0) return '（CLAUDE.md に "Of the partners" の文が無い）';
  const end = flat.indexOf('- **', start);
  return flat.slice(start, end < 0 ? start + 220 : end).trim();
}

describe('ADR-0022: 相手先の名前の決まり', () => {
  const adr = read('docs/adr/ADR-0022-business-pillars-grift-cli.md');
  const claude = read('CLAUDE.md');
  const both = () => `ADR-0022: ${adrRule(adr)}\nCLAUDE.md: ${claudeRule(claude)}`;

  it('ADR は「エンジニアカフェだけ」を残し、福岡市は運営主体として資料と同じ書き方で出してよいと書く', () => {
    const rule = adrRule(adr);
    expect(rule, `ADR の「だけ」が落ちた\n${both()}`).toContain('エンジニアカフェだけ');
    expect(rule, `ADR に運営主体の福岡市が無い\n${both()}`).toContain('運営主体としての**福岡市**');
    expect(rule, `ADR に「資料と同じ書き方」が無い\n${both()}`).toContain('会社説明の資料と同じ書き方');
    expect(rule, `ADR に、出さない相手先が無い\n${both()}`).toContain('専門学校・資格団体・開発パートナーの名前は出さない');
    // 古い言い方（福岡市を出さない相手先に数えていた）が残っていない
    expect(rule, `ADR に古い言い方が残っている\n${both()}`).not.toContain('開発パートナー・福岡市の名前は出さない');
  });

  it('CLAUDE.md の写しは、同じ向き（Engineer Cafe だけ。福岡市は運営主体として、資料と同じ書き方で）で書く', () => {
    const rule = claudeRule(claude);
    expect(rule, `CLAUDE.md の "only Engineer Cafe" が落ちた\n${both()}`).toContain('only Engineer Cafe may be named');
    expect(rule, `CLAUDE.md に運営主体の福岡市が無い\n${both()}`).toContain('Fukuoka City only as its operator');
    expect(rule, `CLAUDE.md に「資料と同じ書き方」が無い\n${both()}`).toContain('written as the company deck writes it');
    expect(rule, `CLAUDE.md に改訂の日付が無い\n${both()}`).toContain('ADR-0022, revised 2026-12-09');
  });
});

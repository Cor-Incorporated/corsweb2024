// @vitest-environment node
/**
 * リンクテスト: ADR-0022 の「相手先の名前」の決まりと、その写し（CLAUDE.md）が食い違わないこと。
 * 2026-12-09 に、福岡市の名前を「エンジニアカフェの運営主体として、会社説明の資料と同じ書き方で」出してよいと改めた。
 * 宣言（ADR）と写し（CLAUDE.md・AGENTS.md）の片方だけを直すと、両方の言い方を挙げて落ちる。
 * AGENTS.md と CLAUDE.md は scripts/__tests__/agents-md-parity.test.mjs が結ぶ。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(resolve(path), 'utf8');

describe('ADR-0022: 相手先の名前の決まり', () => {
  const adr = read('docs/adr/ADR-0022-business-pillars-grift-cli.md');
  const claude = read('CLAUDE.md').replace(/\s+/g, ' ');

  it('ADR は、福岡市をエンジニアカフェの運営主体として出してよく、専門学校・資格団体・開発パートナーは出さないと書く', () => {
    expect(adr).toContain('エンジニアカフェの運営主体としての**福岡市**');
    expect(adr).toContain('専門学校・資格団体・開発パートナーの名前は出さない');
    // 「福岡市の名前は出さない」の古い言い方が残っていない
    expect(adr).not.toContain('開発パートナー・福岡市の名前は出さない');
  });

  it('CLAUDE.md の写しは、同じ向き（エンジニアカフェと、その運営主体としての福岡市だけ）で書く', () => {
    expect(claude).toContain('only Engineer Cafe may be named, and Fukuoka City only as its operator');
    expect(claude).toContain('ADR-0022, revised 2026-12-09');
  });
});

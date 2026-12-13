import { existsSync } from 'node:fs';
import path from 'node:path';
import { readPageStyles } from './page-styles';
import { describe, expect, it } from 'vitest';

const DIST_DIR = path.resolve(process.env.CONTACT_GUARD_DIST_DIR || 'dist');

describe('ビルドした CSS の .lb-nb（途中で折らない語）', () => {
  it('inline-block・親の幅までの逃げ・親の下線の引き継ぎを持つ', () => {
    const file = path.join(DIST_DIR, 'index.html');
    expect(existsSync(file), `${file} が無い。先に npm run build を実行する`).toBe(true);
    const css = readPageStyles(file, DIST_DIR);
    const rule = css.match(/\.lb-nb\{([^}]*)\}/)?.[1] ?? '';
    expect(rule, '.lb-nb の規則が無い').not.toBe('');
    expect(rule, 'display: inline-block が無い（1 つの塊として折らない）').toContain('display:inline-block');
    expect(rule, 'max-width: 100% が無い（塊が行より長いときの逃げ）').toContain('max-width:100%');
    expect(rule, 'overflow-wrap: anywhere が無い（塊が行より長いときの逃げ）').toContain('overflow-wrap:anywhere');
    // inline-block には親の下線が引かれない。link の hover の下線が、塊の所で切れないよう、親の指定を引き継ぐ
    expect(rule, 'text-decoration: inherit が無い（link の中の塊の下線が切れる）').toContain('text-decoration:inherit');
  });
});

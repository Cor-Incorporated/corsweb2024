import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

// Astro は大きさに応じて CSS を HTML へ埋め込むか別ファイルに出す。
// 他ページのスタイルで検査を通さないよう、指定したページが読み込むものだけをたどる。
export function readPageStyles(file: string, dist: string): string {
  const page = new JSDOM(readFileSync(file, 'utf8')).window.document;
  const css = [...page.querySelectorAll('style')].map((style) => style.textContent);
  for (const link of page.querySelectorAll('link[rel="stylesheet"][href]')) {
    const href = link.getAttribute('href')!;
    if (href.startsWith('/_astro/')) {
      css.push(readFileSync(path.join(dist, href.split(/[?#]/)[0]), 'utf8'));
    }
  }
  return css.join('\n');
}

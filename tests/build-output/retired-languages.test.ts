// 公開をやめた言語（zh・ko・es。ADR-0030）へ、サイトの中から進めないことを、build の成果物で縛る。
// 見るのは次の 3 つ。
//   1. dist の全部の HTML・sitemap・feed・llms.txt に、/zh・/ko・/es への link（href・src・action・hreflang・絶対 URL）が 0
//   2. 言語の切替（a[hreflang]）に出る言語が ja・en だけ
//   3. 旧い言語の「言語のトップ」の page が dist に無い（page を足し直して転送を迂回しない）
// 旧い URL を外から開いた時の転送は、ここでは見ない（Firebase の応答は preview で測る）。
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const DIST_DIR = path.resolve(process.env.CONTACT_GUARD_DIST_DIR || 'dist');
const RETIRED = ['zh', 'ko', 'es'] as const;
const PUBLISHED_HREFLANGS = new Set(['ja', 'en', 'x-default']);

/** 廃止した言語の path（/zh・/zh/・/zh/…・?・#）か。ホストは問わない（同じ origin の絶対 URL も含む）。 */
const RETIRED_PATH = /^(?:https?:\/\/[^/\s]+)?\/(?:zh|ko|es)(?:[/?#]|$)/;
/** 属性の値（引用符あり・なし。圧縮された HTML は引用符を省く）。 */
const ATTRIBUTE = /\b(href|src|action|content|data-href|hreflang)=("[^"]*"|'[^']*'|[^\s>]+)/g;
const SWITCHER_ANCHOR = /<a\b[^>]*\bhreflang=("[^"]*"|'[^']*'|[^\s>]+)/g;

const unquote = (value: string): string => value.replace(/^["']|["']$/g, '');

/** HTML 1 枚の中の、廃止した言語への link と hreflang。 */
export function retiredLinksInHtml(html: string): string[] {
  const found: string[] = [];
  for (const match of html.matchAll(ATTRIBUTE)) {
    const name = match[1];
    const value = unquote(match[2]);
    if (name === 'hreflang') {
      if (/^(?:zh|ko|es)(?:-|$)/i.test(value)) found.push(`hreflang=${value}`);
    } else if (RETIRED_PATH.test(value) || /[?&]locale=(?:zh|ko|es)(?:[&#]|$)/.test(value)) {
      found.push(`${name}=${value}`);
    }
  }
  return found;
}

/** XML・テキスト（sitemap・feed・llms.txt）の中の、廃止した言語の URL。 */
export function retiredUrlsInText(text: string): string[] {
  return [...text.matchAll(/(?:https?:\/\/[^\s"'<>)]+)?\/(?:zh|ko|es)\/[^\s"'<>)]*/g)].map((match) => match[0]);
}

/** 言語の切替の a[hreflang] に出る言語の一覧。 */
export function switcherLanguagesInHtml(html: string): string[] {
  return [...html.matchAll(SWITCHER_ANCHOR)].map((match) => unquote(match[1]));
}

function* walk(directory: string): Generator<string> {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

describe('廃止した言語への link の検出（検出器そのものの反証）', () => {
  it.each([
    ['href（引用符あり）', '<a href="/zh/about/">x</a>', ['href=/zh/about/']],
    ['href（引用符なし・圧縮後）', '<a href=/ko/company/ class=x>x</a>', ['href=/ko/company/']],
    ['絶対 URL', '<a href="https://example.test/es/contact/">x</a>', ['href=https://example.test/es/contact/']],
    ['言語のトップ（末尾の / なし）', '<a href=/zh>x</a>', ['href=/zh']],
    ['hreflang', '<link rel=alternate hreflang=ko href=/en/>', ['hreflang=ko']],
    ['hreflang（地域つき）', '<link rel=alternate hreflang=zh-CN href=/en/>', ['hreflang=zh-CN']],
    ['locale の query', '<a href="/contact/chat/?source=x&locale=es">x</a>', ['href=/contact/chat/?source=x&locale=es']],
  ])('%s を検出する', (_label, html, expected) => {
    expect(retiredLinksInHtml(html)).toEqual(expected);
  });

  it.each([
    ['en の page', '<a href="/en/about/" hreflang="en">English</a>'],
    ['ja の page', '<a href=/about/ hreflang=ja>日本語</a>'],
    ['x-default', '<link rel=alternate hreflang=x-default href=/>'],
    ['語の途中の es', '<a href="/essay/">x</a><a href="/zhuge/">x</a>'],
    ['本文の中の zh', '<p>zh・ko・es を廃止した</p>'],
  ])('%s は検出しない', (_label, html) => {
    expect(retiredLinksInHtml(html)).toEqual([]);
  });

  it('XML・テキストの URL を検出する', () => {
    expect(retiredUrlsInText('<loc>https://example.test/zh/blog/a/</loc> /ko/about/ /en/x/')).toEqual([
      'https://example.test/zh/blog/a/',
      '/ko/about/',
    ]);
    expect(retiredUrlsInText('<loc>https://example.test/en/blog/a/</loc>')).toEqual([]);
  });

  it('言語の切替の一覧を読む', () => {
    expect(switcherLanguagesInHtml('<a href=/ hreflang=ja>日本語</a><a href="/en" hreflang="en">English</a>')).toEqual(['ja', 'en']);
  });
});

describe('dist: 廃止した言語へ進める入口が無い（ADR-0030）', () => {
  const htmlFiles: string[] = [];
  const textFiles: string[] = [];
  if (existsSync(DIST_DIR)) {
    for (const file of walk(DIST_DIR)) {
      if (file.endsWith('.html')) htmlFiles.push(file);
      else if (/\.(?:xml|txt)$/.test(file)) textFiles.push(file);
    }
  }
  const relative = (file: string) => path.relative(DIST_DIR, file);

  it('dist がある（build の後に流す）', () => {
    expect(existsSync(DIST_DIR), `${DIST_DIR} が無い。先に npm run build を実行する`).toBe(true);
    expect(htmlFiles.length, 'dist の HTML が少なすぎる').toBeGreaterThan(200);
    for (const required of ['sitemap-0.xml', 'rss.xml', 'news.xml', 'llms.txt']) {
      expect(existsSync(path.join(DIST_DIR, required)), `${required} が無い`).toBe(true);
    }
  });

  it('全部の HTML に、/zh・/ko・/es への link と、その言語の hreflang が 0', () => {
    const offenders = htmlFiles.flatMap((file) =>
      retiredLinksInHtml(readFileSync(file, 'utf8')).map((link) => `${relative(file)}: ${link}`)
    );
    expect(offenders.slice(0, 20)).toEqual([]);
  });

  it('sitemap・feed・llms.txt など、XML とテキストの全部に、廃止した言語の URL が 0', () => {
    const offenders = textFiles.flatMap((file) =>
      retiredUrlsInText(readFileSync(file, 'utf8')).map((url) => `${relative(file)}: ${url}`)
    );
    expect(offenders.slice(0, 20)).toEqual([]);
  });

  it('言語の切替に出る言語は ja・en だけ（切替のある page は、ja と en の 2 つが出る）', () => {
    const wrong: string[] = [];
    let withSwitcher = 0;
    for (const file of htmlFiles) {
      const languages = switcherLanguagesInHtml(readFileSync(file, 'utf8'));
      if (languages.length === 0) continue;
      withSwitcher += 1;
      const set = new Set(languages);
      const published = [...set].filter((language) => !PUBLISHED_HREFLANGS.has(language));
      if (published.length > 0 || !set.has('ja') || !set.has('en')) {
        wrong.push(`${relative(file)}: ${languages.join(',')}`);
      }
    }
    expect(withSwitcher, '言語の切替のある page が少なすぎる（検査が空振りしている）').toBeGreaterThan(200);
    expect(wrong.slice(0, 20)).toEqual([]);
  });

  it('旧い言語のトップの page が dist に無い（page を足し直して、転送を迂回しない）', () => {
    const present = RETIRED.filter((language) => existsSync(path.join(DIST_DIR, language)));
    expect(present).toEqual([]);
  });
});

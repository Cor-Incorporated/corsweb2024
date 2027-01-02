// サービス・自社製品・内製化支援の進め方を、各ページの表示とリンク先で照合する（ADR-0022、0024）。
import { JSDOM } from 'jsdom';
import { getOfferingGroups } from '../../src/config/offerings';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SERVICE_PAGES,
  findServiceByCaseCategory,
  findServiceByIntent,
  getServiceContactSource,
  getServiceOgSlug,
  getServiceUrl,
} from '../../src/config/services';
import type { Locale } from '../../src/utils/i18n';

const DIST_DIR = path.resolve(process.env.CONTACT_GUARD_DIST_DIR || 'dist');
const LOCALES: readonly Locale[] = ['ja', 'en'];

function read(relative: string): string {
  const file = path.join(DIST_DIR, relative);
  expect(existsSync(file), `${file} が無い。先に npm run build を実行する`).toBe(true);
  return readFileSync(file, 'utf8');
}

function pageFile(urlPath: string): string {
  return path.join(urlPath.replace(/^\//, ''), 'index.html');
}

function homeFile(locale: Locale): string {
  return locale === 'ja' ? 'index.html' : path.join(locale, 'index.html');
}

/**
 * href の値（クエリ付き）。圧縮後の HTML はクエリの & を &#38; や &amp; で書くので戻す。
 * 末尾のスラッシュは比べやすいように外す（クエリの前のものも）
 */
function hrefs(fragment: string): string[] {
  return [...fragment.matchAll(/\bhref=["']?([^"'\s>]+)/g)].map((m) =>
    m[1].replace(/&(?:amp|#38|#x26);/gi, '&').replace(/\/+(?=\?|$)/, '') || '/',
  );
}

function element(html: string, pattern: RegExp, label: string): string {
  const fragment = html.match(pattern)?.[1];
  expect(fragment, `${label} が見つからない`).toBeTruthy();
  return fragment ?? '';
}

const footer = (html: string) => element(html, /<footer\b[^>]*>([\s\S]*?)<\/footer>/, 'フッター');
const main = (html: string) => html.replace(/<header\b[\s\S]*?<\/header>/, '').replace(/<footer\b[\s\S]*?<\/footer>/, '');

describe('サービスのページ（2 言語 × 3）', () => {
  for (const locale of LOCALES) {
    for (const service of SERVICE_PAGES) {
      const url = getServiceUrl(service, locale);

      it(`${url}: 最後の CTA が intent・source・locale 付きで Cloudia のチャットへつながる（問い合わせページは通さない）`, () => {
        const html = read(pageFile(url));
        const cta = element(html, /<a\b([^>]*data-service-cta[^>]*)>/, 'CTA（data-service-cta）');
        const found = hrefs(cta);
        expect(found).toHaveLength(1);
        const target = new URL(found[0], 'https://example.test');
        expect({
          path: target.pathname,
          intent: target.searchParams.get('intent'),
          source: target.searchParams.get('source'),
          locale: target.searchParams.get('locale'),
        }).toEqual({ path: '/contact/chat', intent: service.intent, source: getServiceContactSource(service), locale });
      });

      it(`${url}: canonical・2 言語の hreflang・Service の構造化データ・専用の OG 画像がある`, () => {
        const html = read(pageFile(url));
        // 圧縮後の HTML は属性の順番と引用符が変わるので、canonical の link 要素を取り出してから href を見る
        const canonical = html.match(/<link\b[^>]*\brel=["']?canonical\b[^>]*>/)?.[0] ?? '';
        expect(hrefs(canonical)).toEqual([`https://cor-jp.com${url}`]);
        for (const loc of LOCALES) {
          expect(html, `hreflang=${loc}`).toMatch(new RegExp(`hreflang=["']?${loc}["'\\s>]`));
        }
        expect(html).toMatch(/"@type":"Service"/);
        const og = `/og/page/${getServiceOgSlug(service)}.png`;
        expect(html).toContain(`https://cor-jp.com${og}`);
        expect(existsSync(path.join(DIST_DIR, og)), `${og} が生成されていない`).toBe(true);
      });
    }
  }
});

describe('サービスのページへの入口', () => {
  for (const locale of LOCALES) {
    const expected = SERVICE_PAGES.map((service) => getServiceUrl(service, locale));

    const groups = getOfferingGroups(locale, 'test');
    const home = homeFile(locale);
    const company = pageFile((locale === 'ja' ? '' : '/en') + '/company');
    const sections = [
      [home, '[data-menu="services"]'],
      [home, '[data-menu="services-mobile"]'],
      [home, 'footer'],
      [home, '[data-offerings="home"]'],
      [company, '[data-offerings="company"]'],
      ...expected.map(url => [pageFile(url), '[data-offerings="service"]']),
    ];
    it.each(sections)(`${locale}: %s の %s で分類、名前、行き先が一致する`, (file, selector) => {
      const section = new JSDOM(read(file)).window.document.querySelector(selector);
      const target = (href: string) => {
        const url = new URL(href, 'https://example.test');
        url.searchParams.delete('source');
        return url.href;
      };
      expect(section).not.toBeNull();
      const parts = [...section!.querySelectorAll('[data-offering-group]')];
      expect(parts.map(part => part.getAttribute('data-offering-group'))).toEqual(groups.map(g => g.id));
      for (const [i, part] of parts.entries()) {
        const group = groups[i];
        expect(part.querySelector('[data-offering-heading]')?.textContent?.trim()).toBe(group.title);
        const items = [...part.querySelectorAll('[data-offering-id]')];
        expect(items.map(item => item.getAttribute('data-offering-id'))).toEqual(group.links.map(link => link.id));
        for (const [j, item] of items.entries()) {
          const link = group.links[j];
          const label = item.matches('a') ? item : item.querySelector('a, strong')!;
          expect(label.textContent?.replace(/[→↗]/g, '').trim()).toBe(link.name);
          if (link.id === 'smart-glasses') {
            expect(label.tagName).toBe('A');
            expect(link.href).toMatch(/\/works\/smart-glasses\/?$/);
          }
          if (label.matches('strong')) {
            expect(label.getAttribute('aria-current')).toBe('page');
          } else {
            expect(target(label.getAttribute('href')!)).toBe(target(link.href));
          }
        }
      }
    });

    for (const group of groups) for (const link of group.links) {
      if (link.isExternal) continue;
      it(`${locale}: ${link.name} のリンク先（${link.href}）が実在する`, () => {
        const [route, hash] = link.href.split('#');
        const html = read(pageFile(route));
        if (hash) expect(new JSDOM(html).window.document.getElementById(hash)).not.toBeNull();
      });
    }

    it(`${locale}: トップの本文とフッターから 3 つのページへ行ける`, () => {
      const html = read(homeFile(locale));
      const inMain = hrefs(main(html));
      const inFooter = hrefs(footer(html));
      expect(expected.filter((href) => !inMain.includes(href)), 'トップの本文にないリンク').toEqual([]);
      expect(expected.filter((href) => !inFooter.includes(href)), 'フッターにないリンク').toEqual([]);
    });
  }
});

// ブログと実績から、関係するサービスのページへつなぐ（ADR-0024 の 7）
describe('実績とブログからサービスのページへ', () => {
  const caseDir = path.resolve('src/content/cases/ja');
  const cases = readdirSync(caseDir)
    .filter((name) => name.endsWith('.md'))
    .map((name) => {
      const text = readFileSync(path.join(caseDir, name), 'utf8');
      const field = (key: string) => text.match(new RegExp(`^${key}:\\s*['"]?([\\w-]+)`, 'm'))?.[1];
      return { slug: name.replace(/\.md$/, ''), cta: field('ctaType') ?? field('category'), draft: field('isDraft') === 'true' };
    })
    .filter((c) => !c.draft);

  it('サービスのページに対応する実績が 1 本以上ある（この検査が空振りしない）', () => {
    expect(cases.filter((c) => c.cta && findServiceByCaseCategory(c.cta)).length).toBeGreaterThan(0);
  });

  for (const locale of LOCALES) {
    it(`${locale}: 実績のページの本文から、カテゴリに対応するサービスのページへ行ける`, () => {
      const missing = cases.flatMap((c) => {
        const service = c.cta ? findServiceByCaseCategory(c.cta) : undefined;
        if (!service) return [];
        const href = getServiceUrl(service, locale);
        const prefix = locale === 'ja' ? '' : `/${locale}`;
        return hrefs(main(read(pageFile(`${prefix}/works/${c.slug}`)))).includes(href) ? [] : [`${c.slug} → ${href}`];
      });
      expect(missing).toEqual([]);
    });
  }

  it('ブログの CTA の箱は、相談の種類にサービスのページがあれば、そのページへのリンクを持つ', () => {
    const blogDirs = ['blog', 'en/blog'].map((dir) => path.join(DIST_DIR, dir));
    const checked: string[] = [];
    const wrong: string[] = [];
    for (const dir of blogDirs) {
      for (const slug of readdirSync(dir)) {
        const file = path.join(dir, slug, 'index.html');
        if (!existsSync(file)) continue;
        const html = readFileSync(file, 'utf8');
        const box = html.match(/<section\b[^>]*data-testid=["']?blog-cta["'\s>][\s\S]*?<\/section>/)?.[0];
        if (!box) continue;
        const intent = box.match(/data-intent=["']?([\w-]+)/)?.[1] ?? '';
        const service = findServiceByIntent(intent);
        const link = box.match(/<a\b[^>]*data-testid=["']?blog-cta-service["'\s>][^>]*>/)?.[0];
        const locale = dir.endsWith(path.join('en', 'blog')) ? 'en' : 'ja';
        checked.push(`${locale}/${slug}`);
        if (!service) {
          if (link) wrong.push(`${locale}/${slug}: intent=${intent} なのにサービスのリンクがある`);
        } else if (!link || !hrefs(link).includes(getServiceUrl(service, locale))) {
          wrong.push(`${locale}/${slug}: intent=${intent} → ${getServiceUrl(service, locale)} が無い`);
        }
      }
    }
    expect(checked.length, 'CTA の箱のある記事が見つからない').toBeGreaterThan(0);
    expect(wrong).toEqual([]);
  });
});

describe('サイトの案内', () => {
  const urls = LOCALES.flatMap((locale) =>
    SERVICE_PAGES.map((service) => `https://cor-jp.com${getServiceUrl(service, locale)}/`),
  );

  it('sitemap に 15 ページすべてが載っている', () => {
    const sitemap = read('sitemap-0.xml');
    expect(urls.filter((url) => !sitemap.includes(`<loc>${url}</loc>`))).toEqual([]);
  });

  it('llms.txt はサービス・製品・支援の工程を分け、3ページと8件の実績に案内する', () => {
    const llms = read('llms.txt');
    const section = (heading: string) => llms.split(`## ${heading}\n`)[1]?.split('\n## ')[0] ?? '';
    const services = section('サービス');
    const process = section('内製化支援の進め方');
    const products = section('自社製品');
    expect(llms).not.toContain('5つの事業');
    for (const service of SERVICE_PAGES) {
      const link = `(https://cor-jp.com${getServiceUrl(service, 'ja')}/)`;
      const isConsulting = service.key === 'serviceAiDev';
      expect(isConsulting ? services : process).toContain(link);
      expect(isConsulting ? process : services).not.toContain(link);
    }
    expect(services.match(/^- \[/gm)).toHaveLength(4);
    expect(products.match(/^\d+\. /gm)).toHaveLength(2);
    expect(process.match(/^- \[/gm)).toHaveLength(3);
    expect(process).toContain('事前調査と本番導入は別契約');
    expect(process).toContain('30万円（税別）、最長1か月');
    expect(process).toContain('370万円〜（税別）、最長3か月');
    const cases = section('実績・事例');
    const links = [...cases.matchAll(/\]\(https:\/\/cor-jp\.com(\/works\/[\w-]+\/)\)/g)].map((m) => m[1]);
    expect(new Set(links).size).toBe(8);
    expect(products).toContain('(https://cor-jp.com/works/smart-glasses/)');
    expect(links).toContain('/works/smart-glasses/');
    for (const link of links) expect(read(pageFile(link))).toContain('<h1');
  });
});

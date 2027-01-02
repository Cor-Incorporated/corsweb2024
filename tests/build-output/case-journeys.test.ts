// 実績の一覧から同じ言語の記事を開き、記事の目次から各節にたどり着けることを確認する。
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { getTranslations } from '../../src/utils/i18n';
import { INDUSTRY_SLUGS } from '../../src/config/industry-context';
import { SERVICE_PAGES } from '../../src/config/services';

const dist = path.resolve(process.env.CONTACT_GUARD_DIST_DIR || 'dist');
const load = (route: string) =>
  new JSDOM(readFileSync(path.join(dist, route, 'index.html'), 'utf8')).window.document;

function checkAnchors(document: Document, selector: string, count: number) {
  const anchors = [...document.querySelectorAll<HTMLAnchorElement>(selector)];
  expect(anchors).toHaveLength(count);
  expect(new Set(anchors.map(a => a.hash)).size).toBe(count);
  for (const anchor of anchors) {
    expect(document.getElementById(decodeURIComponent(anchor.hash.slice(1))), anchor.href).not.toBeNull();
  }
}

describe.each(['ja', 'en'])('%s の事例・サービス・業種の導線', (locale) => {
  const prefix = locale === 'ja' ? '' : '/en';
  const works = prefix + '/works/';
  const slugs = readdirSync(path.resolve('src/content/cases/ja')).filter(file => file.endsWith('.md'))
    .filter(file => !/^isDraft:\s*true/m.test(readFileSync(path.resolve('src/content/cases/ja', file), 'utf8')))
    .map(file => file.slice(0, -3));

  it('顧客事例とサービスの進め方を区別し、全記事の本文に進める', () => {
    const document = load(works);
    const links = [...document.querySelectorAll('main a')].map(a => a.getAttribute('href')?.replace(/\/$/, ''));
    const caseLinks = [...document.querySelectorAll('[data-work-list] a')].map(a => a.getAttribute('href'));
    expect(caseLinks).not.toContainEqual(expect.stringContaining('local-llm-poc'));
    expect(caseLinks).not.toContainEqual(expect.stringContaining('confidential-data-ai-assessment'));
    for (const slug of slugs) {
      expect(links).toContain(works + slug);
      checkAnchors(load(works + slug), '[data-case-sections] a', 4);
    }
  });

  it('実績は対象の作業と変更点を対にし、サービスの説明は実績の外で案内する', () => {
    const list = load(works);
    const rows = [...list.querySelectorAll('[data-work-list] > li')];
    expect(rows).toHaveLength(8);
    const items = getTranslations(locale as 'ja' | 'en').works.items;
    const articles = slugs.filter(slug => !['local-llm-poc', 'confidential-data-ai-assessment'].includes(slug));
    expect(items.map(item => item.href).sort()).toEqual(articles.map(slug => '/works/' + slug).sort());
    for (const [index, row] of rows.entries()) {
      const links = row.querySelectorAll('a');
      expect(links).toHaveLength(1);
      expect(links[0].getAttribute('href')?.replace(/\/$/, '')).toBe(prefix + items[index].href);
      expect(row.textContent).toContain(locale === 'ja' ? '仕事のどこを' : 'Task');
      expect(row.textContent).toContain(locale === 'ja' ? 'どう変えたか' : 'What we changed');
      expect(row.querySelector('h2')?.textContent?.trim()).toBeTruthy();
      expect(row.querySelector('.lb-text')?.textContent?.trim()).toBeTruthy();
    }
    for (const slug of ['local-llm-poc', 'confidential-data-ai-assessment']) {
      const guide = load(works + slug).querySelector('article');
      expect(guide?.querySelector('header')?.textContent).toContain(locale === 'ja' ? 'サービスの進め方' : 'Service guide');
      expect(guide?.textContent).not.toContain(locale === 'ja' ? '関連する実績' : 'Related work');
    }
  });

  it('スマートグラスの実機検証を4段階で示し、工場での利用計画と区別する', () => {
    const article = load(works + 'smart-glasses').querySelector('article')!;
    const flow = article.querySelector('[data-glasses-flow]')!;
    expect(flow.querySelectorAll('ol li')).toHaveLength(4);
    expect(flow.textContent).toContain(locale === 'ja' ? '原本' : 'original');
    expect(article.textContent).toContain('iPhone');
    expect(article.textContent).toContain(locale === 'ja' ? '工場で試したい' : 'factory');
  });

  it('匿名の開発実績は冒頭で明示し、案件に対応する技術を詳細欄に示す', () => {
    const technologies = {
      'legacy-core-system-cloud-migration': ['UTF-8', 'PostgreSQL'],
      'survey-platform-renewal': ['Azure', 'OpenAI', 'LangGraph'],
      'creative-workflow': ['Gemini', 'Veo', 'Google Cloud'],
      'floor-plan-prototype': ['FreeCAD', '20'],
    };
    for (const [slug, terms] of Object.entries(technologies)) {
      const article = load(works + slug).querySelector('article');
      expect(article?.querySelector('header aside')?.textContent)
        .toContain(locale === 'ja' ? '私たちが実際に担当した仕事です' : 'This is a project we worked on');
      expect(article?.textContent).not.toContain('NDA');
      expect(article?.querySelector('.case-content')?.textContent).not.toMatch(/UTF-8|PostgreSQL|外部キー制約/);
      // 専門用語は、必要な人が開いて読む補足に限る。
      expect(article?.querySelector('.case-content')?.textContent)
        .not.toMatch(/LangGraph|OpenAI|Cloud SQL|FreeCAD|DXF|\bAPI\b|アノテーション/);
      const more = article?.querySelector('details');
      expect(more?.querySelector('summary')?.textContent?.trim()).toBeTruthy();
      expect(more?.hasAttribute('open')).toBe(false);
      for (const term of terms) expect(more?.textContent, slug).toContain(term);
      if (slug === 'legacy-core-system-cloud-migration') {
        const diagram = article?.querySelector('[data-record-flow]');
        expect(diagram?.querySelectorAll('li')).toHaveLength(3);
        expect(diagram?.querySelector('strong')?.textContent).toContain(locale === 'ja' ? '出席と成績' : 'attendance and grades');
      }
    }
  });

  it('学校の引き継ぎの悩みを原因より先に示し、社員研修はサービスの説明で案内する', () => {
    const school = load(works + 'legacy-core-system-cloud-migration/');
    const heading = [...school.querySelectorAll('.case-content h2')].map(el => el.textContent);
    expect(heading).toEqual(locale === 'ja'
      ? [expect.stringContaining('引き継ぎ'), expect.stringContaining('9か所'),
        expect.stringContaining('確かめた'), expect.stringContaining('学生ごと')]
      : [expect.stringContaining('Handing over'), expect.stringContaining('nine places'),
        expect.stringContaining('asked staff'), expect.stringContaining('each student')]);
    const article = school.querySelector('.case-content')?.textContent;
    expect(article).toContain(locale === 'ja' ? '別のチームが開発' : 'A separate team built');
    const training = locale === 'ja' ? /導入後の研修.*承認の手順/ : /After launch, we .*staff.*approval steps/;
    expect(article).not.toMatch(training);
    const guide = load(works + 'local-llm-poc/').querySelector('.case-content')?.textContent;
    expect(guide).toMatch(training);
  });

  it('Griftの使い方とTEPに同じ言語で進み、公開版の実行・共有手順を読める', () => {
    const document = load(works + 'grift/');
    const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-grift-resources] a')];
    expect(links.map(a => new URL(a.href).pathname)).toEqual([prefix + '/', prefix + '/tep/']);
    for (const command of ['uv tool install grift-cli', 'grift me', 'grift me --full', 'grift verify', 'grift contribute --dry-run']) {
      expect(document.querySelector('article')?.textContent).toContain(command);
    }
  });

  it('各サービスのページから進め方・費用・実績へ移動できる', () => {
    for (const page of SERVICE_PAGES) {
      const document = load(prefix + '/services/' + page.slug);
      const headings = Array.from(document.querySelectorAll('main h2'), h => h.textContent?.replace(/\s/g, ''));
      const closing = getTranslations(locale as 'ja' | 'en').finalCta.title.replace(/\s/g, '');
      expect(headings).toContain(closing);
      expect(document.querySelector('[data-service-questions]')).not.toBeNull();
      checkAnchors(document, 'main a[href="#process"], main a[href="#cost"], main a[href="#examples"]', 3);
    }
  });

  it('5業種の業務例は3つの作業で示す', () => {
    for (const slug of INDUSTRY_SLUGS) {
      const document = load(prefix + '/industries/' + slug);
      expect(document.querySelectorAll('[data-industry-example] li'), slug).toHaveLength(3);
    }
  });
});

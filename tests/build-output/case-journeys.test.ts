// 実績の一覧から同じ言語の記事を開き、記事の目次から各節にたどり着けることを確認する。
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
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

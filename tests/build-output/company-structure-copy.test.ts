import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { readPageStyles } from './page-styles';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { getTranslations, type Locale } from '../../src/utils/i18n';
import { companyStructureCopy, copyEntries, japaneseCompanyStructureCopy } from '../fixtures/company-structure-copy';

const DIST_DIR = path.resolve(process.env.CONTACT_GUARD_DIST_DIR || 'dist');

function readMain(locale: Locale, page: 'about' | 'company'): Element {
  const file = path.join(DIST_DIR, locale === 'ja' ? '' : locale, page, 'index.html');
  expect(existsSync(file), `${file} が無い。先に npm run build を実行する`).toBe(true);
  const document = new JSDOM(readFileSync(file, 'utf8')).window.document;
  return requireElement(document, 'main');
}

function requireElement(parent: ParentNode, selector: string): Element {
  const element = parent.querySelector(selector);
  expect(element, `${selector} が無い`).not.toBeNull();
  return element!;
}

function expectCopy(section: Element, copy: Parameters<typeof copyEntries>[0]): void {
  const text = section.textContent ?? '';
  for (const [key, value] of copyEntries(copy)) {
    expect(text, `#${section.id} ${key}`).toContain(value);
  }
}

function expectOrder(container: Element, values: readonly string[]): void {
  const text = container.textContent ?? '';
  let end = 0;
  for (const value of values) {
    const position = text.indexOf(value, end);
    expect(position, `本文の並びで「${value}」が見つからない`).toBeGreaterThanOrEqual(end);
    end = position + value.length;
  }
}

describe.each(['ja', 'en'] as const)('ビルド済みの会社説明 (%s)', (locale) => {
  const t = getTranslations(locale);

  it('番号つきの手順は、標準の番号ではなく 1 行目の横に置く番号（.numbered-steps）で描画する', () => {
    // 題が折れると標準の番号（list marker）が途中の行の横に付くため（.numbered-steps の説明は content-width.css）
    const about = readMain(locale, 'about');
    const company = readMain(locale, 'company');
    const lists = [
      requireElement(about, '#structural-challenges ol'),
      requireElement(about, '#support-stages ol'),
      requireElement(company, '#promise ol'),
      requireElement(company, '#engagement ol'),
    ];
    for (const list of lists) {
      expect(list.classList.contains('numbered-steps'), `${list.closest('section')?.id} の ol に numbered-steps が無い`).toBe(true);
      // list-style: none の list は、Safari と VoiceOver が list として伝えないことがある。role="list" で順序の在る list を保つ
      expect(list.getAttribute('role'), `${list.closest('section')?.id} の ol に role="list" が無い`).toBe('list');
    }
  });

  it('番号を出す CSS（.numbered-steps の counter と ::before）が、ビルドした page に在る', () => {
    // 番号は標準の marker ではなく ::before（圧縮後は :before）で出す
    for (const page of ['about', 'company'] as const) {
      const file = path.join(DIST_DIR, locale === 'ja' ? '' : locale, page, 'index.html');
      expect(existsSync(file), `${file} が無い。先に npm run build を実行する`).toBe(true);
      const css = readPageStyles(file, DIST_DIR);
      expect(css, `${page}: .numbered-steps の counter-reset が無い`).toMatch(/\.numbered-steps\{[^}]*counter-reset:\s*numbered-step/);
      expect(css, `${page}: .numbered-steps の項目の counter-increment が無い`).toMatch(
        /\.numbered-steps>li\{[^}]*counter-increment:\s*numbered-step/,
      );
      expect(css, `${page}: .numbered-steps の ::before が、counter で番号を出していない`).toMatch(
        /\.numbered-steps>li::?before\{[^}]*content:\s*counter\(numbered-step\)/,
      );
      expect(css, `${page}: 0 つきの番号（decimal-leading-zero）の ::before が無い`).toMatch(
        /numbered-steps-zero>li::?before\{[^}]*decimal-leading-zero/,
      );
    }
  });
  const { aboutPage, companyPage } = locale === 'ja' ? japaneseCompanyStructureCopy : companyStructureCopy(t);

  it('About の各節に原文を描画し、WhyFocus と MVV の間に置く', () => {
    const main = readMain(locale, 'about');
    const challenges = requireElement(main, '#structural-challenges');
    const comparison = requireElement(main, '#approach-comparison');
    const stages = requireElement(main, '#support-stages');

    expectCopy(challenges, aboutPage.structuralChallenges);
    expectCopy(comparison, aboutPage.approachComparison);
    expectCopy(stages, aboutPage.supportStages);
    expectOrder(main, [
      t.aboutPage.whyFocusTitle,
      aboutPage.structuralChallenges.title,
      aboutPage.approachComparison.columns[0].title,
      aboutPage.supportStages.title,
      t.aboutPage.mvvTitle,
    ]);
  });

  it('会社情報のお断りする場合と料金を、指定の位置に描画する', () => {
    const main = readMain(locale, 'company');
    const promise = requireElement(main, '#promise');
    const engagement = requireElement(main, '#engagement');

    expectCopy(promise, companyPage.fit);
    expectCopy(engagement, companyPage.engagement);
    expectOrder(promise, [
      t.companyPage.fit.lead,
      companyPage.fit.declineLead,
      companyPage.fit.declineTitle,
      ...companyPage.fit.declineItems,
      t.companyPage.promise.title,
    ]);
    expect(promise.nextElementSibling).toBe(engagement);
  });
});

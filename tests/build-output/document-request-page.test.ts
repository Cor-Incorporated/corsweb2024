import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { COMPANY_DECK_URL } from '../../src/config/site';
import ja from '../../src/i18n/locales/ja.json';
import en from '../../src/i18n/locales/en.json';

const dist = resolve(process.env.CONTACT_GUARD_DIST_DIR || 'dist');

describe.each([
  { locale: 'ja', prefix: '', t: ja },
  { locale: 'en', prefix: '/en', t: en },
])('会社紹介資料 $locale', ({ locale, prefix, t }) => {
  const materials = `${prefix}/contact/materials/`;
  const page = (path: string) => readFileSync(resolve(dist, path.slice(1), 'index.html'), 'utf8');

  it('登録用のフォーム、受付のスクリプト、送付を前提にした説明を出さない', () => {
    const html = page(materials);
    const doc = new JSDOM(html).window.document;
    expect(doc.querySelector('main form, main input, [data-document-request]')).toBeNull();
    expect(html).not.toMatch(/document_request_submit_success|\/api\/contact\/document-request|formToken/);
    expect(doc.querySelector('h1')?.textContent).toBe(t.documentRequest.title);
    expect(doc.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(t.documentRequest.metaDescription);
    expect(html).not.toMatch(/資料の請求|送付の依頼|送り方と|request the company introduction|record a request/i);
  });

  it('スライドと直接ダウンロードを同じ画面に置き、相談は同じ言語の窓口で受ける', () => {
    const doc = new JSDOM(page(materials)).window.document;
    const slides = doc.querySelector('main a[data-company-material="slides"]');
    expect(slides?.getAttribute('href')).toBe(COMPANY_DECK_URL);
    expect(slides?.getAttribute('target')).toBe('_blank');
    expect(slides?.getAttribute('rel')).toContain('noopener');
    const pdf = doc.querySelector('main a[data-company-material="pdf"][download]');
    expect(pdf?.getAttribute('href')).toBe('/assets/cor-company-profile.pdf');
    expect(pdf?.textContent?.trim()).toBe(t.documentRequest.pdfDownload);
    const contact = doc.querySelector('main a[href*="source=materials"]');
    expect(contact?.getAttribute('href')).toBe(`/contact/chat/?source=materials&locale=${locale}`);
    expect(contact?.hasAttribute('data-company-material')).toBe(false);
  });

  it('フッターと会社概要から資料を開ける。会社概要の末尾には実績と相談を並べる', () => {
    const doc = new JSDOM(page(`${prefix}/company/`)).window.document;
    for (const selector of ['footer', 'nav[aria-labelledby="company-links"]']) {
      expect(doc.querySelector(`${selector} a[href="${materials}"]`)?.textContent?.trim()).toBe(t.documentRequest.entryLabel);
    }
    const section = doc.querySelector('main a[href*="source=company&"]')?.closest('section');
    expect(section?.querySelector('a[href*="source=company&"]')?.getAttribute('href')).toBe(`/contact/chat/?source=company&locale=${locale}`);
    expect(section?.querySelector(`a[href="${prefix}/works/"]`)?.textContent?.trim()).toBe(t.companyPage.links.works);
  });
});

it('配布するPDFは同じオリジンから原本と同じ内容で取得できる', () => {
  const path = 'assets/cor-company-profile.pdf';
  const pdf = readFileSync(resolve(dist, path));
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.equals(readFileSync(resolve(__dirname, '../../public', path)))).toBe(true);
});
